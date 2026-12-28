// The eyes on the body. Kinds are drawings (parts/eyes.js); here they become solids that ride on
// the skin. A body only says where a pair belongs (eye, eyeSize, nose), and every material asks
// where the eyes are through EYES (shaders/eyes.js).
import * as THREE from 'three';
import { EYES as KINDS } from '../parts/eyes.js';
import { MATERIALS } from '../parts/materials.js';
import { SLOTS } from './shaders/eyes.js';
import { eyeballFrag, eyeballVert } from './shaders/eyeball.js';
import { DEPTH, toBelow, toEye } from './shaders/depth.js';
import { RING, makeCord, makeLid } from './eyeparts.js';
import { paintAt } from './patches.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  V4 = (...a) => new THREE.Vector4(...a),
  RAD = Math.PI / 180,
  cl = (x, a, b) => Math.min(b, Math.max(a, x)),
  mix = (a, b, k) => a + (b - a) * k,
  lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const LEFT = 0,
  MIDDLE = 2,
  NOSE = 3; // the slots; 1 is the right eye

// what a drawing may leave out
const REST = {
  pill: 0,
  flat: 2,
  bend: 0,
  r: 0,
  up: 90,
  low: -90,
  px: 0,
  py: 0,
  ps: 0,
  tilt: 0,
  spin: 0,
};
const KEYS = ['x', 'y', 'w', 'h', 'd', ...Object.keys(REST)];

// wet: roughness and metal of the body, strength and roughness of the clear coat
// show: strength of the room in it, size of its window
const FINISH = {
  oval: { wet: [0.16, 0.85, 1, 0.03], show: [1, 1] },
  bead: { wet: [0.08, 0.6, 1, 0.02], show: [1.1, 1.2] },
  sleepy: { wet: [0.14, 0.7, 1, 0.03], show: [1, 0.82] },
  button: { wet: [0.28, 0, 0.9, 0.07], show: [0.85, 1], BUTTON: 1 },
  white: { wet: [0.3, 0.6, 1, 0.03], show: [1.5, 0.7], PUPIL: 1, LOOK_R: '1.0', LOOK_K: '.88' },
  iris: {
    wet: [0.35, 0.35, 1, 0.02],
    show: [1.7, 0.85],
    PUPIL: 1,
    IRIS: 1,
    LOOK_R: '1.7',
    LOOK_K: '.45',
  },
};
// gloss is one look with three finishes
const finishOf = (id) => (KINDS[id].look === 'gloss' ? id : KINDS[id].look);

export const eyeUniforms = () => ({
  uEyeI: { value: Array.from({ length: SLOTS }, () => new THREE.Matrix4()) },
  uEyeA: { value: Array.from({ length: SLOTS }, () => V4(1, 1, 0, 0)) },
  uEyeB: { value: Array.from({ length: SLOTS }, () => V4(1, 0, 0, 0)) },
  uEyeK: { value: V4(0.0067, 0, 0, 0) },
});

// where skin must be fine enough to rise against an eye. Wide-set eyes keep the wide region
export const regionOf = (body, mid) => {
  const U = (0.0067 * body.eye[2]) / 0.098,
    c = mid.clone();
  return (x, y, z, nz) =>
    nz > -0.1 &&
    z > c.z - 0.22 &&
    ((x - c.x) / (37 * U)) ** 2 + ((y - c.y - 5 * U) / (28 * U)) ** 2 < 1;
};
const partsOf = (kit) => [...kit.up, ...kit.low, ...(kit.cord ? [kit.cord] : [])];

export class Eyes {
  constructor(creature) {
    this.m = creature;
    this.id = null;
    this.slots = Array.from({ length: SLOTS }, () => ({
      at: new THREE.Matrix4(),
      now: null,
      parts: null,
    }));
    this.geo = new THREE.SphereGeometry(1, 72, 48);
    this.store = {};
  }
  // a new body: where its skin moves, left, right and middle. places: rest points of the pair
  seat(places) {
    const m = this.m;
    this.clear();
    this.places = places;
    const [a, b] = places,
      c = a.p.clone().add(b.p).multiplyScalar(0.5);
    this.nose = this.noseAt();
    this.w = [a.p, b.p, c, ...(this.nose ? [this.nose.p] : [])].map((p) =>
      m.weights(p.x, p.y, p.z),
    );
    this.res = null;
  }
  // where the nose stands: the skin in front of its place, and the way that skin looks
  noseAt() {
    const m = this.m,
      g = m.body.nose;
    if (!g) return null;
    const P = m.surface,
      N = m.coat.geo.attributes.normal,
      p = V3(g.p[0], g.p[1], 0),
      n = V3();
    let W = 0;
    for (let i = 0; i < P.count; i++) {
      if (N.getZ(i) < 0.2 || P.getZ(i) < 0) continue;
      const w = Math.exp(-((P.getX(i) - p.x) ** 2 + (P.getY(i) - p.y) ** 2) / 0.00022);
      if (w < 1e-4) continue;
      W += w;
      p.z += P.getZ(i) * w;
      n.x += N.getX(i) * w;
      n.y += N.getY(i) * w;
      n.z += N.getZ(i) * w;
    }
    p.z /= W || 1;
    return { p, n: n.normalize() };
  }
  // a colour, or null: what suits the coat
  tint(c) {
    this.color = c;
  }
  set(id) {
    if (!KINDS[id]) id = 'oval';
    if (id === this.id && this.slots.some((s) => s.parts)) return;
    this.id = id;
    this.clear();
    const { one } = KINDS[id];
    for (const i of one ? [MIDDLE] : [0, 1]) this.slots[i].parts = this.build(i, id);
    if (this.nose) this.slots[NOSE].parts = this.build(NOSE, 'oval');
  }
  // parts are kept once made, so that a change of eyes does not wait for the graphics card twice
  build(i, id) {
    const m = this.m,
      P = (this.store[i + finishOf(id)] ||= this.make(i, id));
    m.group.add(P.mesh);
    m.castScene.add(P.shades[0]);
    m.belowScene.add(P.shades[1]);
    return P;
  }
  // all kinds prepared in a quiet moment
  async warm(renderer, cam) {
    const s = new THREE.Scene();
    for (const [id, K] of Object.entries(KINDS)) {
      const i = K.one ? MIDDLE : LEFT,
        P = (this.store[i + finishOf(id)] ||= this.make(i, id));
      if (P.mesh.parent) continue;
      for (const q of [P.mesh, ...this.skinParts(P)])
        if (!q.parent) {
          q.visible = true;
          s.add(q);
        }
    }
    try {
      await renderer.compileAsync(s, cam);
    } catch {}
    for (const q of [...s.children]) {
      s.remove(q);
      q.visible = false;
    }
  }
  make(i, id) {
    const m = this.m,
      { wet, show, ...defines } = FINISH[finishOf(id)],
      u = {
        ...m.u,
        uS: { value: V4(1, 1, 1, 2) },
        uQ: { value: new THREE.Vector2() },
        uInk: { value: new THREE.Color() },
        uMetal: { value: new THREE.Color(0.22, 0.23, 0.26) },
        uThread: { value: new THREE.Color() },
        uPup: { value: V4() },
        uLid: { value: new THREE.Vector2(9, -9) },
        uSpin: { value: 0 },
        uThick: { value: 0.006 },
        uSlot: { value: i },
        uC: { value: new THREE.Color() },
        uC0: { value: new THREE.Color() },
        uC1: { value: new THREE.Color() },
        uInv: { value: m.u.uEyeI.value[i] },
        uWet: { value: V4(...wet) },
        uShow: { value: V3(show[0], show[1], 0) },
      },
      mk = (tail, fragmentShader) => {
        const q = new THREE.Mesh(
          this.geo,
          new THREE.ShaderMaterial({
            glslVersion: THREE.GLSL3,
            uniforms: u,
            defines,
            vertexShader: eyeballVert(tail),
            fragmentShader,
          }),
        );
        q.frustumCulled = q.matrixAutoUpdate = q.visible = false;
        return q;
      };
    return {
      u,
      mesh: mk(toEye, eyeballFrag),
      shades: [mk(toEye, DEPTH), mk(toBelow, DEPTH)],
      lids: !!KINDS[id].lids,
      kits: {},
    };
  }
  // what the body's material adds: two lids of the same stuff, and a cord round the eye
  skinParts(P) {
    const id = this.m.coat.id || 'fur',
      own = this.m.coat.own;
    return partsOf(
      (P.kits[id] ||= {
        up: P.lids ? makeLid(id, own, P.u, 1) : [],
        low: P.lids ? makeLid(id, own, P.u, -1) : [],
        cord: MATERIALS[id].trim ? makeCord(id, own, P.u) : null,
      }),
    );
  }
  dressed(P) {
    const id = this.m.coat.id || 'fur';
    if (P.worn !== id || P.coat !== this.m.coat) {
      P.on?.forEach((q) => q.removeFromParent());
      const old = P.coat && P.coat !== this.m.coat ? P.kits : null;
      if (old) P.kits = {};
      P.on = this.skinParts(P);
      if (old) this.strip(old); // after the new ones are made, so that the programs stay
      P.on.forEach((q) => {
        q.visible = false;
        this.m.group.add(q);
      });
      P.worn = id;
      P.coat = this.m.coat;
    }
    return P.kits[id];
  }
  strip(kits) {
    for (const q of Object.values(kits).flatMap(partsOf)) {
      q.material.uniforms.tRing?.value.dispose();
      q.material.dispose();
    }
  }
  // f: what the creature does now (motion.js); dt in seconds
  update(f, dt) {
    const m = this.m,
      u = m.u,
      K = KINDS[this.id],
      wide = m.body.wide || 1,
      U = (0.0067 * (m.body.eye[2] / wide)) / 0.098,
      hold = MATERIALS[m.coat.id || 'fur'],
      C = u.uC.value,
      k = 1 - Math.exp(-dt / 0.045);
    const want = K.draw({
      ...f,
      gx: cl(f.look[0] / 0.5, -1, 1),
      gy: cl(f.look[1] / 0.42, -1, 1),
      eyeSize: m.body.eyeSize.map((x) => x / U),
      gap: m.body.eye[2] / wide / U,
    });
    if (this.nose) want[NOSE] = { x: 0, y: 0, d: 5, ...m.body.nose };
    u.uEyeK.value.set(U, hold.hold || 0, hold.trim ? 1 : 0, 0);
    this.dark = (lum(C) + 0.05) / 0.0575 < (this.dark ? 3.2 : 2.9);
    const frames = this.w.map((w) => m.blend(w));

    this.slots.forEach((s, i) => {
      const P = s.parts,
        B = u.uEyeB.value[i];
      if (!P) {
        B.w = 0;
        return;
      }
      // glide to where the drawing wants it
      const to = { ...REST, ...want[i] };
      s.now ||= { ...to };
      for (const q of KEYS) s.now[q] += (to[q] - s.now[q]) * (q === 'spin' ? 1 : k);
      const p = { ...s.now };
      if (i !== NOSE) K.blink(p, f.blink);
      const on = p.w > 1.4 && p.h > 1,
        Z = this.dressed(P);
      P.mesh.visible = P.shades[1].visible = on;
      P.shades[0].visible = on && !hold.shell; // on skin lit per pixel byEye draws the shadow
      B.w = on ? 1 : 0;
      if (!on) {
        P.on.forEach((q) => (q.visible = false));
        return;
      }
      this.stand(i, p, P, Z, { U, hold, frame: frames[i] });
      this.paint(i, P.u, K.look);
      if (P.lids) this.close(p, P.u, Z, U);
    });
  }
  // place and size of one eye. p: the drawing of this moment, in units of U
  stand(i, p, P, Z, { U, hold, frame }) {
    const m = this.m,
      u = m.u,
      W = P.u,
      T = i === NOSE ? this.nose : null,
      hw = (p.w / 2) * U,
      hh = (p.h / 2) * U,
      hd = p.d * U,
      len = u.uLen.value,
      c = T ? T.p : m.mid,
      x = c.x + p.x * U * (i < MIDDLE ? m.body.wide || 1 : 1),
      y = c.y + p.y * U,
      e = 0.01,
      zx = (m.faceZ(x + e, y) - m.faceZ(x - e, y)) / (2 * e),
      zy = (m.faceZ(x, y + e) - m.faceZ(x, y - e)) / (2 * e),
      n = T ? T.n.clone() : V3(-zx, -0.6 * zy, 1).normalize(),
      bow = (0.5 * hw * hw * 0.5) / 0.2,
      seat =
        0.003 +
        len * 0.15 +
        bow * 0.8 -
        hd * (hold.press || 0.3) +
        len * 0.27 * Math.max(0, 1 - hh / 0.026) +
        u.uPuff.value +
        u.uSeat.value,
      o = V3(x, y, T ? T.p.z : this.skin(x, y)).addScaledVector(n, seat),
      X = V3(0, 1, 0).cross(n).normalize(),
      Y = n.clone().cross(X),
      M = this.slots[i].at;
    if (Z.cord) {
      this.ring(Z.cord, p, { o, n, X, Y, hw, hh, U });
      Z.cord.visible = true;
    }
    M.copy(this.frame(o, frame)).multiply(new THREE.Matrix4().makeBasis(X, Y.normalize(), n));
    if (p.r) M.multiply(new THREE.Matrix4().makeRotationZ(p.r * RAD));
    const tilt = p.tilt * RAD;
    u.uEyeI.value[i].copy(M).invert();
    u.uEyeA.value[i].set(hw, hh * Math.max(Math.cos(tilt), 0.16), p.pill, p.bend * U);
    u.uEyeB.value[i].set(hd, seat, 0, 1);
    W.uS.value.set(hw, hh, hd, p.flat);
    W.uQ.value.set(p.pill, p.bend * U);
    W.uSpin.value = p.spin * RAD;
    W.uShow.value.z = KINDS[this.id].look === 'gloss' && !hold.shell ? 0.6 : 0;
    W.uPup.value.set(p.px * U, p.py * U, (p.ps / 2) * U, 0);
    for (const q of [P.mesh, ...P.shades, ...P.on]) {
      q.matrix.copy(M);
      if (tilt)
        q.matrix
          .multiply(new THREE.Matrix4().makeTranslation(0, 0, Math.sin(tilt) * hh * 0.75))
          .multiply(new THREE.Matrix4().makeRotationX(tilt));
      q.matrixWorldNeedsUpdate = true;
    }
  }
  // the lids: how far each hangs, and never one through the other
  close(p, W, Z, U) {
    const thick = 0.85 * U,
      gap = thick / ((W.uS.value.y + W.uS.value.z) / 2) / RAD;
    if (p.up - p.low < gap && p.low > -88) {
      const c = (p.up + p.low) / 2;
      p.up = c + gap / 2;
      p.low = c - gap / 2;
    }
    W.uThick.value = thick;
    W.uLid.value.set(p.up > 84 ? 9 : p.up * RAD, p.low < -88 ? -9 : p.low * RAD);
    Z.up.forEach((q) => (q.visible = p.up <= 84));
    Z.low.forEach((q) => (q.visible = p.low >= -88));
  }
  region() {
    return regionOf(this.m.body, this.m.mid);
  }
  // colours of one eye: the coat round it, and the glass, the horn or the iris
  paint(i, W, look) {
    const { u, body } = this.m,
      C = u.uC.value,
      ink = W.uInk.value,
      thread = W.uThread.value,
      metal = W.uMetal.value,
      at = i === NOSE ? this.nose.p : this.places[i === MIDDLE ? LEFT : i].p;
    for (const q of ['uC', 'uC0', 'uC1']) paintAt(body, at, u[q].value, W[q].value);
    if (i === NOSE) {
      const pale = lum(ink.set(body.nose.color)) > 0.05;
      metal.setRGB(0.05, 0.05, 0.055);
      thread
        .copy(ink)
        .multiplyScalar(pale ? 0.55 : 1.5)
        .addScalar(pale ? 0 : 0.012);
      return;
    }
    // without a colour of its own: amber on a near-black coat, a blue or an amber iris
    const nearBlack = look === 'gloss' && lum(C) + 0.05 < 0.118 && C.r > C.b * 0.4,
      tint = this.color || (nearBlack ? '#d5861c' : null);
    if (look === 'iris') {
      const own = C.r > C.b * 1.6 && C.r + C.g > 0.5 ? '#1f93a8' : '#e8a01c';
      ink.set(tint || own);
      if (tint && lum(ink) < 0.01) ink.set('#33271f');
      return;
    }
    if (look === 'button') {
      ink.set(tint || (this.dark ? '#e9d9bd' : '#2b1a14'));
      thread.set(lum(ink) > 0.16 ? '#7a2d20' : '#f3dcb4');
      return;
    }
    if (!tint || lum(ink.set(tint)) < 0.01) {
      ink.set('#0b090d');
      thread.setRGB(0.016, 0.019, 0.028);
      metal.setRGB(0.22, 0.23, 0.26);
      return;
    }
    metal.copy(ink).multiplyScalar(0.7).addScalar(0.05);
    thread.copy(ink).multiplyScalar(1.7);
    if (look === 'white' && lum(ink) > 0.5) {
      // pearl on white: smoky, or the look is lost
      ink.multiplyScalar(0.12);
      thread.multiplyScalar(0.22);
    } else ink.multiplyScalar(lum(ink) > 0.5 ? 0.55 : 0.16);
  }
  // the line of the cord: the eye's outline in even steps, a little outside it, on the skin
  ring(q, p, f) {
    const { o, n, X, Y, hw, hh, U } = f,
      R = Math.min(hw, hh),
      T = q.material.uniforms.tRing.value,
      D = T.image.data,
      r = Math.min(q.rope ? 0.92 * U : 0.6 * U, R * 0.5),
      L = [0],
      pts = [],
      N = 240,
      pl = p.pill,
      h = this.m.u.uPuff.value + (q.rope ? 0.0085 : 0.001),
      a = p.r * RAD,
      c = Math.cos(a),
      d = Math.sin(a);
    for (let k = 0; k <= N; k++) {
      const w = (k / N) * 6.283185,
        x = Math.cos(w),
        y = Math.sin(w),
        e = x * mix(hw, R, pl) + pl * (hw - R) * cl(x * 3.2, -1, 1),
        v = e / hw;
      pts.push([
        e,
        y * mix(hh, R, pl) +
          pl * (hh - R) * cl(y * 3.2, -1, 1) +
          p.bend * U * (0.45 - 0.95 * v * v),
      ]);
      if (k) L.push(L[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
    }
    for (let k = 0, j = 0; k < RING; k++) {
      const s = (k / RING) * L[N];
      while (L[j + 1] < s) j++;
      const t = (s - L[j]) / (L[j + 1] - L[j] || 1),
        A = pts[j],
        B = pts[j + 1],
        l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1,
        x = A[0] + (B[0] - A[0]) * t + ((B[1] - A[1]) / l) * r * 0.55,
        y = A[1] + (B[1] - A[1]) * t - ((B[0] - A[0]) / l) * r * 0.55,
        X1 = c * x - d * y,
        Y1 = d * x + c * y,
        P = o.clone().addScaledVector(X, X1).addScaledVector(Y, Y1);
      P.z = this.skin(P.x, P.y);
      D[k * 4] = x;
      D[k * 4 + 1] = y;
      D[k * 4 + 2] = P.sub(o).dot(n) + h + r * 0.25;
    }
    T.needsUpdate = true;
    q.material.uniforms.uRope.value.set(r, Math.round(L[N] / (q.rope ? 3.1 * U : 1.6 * U)), 0, 0);
  }
  // the brow as a smooth height, corrected where the cloth really stands
  skin(x, y) {
    const m = this.m,
      [a, b] = this.places;
    this.res ||= [a, b].map((q) => q.p.z - m.faceZ(q.p.x, q.p.y));
    const k = cl((x - a.p.x) / (b.p.x - a.p.x), 0, 1);
    return m.faceZ(x, y) + mix(this.res[0], this.res[1], k);
  }
  frame(p, M) {
    const m = this.m,
      o = m.posed(p.clone(), M),
      x = m.posed(p.clone().add(V3(0.01, 0, 0)), M).sub(o),
      y = m.posed(p.clone().add(V3(0, 0.01, 0)), M).sub(o),
      X = x.normalize(),
      Z = X.clone().cross(y).normalize();
    return new THREE.Matrix4().makeBasis(X, Z.clone().cross(X), Z).setPosition(o);
  }
  // for the camera and the gaze: the middle of the face in space
  centre(out) {
    const s = this.slots.filter((_, i) => i !== NOSE && this.m.u.uEyeB.value[i].w);
    out.set(0, 0, 0);
    s.forEach((q) => {
      out.x += q.at.elements[12] / s.length;
      out.y += q.at.elements[13] / s.length;
      out.z += q.at.elements[14] / s.length;
    });
    return out;
  }
  clear() {
    for (const s of this.slots) {
      s.now = null;
      if (s.parts) {
        const P = s.parts;
        for (const q of [P.mesh, ...P.shades, ...(P.on || [])]) {
          q.removeFromParent();
          q.visible = false;
        }
        P.worn = null;
        s.parts = null;
      }
    }
    this.m.u.uEyeB.value.forEach((v) => (v.w = 0));
  }
}
