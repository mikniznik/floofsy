// The creature on the stage: one body with its joints, its coat and its eyes, and the shadows it
// throws. It moves as it is told (setJoints); what it does is decided in motion.js.
import * as THREE from 'three';
import { BODIES } from '../parts/bodies/index.js';
import { MATERIALS } from '../parts/materials.js';
import { unpack } from './pack.js';
import { spline } from './spline.js';
import { slices } from './idle.js';
import { FULLSCREEN_UV, POINT, pass } from './pass.js';
import { SHADOW, STUDIO, GROUND, poseJS } from './shaders/common.js';
import { LAMP_SHADOW } from './shaders/lamp.js';
import { OCT } from './shaders/hair.js';
import { DEPTH, FLOOR, HIGH, toEye, toBelow } from './shaders/depth.js';
import { Coat, JOINTS } from './coat.js';
import { skins, skinOf } from './skins.js';
import { shellMaterial } from './shells.js';
import { curlMaterial } from './curls.js';
import { threadMaterial } from './thread.js';
import { finMaterial } from './fin.js';
import { fuzzMaterial } from './fuzz.js';
import { Glass } from './glass.js';
import { Eyes, eyeUniforms, regionOf } from './eyes.js';
import { makeLid, makeCord } from './eyeparts.js';
import { patchUniforms, setPatches } from './patches.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

const depthVert = (tail) => /* glsl */ `
  precision highp sampler2D;
  in vec2 _coat;
  in float aPuff;
  ${POINT}
  ${OCT}
  ${GROUND}
  uniform float uLen, uPuff, uHigh;
  void main() {
    ivec2 i = tid();
    vec3 vP = position+texelFetch(tA, i, 0).xyz+octD(texelFetch(tB, i, 0).xy)*
        (uLen*_coat.x*mix(uHigh, .1, _coat.y)+uPuff*aPuff);
    vP.y = ground(vP.y);
    ${tail}
  }
`;
// what the table sees: how much sky is covered from above each spot, and the two shadows
const floorFrag = /* glsl */ `
  precision highp float;
  in vec2 v;
  out vec4 o;
  uniform sampler2D uBelow;
  ${SHADOW}
  ${STUDIO}
  ${LAMP_SHADOW}
  void main() {
    vec2 q = v*2.-1.;
    vec3 p = vec3(q.x*${FLOOR}, 0., q.y*${FLOOR});
    float occ = 0.;
    for (int k = 2; k < 9; k++) {
      float d = .009*pow(1.62, float(k)), dA = d*d*.2965;
      for (int j = 0; j < 8; j++) {
        float a = (float(j)+.5*float(k&1))*.785398;
        float t = texture(uBelow, (p.xz+d*vec2(cos(a), sin(a)))/${FLOOR}*.5+.5).r;
        if (t > .985) continue;
        float h = max(t*${HIGH}, .35*d), g = h*h+d*d;
        occ += h*h/(3.1416*g*g)*dA;
      }
    }
    float e = smoothstep(1., .72, max(abs(q.x), abs(q.y)));
    o = vec4(clamp(occ*e, 0., 1.), mix(1., softShadow(p, .004, 0., 28, 36), e),
        mix(1., lampShadow(p, .012, 0., 20, 28), e), 1.);
  }
`;

const depthTarget = (n) =>
  new THREE.WebGLRenderTarget(n, n, {
    type: THREE.HalfFloatType,
    format: THREE.RedFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  });
const sample = (p, u) => {
  const q = spline(p, u),
    v = V3(q[0], q[1], q[2]);
  v.r = q[3];
  return v;
};
const tangent = (p, u) =>
  sample(p, Math.min(1, u + 0.02))
    .sub(sample(p, Math.max(0, u - 0.02)))
    .normalize();

// The skeleton of a body: joints evenly along every limb, how much each of them moves a point of
// the skin (weights), and how thick the body is there (thick)
function skeleton(id) {
  const g = BODIES[id],
    many = g.branches.length > 1,
    joints = [];
  g.branches.forEach((b, bi) => {
    const step = 1 / (b.n - 1),
      len = sample(b.rest, 0.5 + step / 2).distanceTo(sample(b.rest, 0.5 - step / 2));
    for (let i = 0; i < b.n; i++) {
      const c = sample(b.rest, i * step);
      joints.push({
        c,
        s: Math.max(0.05, len * 1.05),
        r: c.r,
        t: tangent(b.rest, i * step),
        bi,
        i,
      });
    }
  });
  const weights = (x, y, z) => {
    const w = new Array(JOINTS).fill(0),
      top = g.split && x * g.split[0] + y * g.split[1] + z * g.split[2] > g.split[3];
    let s = 0;
    joints.forEach((j, i) => {
      if (g.split && !!g.branches[j.bi].apart !== top) return;
      let d = (x - j.c.x) ** 2 + (y - j.c.y) ** 2 + (z - j.c.z) ** 2;
      if (many) d = Math.max(0, Math.sqrt(d) - j.r * 0.9) ** 2 * 7 + d * 0.16;
      w[i] = Math.exp(-d / (2 * j.s * j.s));
      if (many) w[i] = w[i] ** 2.2;
      s += w[i];
    });
    return w.map((v) => v / s);
  };
  // thin ends carry shorter hair, or they would lose their shape
  const [below, less] = g.low || [-1, 1];
  const thick = (x, y, z) => {
    const w = weights(x, y, z);
    let r = 0;
    joints.forEach((j, i) => (r += w[i] * j.r));
    return Math.min(1, Math.max(0.42, r / 0.13)) ** 0.8 * (y < below ? less : 1) * (g.short || 1);
  };
  // a limb that hangs on another: how firmly its root follows each joint of that one
  for (const b of g.branches) {
    if (b.on === undefined) continue;
    const [x, y, z] = b.rest[0],
      w = new Array(JOINTS).fill(0);
    let s = 0;
    joints.forEach((j, i) => {
      if (j.bi !== b.on) return;
      const d = (x - j.c.x) ** 2 + (y - j.c.y) ** 2 + (z - j.c.z) ** 2;
      w[i] = Math.exp(-d / (2 * j.s * j.s));
      s += w[i];
    });
    b.root = w.map((v) => v / s);
  }
  return { joints, weights, thick };
}
const middle = ([a, b]) =>
  V3(...a.p)
    .add(V3(...b.p))
    .multiplyScalar(0.5);

export class Creature {
  constructor(shared, scene, most) {
    this.u = Object.assign(shared, eyeUniforms(), patchUniforms());
    this.most = most; // hairs
    this.known = {}; // what was worked out about every body so far
    this.group = new THREE.Group();
    scene.add(this.group);
    this.castScene = new THREE.Scene(); // seen by the key light and by the lamp
    this.belowScene = new THREE.Scene(); // seen from under the table
    this.joint = Array.from({ length: JOINTS }, () => new THREE.Matrix4());
    shared.uJoint = { value: this.joint };
    const S = 0.98,
      c = (this.sun = new THREE.OrthographicCamera(-S, S, S, -S, 0.1, 5));
    c.position
      .copy(shared.uKeyDir.value)
      .multiplyScalar(2.4)
      .add(V3(0, 0.42, 0));
    c.lookAt(0, 0.42, 0);
    c.layers.enable(1);
    c.updateMatrixWorld();
    shared.uShadowM.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    this.castMap = depthTarget(1024);
    this.belowMap = depthTarget(1024);
    this.floorMap = new THREE.WebGLRenderTarget(288, 288, {
      type: THREE.UnsignedByteType,
      depthBuffer: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });
    shared.uShadow.value = this.castMap.texture;
    shared.uBelow.value = this.belowMap.texture;
    shared.uFloor.value = this.floorMap.texture;
    this.floorMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      uniforms: shared,
      vertexShader: FULLSCREEN_UV,
      fragmentShader: floorFrag,
    });
    this.glass = new Glass(shared);
    this.eyes = new Eyes(this);
  }

  // The long sums of a body, done beforehand while the old one is still on the stage.
  // calm: in small bites, for nobody is waiting
  async prepare(id, bytes, material, calm) {
    const d = MATERIALS[material],
      had = this.known[id];
    if (had && (!d.shell || (had[skinOf(d)] && (!d.knit || had.knit)))) return;
    const rest = calm ? slices(3, 14) : slices(),
      step = async () => {
        const w = rest();
        if (w) await w;
      };
    await step();
    const { geo, meta } = unpack(bytes);
    await step();
    const { joints, weights, thick } = skeleton(id),
      ground = had || (await Coat.make(geo, weights, thick, this.most, rest)),
      mid = middle(meta.eyes),
      body = BODIES[id];
    this.known[id] ||= ground;
    await step();
    const m = { id, body, rest: joints, weights, mid };
    await skins(material, m, geo, this.known[id], regionOf(body, mid), rest);
  }
  // The programs of a material are made aside, so that its first showing does not stop the picture.
  // They are kept: three would throw them away with the last body that wears them
  ready(id, renderer, camera) {
    const d = MATERIALS[id];
    if (!d.shell) return Promise.resolve();
    this.programs ||= {};
    return (this.programs[d.shell === 'glass' ? 'glass' : id] ||= (async () => {
      const scene = new THREE.Scene(),
        bare = new THREE.BufferGeometry(),
        u = { ...this.u },
        add = (material, geometry = this.coat.geo) => {
          const mesh = new THREE.Mesh(geometry, material);
          mesh.frustumCulled = false;
          scene.add(mesh);
        };
      // three makes another program for a shape without normals: only the skin has them
      bare.setAttribute('position', new THREE.Float32BufferAttribute(9, 3));
      if (d.shell === 'glass') Object.values(this.glass.materials(u)).forEach((m) => add(m));
      else add(shellMaterial(id, u));
      if (d.curls) add(curlMaterial(u), bare);
      if (d.knit || d.curls || d.shell === 'cord') add(threadMaterial(u), bare);
      if (d.fin) add(finMaterial(u), bare);
      if (d.fuzz) add(fuzzMaterial(u, d.fuzz), bare);
      const lids = [...makeLid(id, u, {}, 1), ...makeLid(id, u, {}, -1)];
      for (const q of d.trim ? [...lids, makeCord(id, u, {})] : lids) add(q.material, q.geometry);
      this.kept ||= [];
      this.kept.push(scene);
      await renderer.compileAsync(scene, camera).catch(() => {});
      scene.children.forEach((q) => (q.geometry = new THREE.BufferGeometry()));
    })());
  }

  // another body. It wears fur until dress() is asked
  async load(id, bytes) {
    const { geo, meta } = unpack(bytes);
    this.clear();
    this.body = BODIES[id];
    setPatches(this.u, this.body);
    this.id = id;
    const { joints, weights, thick } = skeleton(id),
      P = geo.attributes.position,
      N = geo.attributes.normal;
    this.rest = joints;
    this.weights = weights;
    this.known[id] ||= await Coat.make(geo, weights, thick, this.most);
    this.coat = new Coat(this.u, geo, this.known[id]);
    this.group.add(this.coat.skin, this.coat.hair);
    for (const [scene, tail] of [
      [this.castScene, toEye],
      [this.belowScene, toBelow],
    ]) {
      const m = new THREE.Mesh(
        geo,
        new THREE.ShaderMaterial({
          glslVersion: THREE.GLSL3,
          side: THREE.DoubleSide,
          uniforms: { ...this.u, ...this.coat.maps },
          vertexShader: depthVert(tail),
          fragmentShader: DEPTH,
        }),
      );
      m.frustumCulled = false;
      scene.add(m);
    }
    this.surface = P;
    // a thin list of points, for the finger and for the framing
    this.points = [];
    for (let i = 0; i < P.count; i += Math.max(1, Math.floor(P.count / 1100))) {
      const p = V3().fromBufferAttribute(P, i);
      this.points.push({ p, w: weights(p.x, p.y, p.z), n: V3().fromBufferAttribute(N, i) });
    }
    this.mid = middle(meta.eyes);
    this.fitFace(P, N);
    this.eyes.seat(meta.eyes.map((e) => ({ p: V3(...e.p) })));
    this.eyes.set(this.eyes.id || 'oval');
    this.coat.reset = 1;
  }
  // resolves when the new material is on; a later choice wins
  async dress(material) {
    const coat = this.coat,
      turn = (this.turn = (this.turn || 0) + 1),
      put = await coat.dress(material, {
        id: this.id,
        body: this.body,
        rest: this.rest,
        mid: this.mid,
        weights: this.weights,
        group: this.group,
        glass: this.glass,
        region: this.eyes.region(),
      });
    if (coat !== this.coat || turn !== this.turn) return false;
    put();
    return true;
  }
  // the brow as a smooth height, so that the eyes glide over it: a curved sheet laid over the skin
  // round the middle of the face (least squares)
  fitFace(P, N) {
    const round = this.body.bumps; // two balls to look out of: middle x, y, z, radius
    if (round) {
      const [bx, by, bz, r] = round;
      this.faceZ = (x, y) =>
        bz + Math.sqrt(Math.max(0.0016, r ** 2 - (Math.abs(x) - bx) ** 2 - (y - by) ** 2));
      return;
    }
    const c = this.mid,
      A = Array.from({ length: 6 }, () => new Float64Array(7));
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i) - c.x,
        y = P.getY(i) - c.y;
      if (x * x + y * y > 0.024 || N.getZ(i) < 0.3 || P.getZ(i) < 0) continue;
      const r = [1, x, y, x * x, x * y, y * y];
      for (let a = 0; a < 6; a++) {
        for (let b = 0; b < 6; b++) A[a][b] += r[a] * r[b];
        A[a][6] += r[a] * P.getZ(i);
      }
    }
    for (let a = 0; a < 6; a++) {
      A[a][a] += 1e-7;
      for (let b = 0; b < 6; b++)
        if (b !== a) {
          const f = A[b][a] / A[a][a];
          for (let q = a; q < 7; q++) A[b][q] -= f * A[a][q];
        }
    }
    const k = A.map((r, i) => r[6] / r[i]);
    this.faceZ = (x, y) => {
      x -= c.x;
      y -= c.y;
      return k[0] + k[1] * x + k[2] * y + k[3] * x * x + k[4] * x * y + k[5] * y * y;
    };
  }

  // points: where the points of every limb are at this moment
  setJoints(points) {
    const { branches } = this.body,
      q = new THREE.Quaternion(),
      s = V3(),
      T = new THREE.Matrix4(),
      at = [];
    // a limb that hangs on another goes where that one takes its root
    const carried = (bi) => {
      const b = branches[bi],
        P = points[bi];
      if (b.on === undefined) return P;
      const M = this.blend(b.root),
        v = V3(),
        last = P.length - 1;
      return P.map((p, i) => {
        v.set(p[0], p[1], p[2]).applyMatrix4(M);
        const k = b.hold ? 1 - (i / last) ** 0.8 : 1;
        return [p[0] + (v.x - p[0]) * k, p[1] + (v.y - p[1]) * k, p[2] + (v.z - p[2]) * k, p[3]];
      });
    };
    this.rest.forEach((j, i) => {
      const u = j.i / (branches[j.bi].n - 1),
        P = (at[j.bi] ||= carried(j.bi)),
        c = sample(P, u),
        r = c.r / j.r;
      q.setFromUnitVectors(j.t, tangent(P, u));
      this.joint[i]
        .compose(c, q, s.set(r, r, r))
        .multiply(T.makeTranslation(-j.c.x, -j.c.y, -j.c.z));
    });
    for (let i = this.rest.length; i < JOINTS; i++) this.joint[i].identity();
  }
  blend(w, M = new THREE.Matrix4()) {
    const e = M.elements.fill(0);
    w.forEach((v, i) => {
      if (v > 1e-4) {
        const a = this.joint[i].elements;
        for (let k = 0; k < 16; k++) e[k] += a[k] * v;
      }
    });
    return M;
  }
  // where a resting point is now; M: blend() of its weights
  posed(p, M) {
    return poseJS(p.applyMatrix4(M), this.u.uP0.value, this.u.uP1.value, this.u.uWhirl.value);
  }
  // one step of the skin; shade: draw the shadows again too
  step(r, shade) {
    this.coat.step(r);
    if (shade) this.shade(r);
  }
  shade(r) {
    r.setClearColor(0xffffff, 1);
    r.setRenderTarget(this.castMap);
    r.clear();
    r.render(this.castScene, this.sun);
    if (this.u.uLampOn.value) {
      this.lamp.shade(r, this.castScene);
      this.coat.light(r);
    }
    r.setRenderTarget(this.belowMap);
    r.clear();
    r.render(this.belowScene, this.sun);
    pass(r, this.floorMat, this.floorMap);
  }
  clear() {
    if (!this.coat) return;
    this.glass.use(null);
    this.eyes.clear();
    this.coat.dispose();
    this.group.clear();
    this.castScene.clear();
    this.belowScene.clear();
    this.coat = null;
  }
}
