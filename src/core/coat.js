// The coat: a skin that is simulated on the graphics card (every point: where it is, how it bends,
// how it was stroked, how much light it gets), the hairs that stand on it, and any other material
// that is put on instead.
import * as THREE from 'three';
import { POSE, SHADOW, STUDIO, TONE, coat } from './shaders/common.js';
import { LAMP_SHADOW } from './shaders/lamp.js';
import { HAIR, OCT } from './shaders/hair.js';
import { EYES } from './shaders/eyes.js';
import { MATERIALS } from '../parts/materials.js';
import { FULLSCREEN, POINT, WIDTH, pass, table } from './pass.js';
import { slices } from './idle.js';
import { ROOT, blade, plant } from './roots.js';
import { skins, skinOf } from './skins.js';
import { shellMaterial } from './shells.js';
import { curlGeometry, curlMaterial } from './curls.js';
import { cuffGeometry, threadMaterial } from './thread.js';
import { finGeometry, finMaterial } from './fin.js';
import { fuzzMaterial } from './fuzz.js';
import { bake, mapUniforms } from './bake.js';

export const JOINTS = 24;
const ROWS = JOINTS / 4;

const KIDS = 8,
  M_ = new THREE.Matrix4(),
  FUR_LOOK = { glslVersion: THREE.GLSL3, side: THREE.DoubleSide, alphaToCoverage: true };
export class Coat {
  // what is known of a body before it is on the stage: its points, who moves them, where hair
  // stands
  static async make(geo, weights, thickAt, most, rest = slices()) {
    const P = geo.attributes.position,
      N = geo.attributes.normal,
      n = P.count,
      H = Math.ceil(n / WIDTH),
      g = {
        pos: new Float32Array(WIDTH * H * 4),
        nor: new Float32Array(WIDTH * H * 4),
        wt: new Float32Array(WIDTH * H * 4 * ROWS),
        comb: new Float32Array(n * 3),
        thick: new Float32Array(n),
        H,
        most,
      },
      { pos, nor, wt, comb, thick } = g,
      f = new THREE.Vector3(),
      m = new THREE.Vector3(),
      S = Math.sin;
    for (let i = 0; i < n; i++) {
      if (!(i & 63)) {
        const w = rest();
        if (w) await w;
      }
      const x = P.getX(i),
        y = P.getY(i),
        z = P.getZ(i);
      m.fromBufferAttribute(N, i);
      thick[i] = thickAt(x, y, z);
      pos.set(
        [
          x,
          y,
          z,
          geo.attributes._coat.getX(i) * (geo.attributes._coat.getY(i) > 0.5 ? 0.3 : thick[i]),
        ],
        i * 4,
      );
      nor.set([m.x, m.y, m.z, 0], i * 4);
      const w = weights(x, y, z);
      for (let b = 0; b < ROWS; b++) wt.set(w.slice(b * 4, b * 4 + 4), (b * H * WIDTH + i) * 4);
      // the coat falls down the body in slow swirls; on top it opens from a crown
      const up = Math.max(0, m.y) ** 2;
      f.set(
        0.6 * S(y * 8 + z * 7) + 0.4 * S(z * 15 + y * 11 + x * 4) + x * 0.7,
        -0.9 + 0.45 * S(x * 12 + z * 9),
        0.6 * S(x * 10 + y * 6) + z * 0.9 + 0.45 + 0.9 * up,
      );
      f.addScaledVector(m, -f.dot(m));
      if (f.lengthSq() > 1e-4) f.multiplyScalar(1 / Math.max(0.3, f.length()));
      f.toArray(comb, i * 3);
    }
    g.roots = await plant(geo, comb, thick, most, rest);
    return g;
  }
  constructor(shared, geo, ground) {
    this.u = shared;
    this.ground = ground;
    this.geo = geo;
    this.most = ground.most;
    const { pos, nor, wt, H } = ground;
    this.H = H;
    this.data = [table(pos, H), table(nor, H), table(wt, H * ROWS)];
    const mk = () =>
      new THREE.WebGLRenderTarget(WIDTH, H, {
        count: 4,
        type: THREE.HalfFloatType,
        format: THREE.RGBAFormat,
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        depthBuffer: false,
      });
    this.a = mk();
    this.b = mk();
    this.reset = 1;
    this.maps = {
      tA: { value: null },
      tB: { value: null },
      tC: { value: null },
      tD: { value: null },
      tL: { value: null },
    };
    this.lit = new THREE.WebGLRenderTarget(WIDTH, H, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: false,
    });
    this.maps.tL.value = this.lit.texture;
    this.litMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      uniforms: { ...shared, ...this.maps, tP: { value: this.data[0] } },
      vertexShader: FULLSCREEN,
      fragmentShader: /* glsl */ `
  precision highp float;
  precision highp sampler2D;
  out vec4 o;
  uniform sampler2D tP, tA, tB;
  uniform float uLen, uPuff;
  ${OCT}
  ${STUDIO}
  ${LAMP_SHADOW}
  void main() {
    ivec2 i = ivec2(gl_FragCoord.xy);
    vec4 P = texelFetch(tP, i, 0);
    vec3 p = P.xyz+texelFetch(tA, i, 0).xyz, n = octD(texelFetch(tB, i, 0).xy);
    float puff = uPuff*min(1., P.w*2.3);
    o = vec4(lampShadow(p+n*(puff+uLen*P.w*.42+.010), .022, 0., 8, 12),
        lampShadow(p+n*(puff+uLen*P.w*.95+.012), .022, 1., 8, 12), 0., 1.);
  }
`,
    });
    this.sim = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        ...shared,
        tP: { value: this.data[0] },
        tN: { value: this.data[1] },
        tW: { value: this.data[2] },
        pA: { value: null },
        pB: { value: null },
        pC: { value: null },
        pD: { value: null },
        uReset: { value: 1 },
        uH: { value: H },
      },
      vertexShader: FULLSCREEN,
      fragmentShader: /* glsl */ `
  precision highp float;
  precision highp sampler2D;
  layout(location = 0) out vec4 oA;
  layout(location = 1) out vec4 oB;
  layout(location = 2) out vec4 oC;
  layout(location = 3) out vec4 oD;
  uniform sampler2D tP, tN, tW, pA, pB, pC, pD;
  uniform float uReset, uDt, uTime, uLen, uShiver, uPuff;
  uniform int uH;
  uniform mat4 uJoint[${JOINTS}];
  uniform vec4 uTouch, uPoke;
  uniform vec3 uTouchV, uPokeDir;
  ${POSE}
  ${SHADOW}
  ${OCT}
  void main() {
    ivec2 i = ivec2(gl_FragCoord.xy);
    vec4 P = texelFetch(tP, i, 0);
    vec3 p = P.xyz, n = texelFetch(tN, i, 0).xyz;
    mat4 M = mat4(0.);
    for (int b = 0; b < ${ROWS}; b++) {
      vec4 w = texelFetch(tW, i+ivec2(0, b*uH), 0);
      M += uJoint[b*4]*w.x+uJoint[b*4+1]*w.y+uJoint[b*4+2]*w.z+uJoint[b*4+3]*w.w;
    }
    vec3 q = p-uPoke.xyz;
    // a finger sinks into the filling, which gives way around it
    float dent = uPoke.w*exp(-dot(q, q)/.012);
    vec3 r = p+uPokeDir*dent+n*uPoke.w*.35*exp(-pow((length(q)-.17)/.07, 2.));
    vec3 s = (M*vec4(r, 1.)).xyz, sn = normalize(mat3(M)*n);
    float f = .012;
    s.y = s.y < f ? f*exp((s.y-f)/f*.9)*.999 : s.y; // the table is hard, the filling is not
    vec3 pp = pose(s);
    vec3 t = normalize(abs(sn.y) < .9 ? cross(sn, vec3(0, 1, 0)) : cross(sn, vec3(1, 0, 0))),
        bt = cross(sn, t);
    vec3 nn = normalize(cross(pose(s+t*.01)-pp, pose(s+bt*.01)-pp));
    vec3 off = pp-p;
    vec4 B = texelFetch(pB, i, 0), Cc = texelFetch(pC, i, 0), D = texelFetch(pD, i, 0);
    vec3 bend = Cc.xyz, bv = vec3(B.w, Cc.w, D.w), groom = D.xyz, prev =
        texelFetch(pA, i, 0).xyz;
    if (uReset > .5) {
      bend = bv = vec3(0.);
      prev = off;
      groom = vec3(0.);
    }
    vec3 v = clamp((off-prev)/max(uDt, .004), -2.5, 2.5);
    // long hair hangs behind the body, swings past its place and settles; the whole coat drifts
    // like in still air
    v -= nn*dot(v, nn);
    vec3 to = -v*.95+.05*vec3(sin(uTime*1.1+p.y*7.+p.x*5.), 0., cos(uTime*.9+p.x*6.))+
        uShiver*.2*vec3(sin(p.y*30.-uTime*6.), 0., cos(p.y*27.-uTime*5.));
    float w = mix(17., 10.5, clamp(uLen/.1, 0., 1.));
    for (int k = 0; k < 2; k++) {
      bv += ((to-bend)*w*w-bv*2.*.30*w)*uDt*.5;
      bend += bv*uDt*.5;
    }
    float bl = length(bend);
    if (bl > 1.5) bend *= 1.5/bl; // a stroke lays the pile; it rises again slowly
    vec3 td = pp+nn*uLen*.3-uTouch.xyz;
    float tf = exp(-dot(td, td)/(uTouch.w*uTouch.w)), sp = length(uTouchV);
    vec3 d = uTouchV-nn*dot(uTouchV, nn);
    groom = mix(groom, normalize(d+1e-5)*1.35, clamp(tf*min(sp, 1.6)*uDt*18., 0., 1.));
    groom *= exp(-uDt/6.);
    float sh = softShadow(pp+nn*(uLen*P.w*.6+uPuff*min(1., P.w*2.3)), .009, 0., 10, 16);
    float o0 = uReset > .5 ? sh : mix(texelFetch(pA, i, 0).w, sh, .5);
    oA = vec4(off, o0);
    oB = vec4(octE(nn), dent, bv.x);
    oC = vec4(bend, bv.y);
    oD = vec4(groom, bv.z);
  }
`,
    });
    const own = (this.own = {
      ...shared,
      ...this.maps,
      tP: { value: this.data[0] },
      ...mapUniforms(),
      uNear: { value: 0 },
      uKid: { value: 0 },
      uMany: { value: 1 },
      uFine: { value: 0 },
      uGap: { value: 0.005 },
      uPx: { value: 0.001 },
      uThin: { value: 1 },
      uMarkAt: { value: [] },
      uMarkUp: { value: [] },
      uMarkN: { value: [] },
    });
    // the cloth under the pile: dark, only seen where the coat parts
    geo.setAttribute('aThick', new THREE.BufferAttribute(ground.thick, 1));
    this.skinMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: own,
      vertexShader: /* glsl */ `
  precision highp sampler2D;
  in vec4 _light;
  in vec2 _coat;
  in float aThick;
  ${POINT}
  ${OCT}
  uniform sampler2D tL;
  uniform float uLen;
  ${STUDIO}
  ${EYES}
  out vec3 vR, vKey, vAmb, vS;
  out float vKnit;
  void main() {
    vS = normal;
    ivec2 id = tid();
    vec4 A = texelFetch(tA, id, 0), B = texelFetch(tB, id, 0);
    vec3 n = octD(B.xy), p = position+A.xyz;
    float so = eyeSocket(p, uLen);
    // sunk as deep as the roots of the hair, which are higher on a thin limb
    p += n*uLen*(-.18*_coat.x*aThick*(1.-_coat.y)-.12*so);
    gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
    vR = position;
    vKnit = _coat.y;
    float ao = clamp(_light.w, 0., 1.)*(1.-.55*so);
    vKey = uKeyCol*clamp((dot(n, uKeyDir)+.3)/1.3, 0., 1.)*mix(.1, 1., A.w)*mix(1., ao, .35)+
        lampAt(p, n, .3)*texelFetch(tL, id, 0).x;
    vAmb = ambient(normalize(_light.xyz+n))*mix(.34, 1., ao);
  }
`,
      fragmentShader: /* glsl */ `
  precision highp float;
  precision highp sampler2D;
  in vec3 vR, vKey, vAmb, vS;
  in float vKnit;
  out vec4 o;
  uniform vec3 uC;
  uniform sampler2D tFur;
  uniform float uFine;
  ${coat('vR', 'vR')}
  ${TONE}
  void main() {
    vec3 c = pow(uC, vec3(1.4))*mix(.34, .5, vKnit)*(vKey*.6+vAmb*.6);
    // near the camera the cloth is undercoat, not paint
    if (uFine > 0.) {
      vec3 w = pow(abs(normalize(vS)), vec3(4.));
      w /= w.x+w.y+w.z;
      vec4 f = texture(tFur, vR.zy*4.6)*w.x+texture(tFur, vR.xz*vec2(4.6, -4.6))*w.y+
          texture(tFur, vR.xy*4.6)*w.z;
      c = mix(c, mix(c*.55, pow(uC, vec3(1.12))*.62*(vKey*.6+vAmb*.6),
          smoothstep(.10, .95, f.b))*(1.+(f.x-.5)*.8), uFine*(1.-vKnit));
    }
    o = vec4(tone(c), 1.);
  }
`,
    });
    this.hairMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      side: THREE.DoubleSide,
      uniforms: own,
      vertexShader: HAIR,
      fragmentShader: `
  precision highp float;
  centroid in vec3 vC;
  centroid in vec2 vH;
  uniform float uFine;
  out vec4 o;
  void main() {
    float r = 1.-vH.x*vH.x;
    o = vec4(vC*mix(.86+.24*r, .60+.52*r-.10*vH.x, uFine), 1.-.5*smoothstep(.55, 1., vH.y));
  }
`,
      alphaToCoverage: true,
    });
    this.skin = new THREE.Mesh(geo, this.skinMat);
    this.roots = ground.roots.list;
    this.blades = {};
    this.rootA = Object.fromEntries(
      ROOT.map((k) => [k, new THREE.InstancedBufferAttribute(this.roots[k], 4)]),
    );
    this.hair = new THREE.Mesh(this.blade(5), this.hairMat);
    this.skin.frustumCulled = this.hair.frustumCulled = false;
    this.hair.renderOrder = 5;
    this.skin.renderOrder = 6;
    this.kids = [];
  }
  blade(seg, own) {
    return (this.blades[own ? 'own' + seg : seg] ||= (() => {
      const g = new THREE.InstancedBufferGeometry(),
        b = blade(seg);
      g.setAttribute('position', b.p);
      g.setIndex(b.i);
      for (const k in this.rootA) g.setAttribute(k, this.rootA[k]);
      return g;
    })());
  }
  // another material: its skin, loops, stitches and loose fibres. They are made aside; the function
  // that comes back puts them on. body: the creature as it was asked, for another may come
  // meanwhile
  async dress(id, body, rest = slices()) {
    const d = MATERIALS[id],
      G = this.ground,
      u = this.own;
    this.kit ||= {};
    let K = this.kit[id];
    if (d.shell && !K) {
      K = this.kit[id] = { parts: [] };
      const add = (g, m) => {
        const q = new THREE.Mesh(g, m);
        q.frustumCulled = false;
        K.parts.push(q);
        return q;
      };

      await skins(id, body, this.geo, G, body.region, rest);
      if (d.shell === 'glass') {
        K.glass = body.glass.build(this);
        K.parts.push(K.glass.shell);
      } else add(G[skinOf(d)], shellMaterial(id, u));
      if (d.shell === 'clay') {
        u.uMarkAt.value = G.clay.marks.at;
        u.uMarkUp.value = G.clay.marks.up;
        u.uMarkN.value = G.clay.marks.nor;
      }
      if (d.fuzz) {
        const g = this.blade(4, 1);
        K.fuzz = add(g, fuzzMaterial(u, d.fuzz));
        K.fuzz.renderOrder = 7;
      }
      if (d.curls) {
        G.curls ||= [curlGeometry(this.roots, 18), curlGeometry(this.roots, 32)];
        K.curls = add(G.curls[1], curlMaterial(u));
      }
      if (d.knit) {
        K.knit = add(G.knit.fine, threadMaterial(u));
      }
      if (d.knit || d.curls || d.shell === 'cord') {
        if (G.cuff === undefined) G.cuff = cuffGeometry(this.geo);
        if (G.cuff) add(G.cuff, threadMaterial(u));
      }
      if (d.fin) add((G.fin ||= finGeometry(this.geo)), finMaterial(u));
    }
    return () => {
      this.id = id;
      this.wearing?.forEach((q) => q.removeFromParent());
      this.wearing = K?.parts || [];
      this.wearing.forEach((q) => body.group.add(q));
      this.skin.visible = !d.shell;
      this.hair.visible = !d.shell;
      this.kids.forEach((q) => (q.visible = false));
      const v = this.u;
      v.uPuff.value = d.puff || 0;
      v.uDent.value = d.dent || 0;
      v.uSeat.value = d.seat || 0;
      v.uHigh.value = !d.shell || d.knit || d.curls ? 0.34 : 0.04;
      if (d.len) v.uLen.value = d.len;
      body.glass.use(K?.glass, d, body.group);
    };
  }
  // how much of it a device draws, k 0..1; n and seg: hairs, and steps in each. Loops are never
  // left out: each one covers a place of its own
  amount(k, n, seg) {
    const G = this.ground,
      d = MATERIALS[this.id || 'fur'],
      K = this.kit?.[this.id];
    if (!d.shell) return this.count(n, seg);
    this.k = k;
    if (K.fuzz) {
      const c = (K.fuzz.geometry.instanceCount = Math.min(
        this.most,
        Math.round(d.fuzz.n * k * (this.close ? 1 : 0.35)),
      ));
      this.own.uThin.value = (d.fuzz.n / c) ** 0.3;
    }
    if (K.curls) {
      K.curls.geometry = G.curls[k > 0.6 || this.close ? 1 : 0];
    }
    if (K.knit) K.knit.geometry = k > 0.6 || this.close ? G.knit.fine : G.knit.light;
  }
  // view: its height in units of the body, px: in pixels. Near, thread is rounder and shadows are
  // asked for every pixel
  look(view, px, dist, cam) {
    const u = this.own;
    this.near(view, cam);
    u.uNear.value = Math.min(1, Math.max(0, (1.15 - view) / 0.25));
    u.uPx.value = view / px / dist;
    const c = view < (this.close ? 1.2 : 1.05);
    if (c !== !!this.close) {
      this.close = c;
      if (this.id && this.id !== 'fur') this.amount(this.k ?? 1);
    }
  }
  // fewer hairs are thicker hairs: the coat stays closed
  count(n, seg) {
    n = Math.min(this.most, n);
    const g = (this.hair.geometry = this.blade(seg));
    g.instanceCount = n;
    this.n = n;
    this.seg = seg;
    this.seen = null;
    if (this.many > 1.01) this.hair.geometry = this.nearGeo || g;
    this.u.uWide.value = 0.00205 * (60000 / n) ** 0.6;
  }
  // Close up most of a coat is outside the picture. The same number of hairs is then spent on what
  // can be seen: the roots in view are listed again, and each carries up to KIDS finer hairs. It
  // grows in and out with the zoom, so there is no moment when it changes
  near(view, cam) {
    const u = this.own,
      fur = !this.id || this.id === 'fur',
      s = Math.min(1, Math.max(0, (1.75 - view) / 0.8)),
      k = fur ? s * s * (3 - 2 * s) : 0;
    if (!k) {
      if (this.nearOn) {
        this.nearOn = false;
        u.uFine.value = 0;
        u.uMany.value = this.many = 1;
        this.kids.forEach((q) => (q.visible = false));
        if (fur && this.n) this.count(this.n, this.seg);
      }
      return;
    }
    u.uFine.value = k;
    u.uGap.value = this.ground.roots.side / Math.sqrt(this.n);
    const now = performance.now(),
      e = cam.matrixWorld.elements,
      was = this.seen;
    this.nearOn = true;
    if (
      !was ||
      was.n !== this.n ||
      Math.abs(was.view / view - 1) > 0.05 ||
      (Math.hypot(e[12] - was.x, e[13] - was.y, e[14] - was.z) > 0.035 && now - was.t > 70)
    )
      this.list(view, cam, now);
    const to = 1 + (Math.min(KIDS, Math.max(this.n, 42000) / Math.max(1, this.inView)) - 1) * k;
    this.many = was ? (this.many || 1) + (to - (this.many || 1)) * 0.2 : to;
    u.uMany.value = this.many;
    for (let i = 1; i < KIDS; i++) {
      const on = this.many > i + 0.01;
      let q = this.kids[i - 1];
      if (!q && on) {
        q = this.kids[i - 1] = new THREE.Mesh(
          this.nearGeo,
          new THREE.ShaderMaterial({
            ...FUR_LOOK,
            uniforms: { ...u, uKid: { value: i } },
            vertexShader: this.hairMat.vertexShader,
            fragmentShader: this.hairMat.fragmentShader,
          }),
        );
        q.frustumCulled = false;
        q.renderOrder = 5;
        this.hair.parent.add(q);
      }
      if (q) {
        q.visible = on;
        q.geometry = this.nearGeo;
      }
    }
  }
  list(view, cam, t) {
    const seg = Math.max(5, this.seg),
      R = this.roots;
    if (!this.nearGeo || this.nearSeg !== seg) {
      const g = new THREE.InstancedBufferGeometry(),
        b = blade(seg),
        old = this.nearGeo;
      g.setAttribute('position', b.p);
      g.setIndex(b.i);
      for (const k of ROOT) {
        const a =
          old?.attributes[k] ||
          new THREE.InstancedBufferAttribute(new Float32Array(this.most * 4), 4);
        a.setUsage(THREE.DynamicDrawUsage);
        g.setAttribute(k, a);
      }
      this.nearGeo = g;
      this.nearSeg = seg;
    }
    const g = this.nearGeo,
      P = R.aRoot,
      N = R.aNor,
      c = cam.position,
      m = M_.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements,
      mx = 1 + 0.34 / (view * cam.aspect),
      my = 1 + 0.34 / view,
      A = ROOT.map((k) => [R[k], g.attributes[k].array]);
    let n = 0;
    for (let i = 0, end = this.n * 4; i < end; i += 4) {
      const x = P[i],
        y = P[i + 1],
        z = P[i + 2],
        w = m[3] * x + m[7] * y + m[11] * z + m[15];
      if (
        Math.abs(m[0] * x + m[4] * y + m[8] * z + m[12]) > w * mx ||
        Math.abs(m[1] * x + m[5] * y + m[9] * z + m[13]) > w * my
      )
        continue;
      const a = c.x - x,
        b = c.y - y,
        d = c.z - z;
      if (a * N[i] + b * N[i + 1] + d * N[i + 2] < -0.5 * Math.hypot(a, b, d)) continue;
      const o = n++ * 4;
      for (const [f, to] of A) {
        to[o] = f[i];
        to[o + 1] = f[i + 1];
        to[o + 2] = f[i + 2];
        to[o + 3] = f[i + 3];
      }
    }
    for (const k of ROOT) {
      const a = g.attributes[k];
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * 4);
      a.needsUpdate = true;
    }
    g.instanceCount = this.inView = n;
    this.hair.geometry = g;
    const e = cam.matrixWorld.elements;
    this.seen = { n: this.n, view, x: e[12], y: e[13], z: e[14], t };
  }
  step(r) {
    const need = MATERIALS[this.id || 'fur'].maps || (this.own.uFine.value > 0 ? ['fur'] : null);
    if (need && (this.bakedBy !== r || this.baked !== this.id)) {
      bake(r, need, this.own);
      this.bakedBy = r;
      this.baked = this.id;
    }
    const s = this.sim.uniforms,
      t = this.a.textures;
    s.pA.value = t[0];
    s.pB.value = t[1];
    s.pC.value = t[2];
    s.pD.value = t[3];
    s.uReset.value = this.reset;
    this.reset = 0;
    pass(r, this.sim, this.b);
    [this.a, this.b] = [this.b, this.a];
    ['tA', 'tB', 'tC', 'tD'].forEach((k, i) => (this.maps[k].value = this.a.textures[i]));
  }
  light(r) {
    pass(r, this.litMat, this.lit);
  }
  dispose() {
    this.lit.dispose();
    this.a.dispose();
    this.b.dispose();
    this.data.forEach((t) => t.dispose());
    // the first coat's materials are kept: with the last of them gone their programs would be made
    // anew for every body
    const M = [this.sim, this.litMat, this.skinMat, this.hairMat];
    if (Coat.kept) M.forEach((m) => m.dispose());
    else {
      Coat.kept = M;
      M.forEach((m) => (m.uniforms = {}));
    }
    this.kids.forEach((q) => {
      q.removeFromParent();
      q.material.dispose();
    });
    this.nearGeo?.dispose();
    this.geo.dispose();
    Object.values(this.blades).forEach((g) => g.dispose());
    Object.values(this.kit || {}).forEach(
      (k) =>
        k.parts.forEach((q) => {
          q.material.dispose();
          if (q.geometry !== this.geo) q.geometry.dispose();
        }) || k.glass?.dispose(),
    );
  }
}
