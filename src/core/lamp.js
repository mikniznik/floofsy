// The desk lamp behind the creature: its place, its switch, its light and its sound. What the
// materials ask of its light is in shaders/lamp.js, the thing itself in lampshape.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LAMPS } from '../parts/lamps.js';
import { LAMP_FAR } from './shaders/lamp.js';
import { DEPTH, toBelow, toEye } from './shaders/depth.js';
import { PARTS, lampFrag, lampParts, lampVert, part, tag } from './lampshape.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  hexC = (h) => new THREE.Color(h),
  cl = (x, a, b) => Math.min(b, Math.max(a, x)),
  ss = (a, b, x) => {
    x = cl((x - a) / (b - a), 0, 1);
    return x * x * (3 - 2 * x);
  };

// how much of the day is left in the room, and of the dusk and the coat's colour in its light
const ROOM = 0.25,
  DUSK = 0.35,
  COAT = 0.68;
// the light on things, on the wall, and the glare round the bulb
const POWER = 4,
  WASH = 1.35,
  GLARE = 1.1;
const BULB = -0.16; // from the joint of the head

const UP = V3(0, 1, 0),
  WHITE = new THREE.Color(1, 1, 1),
  tmpC = new THREE.Color(),
  tmpD = new THREE.Color(),
  tmpE = new THREE.Color();
const light = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

export const lampUniforms = () => ({
  uLampP: { value: V3(0, 9, 0) },
  uLampD: { value: V3(0, -1, 0) },
  uLampC: { value: new THREE.Color(0, 0, 0) },
  uLampOn: { value: 0 },
  uLampCone: { value: new THREE.Vector2(0.16, 0.62) },
  uLampM: { value: new THREE.Matrix4() },
  uLampMap: { value: null },
  uRoom: { value: 1 },
  uPool: { value: new THREE.Color(0, 0, 0) },
  uWash: { value: 0 },
});

// the glare: light spread in the eye and in the air, never over what stands in front of the lamp
const haloVert = /* glsl */ `
  out vec2 v;
  uniform vec3 uLampP;
  uniform float uSize;
  void main() {
    v = position.xy;
    vec4 c = viewMatrix*vec4(uLampP, 1.);
    c.xyz += vec3(position.xy*.62, .06)*uSize;
    gl_Position = projectionMatrix*c;
  }
`;
const haloFrag = /* glsl */ `
  precision highp float;
  in vec2 v;
  out vec4 o;
  uniform vec3 uLampC;
  uniform float uHalo, uGlow;
  float h(vec2 p) {
    vec3 q = fract(vec3(p.xyx)*.1031);
    q += dot(q, q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  void main() {
    float r = length(v);
    if (r > 1.) discard;
    vec3 hue = uLampC/max(1e-4, max(uLampC.r, max(uLampC.g, uLampC.b)));
    float e = 1.-r;
    float g = (.55*exp(-r*r*70.)+.34*exp(-r*7.)+.16*exp(-r*2.6))*e*e;
    o = vec4(max(vec3(0.), mix(hue, vec3(1.), .35*exp(-r*r*60.))*g*uHalo*uGlow+
        (h(gl_FragCoord.xy)-.5)/255.*step(.001, uGlow)), 1.);
  }
`;

export class Lamp {
  constructor(shared, scene) {
    this.u = shared;
    this.scene = scene;
    this.color = 'warm';
    this.on = false;
    this.calm = 1; // 0: the person asked for less motion
    this.heat = 0;
    this.dim = 0;
    this.t = 9;
    this.nod = { x: 0, v: 0 };
    this.lightC = hexC(LAMPS.warm.light);
    this.duskC = hexC(LAMPS.warm.dusk);
    this.want = null; // where its joints are, on the stage (view.js), and on the way there
    this.now = null;
    this.k = 1; // the size of the stage
    this.group = new THREE.Group();
    scene.add(this.group);
    this.paper = new THREE.Color(1, 1, 1);
    this.base = Object.fromEntries(
      ['uKeyCol', 'uRimCol', 'uFillCol', 'uSky'].map((k) => [k, shared[k].value.clone()]),
    );
    this.paint = { value: hexC('#e9ddc9') };
    this.brass = { value: hexC('#efc88c') };
    this.glow = { value: 0 };
    const G = lampParts(),
      mk = (g, at) => {
        const u = { ...shared, uAt: at, uPaint: this.paint, uBrass: this.brass, uGlow: this.glow },
          m = (t, f) => {
            const q = new THREE.Mesh(
              g,
              new THREE.ShaderMaterial({
                glslVersion: THREE.GLSL3,
                uniforms: u,
                vertexShader: lampVert(t),
                fragmentShader: f,
                side: THREE.DoubleSide,
              }),
            );
            q.frustumCulled = false;
            return q;
          },
          shades = [m(toEye, DEPTH), m(toBelow, DEPTH)];
        shades[0].layers.set(1); // the bulb does not see its own lamp
        const mesh = m(toEye, lampFrag);
        this.group.add(mesh);
        return { mesh, shades };
      };
    const at = PARTS.map(() => new THREE.Matrix4());
    this.p = Object.fromEntries(PARTS.map((k, i) => [k, { at: at[i] }]));
    G.low = G.high = G.rods;
    // all of it is one drawing
    this.body = mk(mergeGeometries(PARTS.map((k, i) => part(G[k], i))), { value: at });
    this.cordAt = PARTS.map(() => new THREE.Matrix4());
    this.mkCord = (g) => mk(part(g, 0), { value: this.cordAt });
    this.cam = new THREE.PerspectiveCamera(136, 1, 0.16, LAMP_FAR);
    this.cam.layers.set(0);
    this.halo = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneMinusDstColorFactor,
        blendDst: THREE.OneFactor,
        uniforms: { ...shared, uGlow: this.glow, uHalo: { value: 0.5 }, uSize: { value: 1 } },
        vertexShader: haloVert,
        fragmentShader: haloFrag,
      }),
    );
    this.halo.frustumCulled = false;
    this.halo.renderOrder = 8;
    this.group.add(this.halo);
  }
  target(n) {
    this.rt?.dispose();
    this.rt = new THREE.WebGLRenderTarget(n, n, {
      type: THREE.HalfFloatType,
      format: THREE.RedFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });
    this.u.uLampMap.value = this.rt.texture;
  }
  // the shadow scenes are emptied with every new body
  join(m) {
    this.m = m;
    m.castScene.add(this.body.shades[0]);
    for (const q of [this.body, this.cord]) if (q) m.belowScene.add(q.shades[1]);
  }
  // where it stands on the stage, always at the same side. narrow: 0 wide screen .. 1 phone. now: at
  // once, without the glide
  place(narrow, now) {
    const at = (a, b) => V3(...a.map((v, i) => v + (b[i] - v) * narrow));
    this.want = {
      head: at([0.63, 1.13, -0.3], [0.31, 1.17, -0.36]),
      foot: at([0.84, 0, -0.6], [0.34, 0, -0.68]),
      aim: at([0.03, 0.5, 0.02], [0.03, 0.5, 0.02]),
      bow: at([0.92, 0, -0.4], [0.34, 0, -0.94]).normalize(),
    };
    if (now || !this.now)
      this.now = Object.fromEntries(Object.entries(this.want).map(([k, v]) => [k, v.clone()]));
    if (!this.cord) this.lay();
  }
  // a braided cord over the table and out of the picture
  lay() {
    const c = new THREE.CatmullRomCurve3(
      [
        [0.1, 0.02, -0.1],
        [0.2, 0.009, -0.16],
        [0.38, 0.009, -0.1],
        [0.62, 0.009, -0.22],
        [1.2, 0.009, -0.5],
        [3.4, 0.009, -0.8],
        [6, 0.009, -0.9],
      ].map((p) => V3(...p)),
    );
    this.cord = this.mkCord(tag(new THREE.TubeGeometry(c, 200, 0.0085, 8), 4));
    this.m?.belowScene.add(this.cord.shades[1]);
  }
  // the joints: A at the foot, K the knee, J at the head
  solve(N, k = 1) {
    const D0 = N.aim.clone().sub(N.head).normalize(),
      J = N.head.clone().addScaledVector(D0, BULB * 0.4 * k),
      A = V3(N.foot.x, 0.085 * k, N.foot.z),
      d = J.distanceTo(A),
      L = d * 0.565,
      up = J.clone().sub(A).normalize(),
      bow = N.bow.clone().addScaledVector(up, -N.bow.dot(up)).normalize(),
      K = A.clone()
        .lerp(J, 0.5)
        .addScaledVector(bow, Math.sqrt(L * L - (d * d) / 4));
    return { D0, J, A, L, K, up, axis: up.clone().cross(bow).normalize() };
  }
  // from the stage into the scene. k: its size, x: its middle, turn: the side of the body that is its
  // front
  pose(dt, size, x, turn) {
    if (!this.want) return;
    const W = this.want,
      k = dt >= 1 ? 1 : 1 - Math.exp(-dt * 6),
      P = this.p,
      N = {};
    this.k = size;
    this.halo.material.uniforms.uSize.value = size;
    for (const q in W) {
      N[q] = this.now[q].lerp(W[q], k).clone();
      if (q !== 'bow') {
        N[q].multiplyScalar(size);
        N[q].x += x;
      }
      N[q].applyAxisAngle(UP, turn);
    }
    this.cordAt[0]
      .makeRotationY(turn)
      .scale(V3(size, size, size))
      .setPosition(N.foot.x, 0, N.foot.z);
    const h = this.nod;
    h.v += (-h.x * 260 - h.v * 15) * Math.min(dt, 0.03);
    h.x += h.v * Math.min(dt, 0.03);
    const { D0, J, A, L, K, axis, up } = this.solve(N, size);
    const put = (part, o, y, len = size) => {
      const Y = y.clone().normalize(),
        Z = axis.clone().addScaledVector(Y, -axis.dot(Y)).normalize(),
        X = Y.clone().cross(Z);
      part.at
        .makeBasis(X.multiplyScalar(size), Y.multiplyScalar(len), Z.multiplyScalar(size))
        .setPosition(o);
    };
    P.foot.at
      .makeRotationY(turn + 0.3)
      .scale(V3(size, size, size))
      .setPosition(N.foot.x, 0, N.foot.z);
    put(P.low, A, K.clone().sub(A), L);
    put(P.knee, K, up);
    put(P.high, K, J.clone().sub(K), L);
    put(P.tail, K, J.clone().sub(K));
    const D = D0.applyAxisAngle(axis, h.x);
    put(P.head, J, D.clone().negate());
    const B = J.clone().addScaledVector(D, -BULB * this.k);
    this.u.uLampP.value.copy(B);
    this.u.uLampD.value.copy(D);
    this.joints = [A, K, J, B];
    const c = this.cam;
    c.near = 0.16 * this.k;
    c.updateProjectionMatrix();
    c.position.copy(B);
    c.up.set(0, 1, 0);
    if (Math.abs(D.y) > 0.98) c.up.set(0, 0, 1);
    c.lookAt(B.clone().add(D));
    c.updateMatrixWorld();
    this.u.uLampM.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
  }
  // what of it has to be in the picture: places and how wide they are
  reach(add) {
    const W = this.want,
      q = this.solve(W);
    add(W.head.clone().add(V3(0, 0.09, 0)), 0.02);
    add(W.head, 0.14);
    add(W.foot, 0.15);
    add(q.K, 0.03);
    add(q.K.clone().addScaledVector(q.J.clone().sub(q.K).normalize(), -0.2), 0.045);
  }
  set(on, color) {
    this.color = color;
    if (on === this.on) return;
    this.on = on;
    this.t = 0;
    this.nod.v -= 1.5 * this.calm;
  }
  // the light of this moment, for everything. wallC: the wall by day
  step(dt, wallC) {
    const L = LAMPS[this.color],
      u = this.u,
      paper = this.paper,
      k = 1 - Math.exp(-dt * 7);
    this.t += dt;
    this.lightC.lerp(hexC(L.light), k);
    this.duskC.lerp(hexC(L.dusk), k);
    // a filament: a first jump, a breath, then it grows; the eye gets used to the dark more slowly
    const t = this.t,
      up =
        this.calm === 0
          ? ss(0, 0.5, t)
          : 0.42 * ss(0, 0.06, t) - 0.2 * ss(0.07, 0.15, t) + 0.78 * ss(0.13, 1.15, t),
      to = this.on ? up : 0;
    this.heat = this.on
      ? Math.max(Math.min(this.heat, to + 0.3) * Math.exp(-dt * 9), to)
      : this.heat * Math.exp(-dt * 11);
    if (this.heat < 0.002) this.heat = 0;
    this.dim += ((this.on ? 1 : 0) - this.dim) * (1 - Math.exp(-dt * (this.on ? 3.4 : 5)));
    if (!this.on && this.dim < 0.001) this.dim = 0;
    // near black: the eye opens a little · without a hue: the dusk gives one
    const co = u.uC.value,
      m = Math.max(co.r, co.g, co.b, 0.02),
      deep = 1 - ss(0.06, 0.3, m),
      pale = 1 - ss(0.25, 0.7, (m - Math.min(co.r, co.g, co.b)) / m);
    const h = this.heat,
      d = this.dim,
      room = 1 + (ROOM + 0.11 * deep - 1) * d,
      C = u.uLampC.value.copy(this.lightC),
      lum = light(C);
    // deep colours give less light to the eye, so they get a little more
    C.lerp(tmpC.setRGB(1, 0.28, 0.05), 0.5 * (1 - h) * (h > 0 ? 1 : 0)).multiplyScalar(
      (h * h * POWER * this.k ** 1.4 * (1 + 0.25 * deep) * 0.62) / Math.max(0.3, lum) ** 0.62,
    );
    u.uLampOn.value = h > 0 ? 1 : 0;
    u.uRoom.value = room;
    u.uWash.value = WASH;
    this.glow.value = h;
    this.halo.visible = h > 0;
    this.halo.material.uniforms.uHalo.value = GLARE;
    for (const q in this.base)
      u[q].value
        .copy(this.base[q])
        .multiplyScalar(room)
        .multiply(
          tmpC
            .setRGB(1, 1, 1)
            .lerp(
              tmpD.copy(this.duskC).multiplyScalar(1 / Math.max(0.05, light(this.duskC))),
              d * (DUSK + 0.4 * pale),
            ),
        );
    // in the dusk the wall takes on the coat's own colour: one hue for the whole picture. Coat and
    // lamp that kill each other's colour would turn the wall to mud: then it takes the dusk's
    const lc = this.lightC,
      kin =
        (co.r * lc.r + co.g * lc.g + co.b * lc.b) /
        Math.max(0.001, Math.hypot(co.r, co.g, co.b) * Math.hypot(lc.r, lc.g, lc.b));
    const dk = this.duskC,
      dl = light(dk),
      mud = ['r', 'g', 'b'].map((q) => ((co[q] / m) * 0.78 + 0.22) * (lc[q] + (dk[q] / dl) * 0.5)),
      own = ss(0.06, 0.3, kin) * ss(0.16, 0.42, 1 - Math.min(...mud) / Math.max(...mud));
    paper.copy(wallC).multiply(
      tmpC.setRGB(1, 1, 1).lerp(
        tmpD
          .copy(co)
          .multiplyScalar(1 / m)
          .lerp(WHITE, 0.22)
          .lerp(
            tmpE
              .copy(dk)
              .multiplyScalar(1 / Math.max(dk.r, dk.g, dk.b))
              .lerp(WHITE, 0.25),
            1 - own,
          ),
        d * COAT * (0.75 + 0.25 * own),
      ),
    );
    u.uPool.value.copy(paper).multiply(C);
    u.uSky.value.add(tmpC.copy(C).multiplyScalar(0.026 + 0.01 * WASH));
    u.uGround.value
      .copy(paper)
      .multiplyScalar(0.8 * room)
      .add(tmpC.copy(u.uPool.value).multiplyScalar(0.08));
  }
  // everything the light needs is made before it is first switched on
  async warm(r, scene, cam, m) {
    const on = this.u.uLampOn,
      was = on.value,
      seen = this.halo.visible;
    on.value = 1;
    this.halo.visible = true;
    try {
      this.shade(r, m.castScene);
      m.coat.light(r);
      r.setRenderTarget(null);
      r.render(scene, cam); // once, unseen: the next frame draws over it
      const p = r.compileAsync(scene, cam);
      on.value = was;
      this.halo.visible = seen;
      await p;
    } catch {}
  }
  shade(r, scene) {
    if (!this.u.uLampOn.value) return;
    r.setRenderTarget(this.rt);
    r.clear();
    r.render(scene, this.cam);
  }
  // out of the picture, with its shadows; its light stays
  leave(v) {
    this.group.visible = !v;
    for (const q of [this.body, this.cord]) q?.shades.forEach((m) => (m.visible = !v));
  }
  // is the finger on it? m: how wide a finger is here, in the scene's units
  hit(ray, m) {
    if (!this.joints) return false;
    const [A, K, J, B] = this.joints,
      q = (a, b, r) => ray.distanceSqToSegment(a, b) < (r * this.k + m) ** 2,
      f = V3(A.x, 0.03, A.z);
    return (
      q(J, B.clone().lerp(J, -0.3), 0.13) ||
      q(A, K, 0.012) ||
      q(K, J, 0.012) ||
      q(f, f.clone().setY(0.031), 0.13)
    );
  }
  // a small click: two very short knocks, metal and plastic
  click(on) {
    try {
      const c = (this.ctx ||= new (window.AudioContext || window.webkitAudioContext)());
      c.resume();
      const t0 = c.currentTime + 0.005;
      for (const [dt, f, g, len] of on
        ? [
            [0, 3100, 0.3, 0.012],
            [0.028, 1700, 0.42, 0.02],
          ]
        : [
            [0, 2300, 0.3, 0.012],
            [0.034, 1250, 0.36, 0.022],
          ]) {
        const n = Math.round(c.sampleRate * len * 2),
          b = c.createBuffer(1, n, c.sampleRate),
          a = b.getChannelData(0);
        for (let i = 0; i < n; i++)
          a[i] = (Math.random() * 2 - 1) * Math.exp(-i / (c.sampleRate * len * 0.28));
        const s = c.createBufferSource(),
          q = c.createBiquadFilter(),
          v = c.createGain();
        s.buffer = b;
        q.type = 'bandpass';
        q.frequency.value = f;
        q.Q.value = 2.2;
        v.gain.value = g;
        s.connect(q).connect(v).connect(c.destination);
        s.start(t0 + dt);
      }
    } catch {}
  }
}
