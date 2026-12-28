// A body of liquid glass. The middle is clear and calm; all bending happens in a band at the rim,
// where what stands behind is squeezed. Once a frame:
//   1 back    the far wall of the body, small
//   2 behind  the room and further limbs as a picture with mips
//   3 the body itself reads that picture
// The band comes from two measures: how far the outline of the whole body is (one calm shape, a
// picture of distances) and how the skin turns away (limbs in front of limbs).
import * as THREE from 'three';
import { FULLSCREEN_UV, pass } from './pass.js';
import { BACK, BACK_VERT, DIST, FAR, JUMP, LENS, LENS_VERT, SEED, SOFT } from './shaders/glass.js';

const v = (value) => ({ value });
const material = (uniforms, vertexShader, fragmentShader, more = {}) =>
  new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms,
    vertexShader,
    fragmentShader,
    ...more,
  });
const filter = (uniforms, fragmentShader) =>
  material(uniforms, FULLSCREEN_UV, fragmentShader, { depthTest: false, depthWrite: false });
const target = (more = {}) =>
  new THREE.WebGLRenderTarget(4, 4, {
    type: THREE.HalfFloatType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    ...more,
  });
const MIDDLE = new THREE.Vector3(0, 0.45, 0);
const BEHIND = 5; // a layer for eyes that are seen through the body

export class Glass {
  constructor(shared) {
    this.back = target();
    this.behind = target({
      samples: 4,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
    });
    this.marks = [0, 1].map(() =>
      target({
        type: THREE.FloatType,
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        depthBuffer: false,
      }),
    );
    this.far = [0, 1].map(() => target({ depthBuffer: false }));
    this.eyes = target();
    this.u = Object.assign(shared, {
      uSet: v(0),
      uThru: v(new THREE.Color(1, 1, 1)),
      uTint: v(0.5),
      uLine: v(2),
      uBand: v(0.13),
      uPxu: v(1),
      uVP: v(new THREE.Matrix4()),
      uAxis: v(new THREE.Vector3()),
      tBehind: v(this.behind.texture),
      tBack: v(this.back.texture),
      tSd: v(this.far[0].texture),
      tEyes: v(this.eyes.texture),
      uBehindEyes: v(0),
    });
    this.backScene = new THREE.Scene();
    this.springs = [
      { x: 0, v: 0, w: 19, z: 0.11 }, // a sway
      { x: 0, v: 0, w: 14, z: 0.13 }, // a bulge that runs up the body
    ];
    this.poke = 0;
    this.seed = filter({ t: v(this.back.texture) }, SEED);
    this.jump = filter({ t: v(null), s: v(1) }, JUMP);
    this.dist = filter({ t: v(null), k: v(1), uBand: this.u.uBand }, DIST);
    this.soft = filter({ t: v(null), a: v(new THREE.Vector2()), g: v(2) }, SOFT);
  }
  // its programs, for a body or made aside before glass is first shown
  materials(u) {
    const lens = (taps) => material(u, LENS_VERT, LENS, { defines: { TAPS: taps, FINE: 1 } });
    return {
      fine: lens(7),
      light: lens(1),
      back: material(u, BACK_VERT, BACK, { side: THREE.BackSide }),
      far: material(u, LENS_VERT, FAR, { transparent: true }),
    };
  }
  // the body in glass, on the moving skin of a coat (skins.js made its shape)
  build(coat) {
    const M = this.materials({ ...this.u, ...coat.own }),
      mesh = (m, geo = coat.geo) => {
        const q = new THREE.Mesh(geo, m);
        q.frustumCulled = false;
        return q;
      },
      K = {
        fine: M.fine,
        light: M.light,
        shell: mesh(M.fine, coat.ground.glass.fine),
        back: mesh(M.back),
        far: mesh(M.far),
        dispose: () => Object.values(M).forEach((m) => m.dispose()),
      };
    K.far.renderOrder = 20;
    K.far.visible = false;
    return K;
  }
  // what is worn now: K from build() and d of parts/materials.js, or null
  use(K, d, group) {
    this.K?.far.removeFromParent();
    this.backScene.clear();
    this.K = K;
    if (!K) return;
    this.u.uTint.value = d.tint;
    this.u.uPuff.value = d.puff;
    group.add(K.far);
    this.backScene.add(K.back);
  }
  // w, h: pixels of the canvas · tier: 0..4, how good · css: its width in the page
  size(w, h, tier, css) {
    this.tier = tier;
    const part = (t, k) =>
      t.setSize(Math.max(8, Math.round(w * k)), Math.max(8, Math.round(h * k)));
    for (const t of [this.behind, this.eyes]) part(t, [0.35, 0.42, 0.5, 0.6, 0.75][tier]);
    // fine enough that thin things behind the glass (the lamp) bend without steps
    for (const t of [this.back, ...this.marks, ...this.far])
      part(t, [0.24, 0.34, 0.5, 0.6, 0.7][tier]);
    this.u.uLine.value = Math.max(1.1, (1.25 * w) / css);
  }
  // jelly: two springs pushed by whatever the creature does (o: motion.js). Returns the last two
  // numbers of uP1
  gel(dt, o, calm) {
    const now = [o.p0[3], o.p0[1] * 0.5 + o.p0[2] * 0.35, o.p1[1]],
      on = this.K ? calm : 0,
      step = Math.max(dt, 0.004),
      was = this.was || now,
      d = now.map((x, i) => (x - was[i]) / step),
      poke = this.u.uPoke.value.w / 0.03,
      dp = (poke - this.poke) / step,
      push = [(-d[0] * 10 - d[2] * 6 + dp * 1.1) * on, (d[1] * 8 + dp * 0.35) * on],
      n = Math.max(1, Math.ceil(dt * 120)),
      soft = (x, most) => most * Math.tanh(x / most);
    this.was = now;
    this.poke = poke;
    this.springs.forEach((s, k) => {
      for (let i = 0; i < n; i++) {
        s.v += ((-s.w * s.w * s.x - 2 * s.z * s.w * s.v + push[k] * 2.2) * dt) / n;
        s.x += (s.v * dt) / n;
      }
    });
    return [soft(this.springs[1].x, 0.045), soft(this.springs[0].x, 0.085)];
  }
  // what the body needs before it is drawn in this frame
  render(r, scene, cam, eyes, dt) {
    const u = this.u,
      K = this.K;
    u.uSet.value += ((K ? 1 : 0) - u.uSet.value) * (1 - Math.exp(-dt * 7));
    if (!K) return;
    const C = u.uC.value,
      m = Math.max(C.r, C.g, C.b, 0.02),
      t = u.uTint.value;
    u.uThru.value.setRGB(
      ...[C.r, C.g, C.b].map((x) => 1 - (1 - (x / m) * 0.9 - 0.1) * (0.35 + 0.6 * t)),
    );
    cam.updateMatrixWorld();
    u.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    cam.getWorldDirection(u.uAxis.value);
    const fine = this.tier > 1;
    K.shell.material = fine ? K.fine : K.light;
    r.setClearColor(0, 0);
    r.setRenderTarget(this.back);
    r.render(this.backScene, cam);
    this.outline(r, cam);
    const hidden = this.eyesBehind(r, scene, cam, eyes);
    K.shell.visible = false;
    K.far.visible = fine;
    r.setRenderTarget(this.behind);
    r.render(scene, cam);
    K.shell.visible = true;
    K.far.visible = false;
    hidden.forEach((q) => (q.visible = true));
    r.setRenderTarget(null);
  }
  // the picture of distances
  outline(r, cam) {
    const { seed, jump, dist, soft, u } = this,
      D = cam.position.distanceTo(MIDDLE),
      px = this.back.height / (2 * D * Math.tan((cam.fov * Math.PI) / 360)), // in one unit
      [far, spare] = this.far;
    let [a, b] = this.marks;
    pass(r, seed, a);
    const jumps = Math.ceil(Math.log2(px * u.uBand.value * 1.15)) - 1;
    for (let s = 2 ** Math.max(0, Math.min(8, jumps)); s >= 1; s /= 2) {
      jump.uniforms.t.value = a.texture;
      jump.uniforms.s.value = s;
      pass(r, jump, b);
      [a, b] = [b, a];
    }
    dist.uniforms.t.value = a.texture;
    dist.uniforms.k.value = 1 / px;
    soft.uniforms.g.value = Math.max(1, px * 0.0125);
    u.uPxu.value = px * 2;
    pass(r, dist, far);
    for (let i = 0; i < 2; i++) {
      soft.uniforms.t.value = far.texture;
      soft.uniforms.a.value.set(1, 0);
      pass(r, soft, spare);
      soft.uniforms.t.value = spare.texture;
      soft.uniforms.a.value.set(0, 1);
      pass(r, soft, far);
    }
  }
  // eyes are seen through the body only from behind. They get a picture of their own, so that the
  // lens does not smear them. Returns what it has hidden
  eyesBehind(r, scene, cam, eyes) {
    const hidden = [],
      behind = [],
      A = this.u.uAxis.value;
    for (const s of eyes.slots) {
      if (!s.parts) continue;
      const e = s.at.elements,
        away = e[8] * A.x + e[9] * A.y + e[10] * A.z > 0.1;
      for (const q of [s.parts.mesh, ...(s.parts.on || [])]) {
        if (!q.visible) continue;
        q.visible = false;
        hidden.push(q);
        if (away) behind.push(q);
      }
    }
    this.u.uBehindEyes.value = behind.length ? 1 : 0;
    if (!behind.length) return hidden;
    const layers = cam.layers.mask;
    for (const q of behind) {
      q.visible = true;
      q.traverse((x) => x.layers.enable(BEHIND));
    }
    cam.layers.set(BEHIND);
    r.setClearColor(0, 0);
    r.setRenderTarget(this.eyes);
    r.render(scene, cam);
    cam.layers.mask = layers;
    for (const q of behind) q.visible = false;
    return hidden;
  }
}
