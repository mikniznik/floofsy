// Yarn with a real thickness, held by a triangle of the skin: the stitches of a knit and the ribs
// of a cuff.
import * as THREE from 'three';
import { STUDIO, TONE, NOISE, GROUND, coat } from './shaders/common.js';
import { EYES, SLOTS } from './shaders/eyes.js';
import { OCT } from './shaders/hair.js';
import { FETCH, LIGHT } from './shaders/light.js';
import { MATERIALS } from '../parts/materials.js';
import { pin } from './weave.js';
import { rounds } from './cloth.js';

export const threadMaterial = (uniforms) =>
  new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms,
    vertexShader: /* glsl */ `
  precision highp sampler2D;
  in vec4 aTri, aBar, aUp, aAt, aSky;
  uniform sampler2D tP;
  ${FETCH}
  uniform float uLen, uPuff, uDent;
  out vec3 vP, vN, vM, vT;
  out vec4 vQ, vSk;
  out vec2 vI;
  out float vW;
  out vec3 vRest;
  ${OCT}
  ${EYES}
  ${GROUND}
  ivec2 id(float f) {
    int v = int(f+.5);
    return ivec2(v%128, v/128);
  }
  // one leg of a V: out of the stitch below, round the middle, under the one above
  vec3 line(float t, float s) {
    float a = t*1.5-.25;
    return vec3(s*(.085+.31*smoothstep(-.25, .92, a)-.13*smoothstep(.85, 1.3, a)), a, .85*
        sin(clamp((a+.22)/1.42, 0., 1.)*3.1416)-.42+.18*(1.-t));
  }
  void main() {
    ivec2 a = id(aTri.x), b = id(aTri.y), c = id(aTri.z);
    vec4 A = texelFetch(tA, a, 0);
    vec3 pa = texelFetch(tP, a, 0).xyz+A.xyz, u = texelFetch(tP, b, 0).xyz+
        texelFetch(tA, b, 0).xyz-pa, v = texelFetch(tP, c, 0).xyz+texelFetch(tA, c, 0).xyz-pa;
    // a bend pulls the skin apart at the yarn, not at the lining: measured there
    vec3 na = octD(texelFetch(tB, a, 0).xy), nb = octD(texelFetch(tB, b, 0).xy)-na, nc =
        octD(texelFetch(tB, c, 0).xy)-na, n = normalize(na+nb*aBar.x+nc*aBar.y), fu = u+nb*
        uPuff*aBar.w, fv = v+nc*uPuff*aBar.w, up = fu*aUp.x+fv*aUp.y, sd = fu*aUp.z+fv*aUp.w,
        p = pa+u*aBar.x+v*aBar.y;
    float pull = clamp(length(up)/max(aAt.w, 1e-4), .6, 1.9);
    up *= 1.+.10*max(0., pull-1.);
    up *= min(1., 2.*aAt.w/max(length(up), 1e-5));
    // on a sliver of a triangle a bend would draw a stitch out into a stick
    sd *= min(1., max(5.*aBar.z, 2.*aAt.w)/max(length(sd), 1e-5));
    // the far side is never seen
    if (dot(n, normalize(cameraPosition-p)) < -.45) {
      gl_Position = vec4(2., 2., 2., 1.);
      return;
    }
    float r = aBar.z*mix(1., sqrt(max(pull, 1.)), .8);
    p += n*uPuff*aBar.w;
    p -= n*uDent*eyeSocket(p, .030);
    p.y = r*.8+ground(p.y-r*.8);
    float t = position.y, s = position.z;
    vec3 q = line(t, s), q1 = line(t+.03, s), q0 = line(t-.03, s), C = p+
        (sd*q.x+up*q.y+n*r*q.z), T =
        normalize(sd*(q1.x-q0.x)+up*(q1.y-q0.y)+n*r*(q1.z-q0.z)), X = normalize(cross(T, n)),
        Y = cross(X, T);
    float w = r*(.60-.16*pow(abs(2.*t-1.), 3.));
    vec3 N = X*cos(position.x)+Y*sin(position.x);
    vT = T;
    C += N*w;
    // tips go under the cord round an eye
    for (int i = 0; i < ${SLOTS}; i++) if (uEyeB[i].w > .5) {
      vec3 e = (uEyeI[i]*vec4(C, 1.)).xyz;
      if (dot(e, e) > .04) continue;
      vec2 g;
      float U = uEyeK.x, d = eyeSd(e.xy, i, g), near = uEyeB[i].w*
          step(abs(e.z), .16)*step(-.2, dot(transpose(mat3(uEyeI[i]))[2], n));
      C -= n*near*(.015*(1.-smoothstep(.3*U, 2.4*U, d))+.03*smoothstep(-.5*U, -3.*U, d));
    }
    C.y = ground(C.y);
    vRest = aAt.xyz;
    vP = C;
    vN = N;
    vM = n;
    vQ = vec4(position.x, t, dot(C-p, n)/r, s);
    vSk = aSky;
    vI = vec2(mix(A.w, .5*(texelFetch(tA, b, 0).w+texelFetch(tA, c, 0).w),
        clamp(aBar.x+aBar.y, 0., 1.)), aTri.w);
    vLs = dot(texelFetch(tL, a, 0).xy, vec2(.5));
    vW = nearGround(C.y, n);
    gl_Position = projectionMatrix*viewMatrix*vec4(C, 1.);
  }
`,
    fragmentShader: /* glsl */ `
  precision highp float;
  in vec3 vP, vN, vM, vT;
  in vec4 vQ, vSk;
  in vec2 vI;
  in float vW;
  out vec4 o;
  uniform vec3 uC;
  uniform sampler2D tYarn;
  #ifndef LID
  in vec3 vRest;
  #endif
  ${coat('vP', 'vRest')}
  ${STUDIO}
  ${TONE}
  ${NOISE}
  ${EYES}
  ${LIGHT}
  void main() {
    vec3 V = normalize(cameraPosition-vP), N0 = normalize(vN), M = normalize(vM), T =
        normalize(vT), X = normalize(cross(N0, T));
    vec2 uv = vec2(vQ.x/3.14159*vQ.w, vQ.y*1.05+vI.y*7.3);
    vec4 y = texture(tYarn, uv);
    vec2 g = y.xy*2.-1.;
    g.x *= vQ.w;
    vec4 yf = texture(tYarn, vec2(vQ.x*.42*vQ.w+vI.y*3.1, vQ.y*2.6+vI.y*5.));
    vec2 gf = yf.xy*2.-1.;
    vec3 N = normalize(N0-X*(g.x*1.35+gf.x*.45*vQ.w)+T*(g.y*1.35+gf.y*.45));
    float ao = clamp(vSk.w, 0., 1.), deep = mix(.13, 1., smoothstep(-.40, .95, vQ.z))*
        mix(.48, 1., smoothstep(.04, .36, vQ.y));
    vec3 n = M;
    float e = byEye(vP, n, 0.);
    vec3 li = lampOn(normalize(N+M*.35), .30, vI.x, ao)+ambient(normalize(vSk.xyz+M+N))*
        mix(.34, 1., ao)*.72, al = mix(pow(uC, vec3(1.45))*.42, pow(uC, vec3(.80)),
        smoothstep(.02, .80, y.b))*(.90+.22*(vI.y-.5))*mix(.80, 1.12, yf.b);
    al += .016*smoothstep(.10, .0, max(uC.r, max(uC.g, uC.b)*.7))*y.b;
    vec3 c = al*warm(li*deep, uC)*mix(e*vW, 1., .15);
    float nv = clamp(dot(N0, V), 0., 1.);
    c += sqrt(uC)*(uSky*.4+uRimCol*.6)*pow(1.-nv, 2.2)*.50*deep*ao*(.35+.9*y.b);
    c += lampSheen(uC)*lampEdge(vP, normalize(M+N*.6), V, 1.4)*vLs*1.25*mix(.4, 1., deep);
    o = vec4(vivid(c), 1.);
  }
`,
  });
// list: stitches { q: a pin (weave.js), p: its place, up, side: how it lies and how large it is,
// r: thickness, puff: how far the skin is let out there, sky: light }
export function thread(list, legs, seg, sides) {
  const g = new THREE.InstancedBufferGeometry(),
    p = [],
    ix = [];
  for (const s of legs) {
    const o = p.length / 3;
    for (let k = 0; k <= seg; k++)
      for (let j = 0; j <= sides; j++) {
        p.push((j / sides) * 6.28319, k / seg, s);
        if (k < seg && j < sides) {
          const w = sides + 1,
            a = o + k * w + j,
            b = a + 1;
          ix.push(a, a + w, b, b, a + w, b + w);
        }
      }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(ix);
  const A = Object.fromEntries(
    ['aTri', 'aBar', 'aUp', 'aAt', 'aSky'].map((k) => [k, new Float32Array(list.length * 4)]),
  );
  list.forEach((s, i) => {
    const o = i * 4,
      full = s.puff * MATERIALS.knit.puff,
      up = s.q.dir(s.up, full),
      sd = s.q.dir(s.side, full);
    A.aTri.set([...s.q.t, (i * 0.618034) % 1], o);
    A.aBar.set([s.q.b, s.q.c, s.r, s.puff], o);
    A.aUp.set([...up, ...sd], o);
    A.aAt.set([...s.p, Math.hypot(...s.up)], o);
    A.aSky.set(s.sky, o);
  });
  for (const k in A) g.setAttribute(k, new THREE.InstancedBufferAttribute(A[k], 4));
  g.instanceCount = list.length;
  return g;
}

const STITCH = { w: 0.036, h: 0.0285 };
export async function knitGeometry(m, geo, rest) {
  const Q = geo.attributes._light.array,
    U = geo.attributes.aPuff.array,
    list = [];
  let p;
  for (const [k, s] of (await rounds(m, geo, MATERIALS.knit.puff, STITCH, rest)).entries()) {
    if (!(k & 31) && (p = rest())) await p;
    const q = pin(geo, s.p, s.i);
    list.push({
      q,
      p: s.p,
      up: s.up,
      side: s.side,
      r: STITCH.w * 0.5 * s.g ** 0.8 * s.thick,
      puff: q.mix(U, 1)[0],
      sky: q.mix(Q, 4),
    });
  }
  return { fine: thread(list, [-1, 1], 8, 10), light: thread(list, [-1, 1], 6, 5) };
}

// the ribbed cuff of the mitten: one column on every rib. Null on a body without a cuff
export function cuffGeometry(geo) {
  const Q = geo.attributes._light.array,
    K = geo.attributes._coat.array,
    P = geo.attributes.position.array,
    list = [];
  const n = P.length / 3;
  let c0 = 0;
  while (c0 < n && K[c0 * 2 + 1] < 0.5) c0++;
  if (c0 < n) {
    const A = 26 * 9,
      rows = (n - c0) / A;
    for (let j = 0; j < 26; j++) {
      let s = 0,
        need = 0.012;
      for (let i = 1; i < rows; i++) {
        const a = c0 + (i - 1) * A + j * 9,
          b = a + A,
          pa = [0, 1, 2].map((q) => P[a * 3 + q]),
          pb = [0, 1, 2].map((q) => P[b * 3 + q]),
          l = Math.hypot(...pb.map((v, q) => v - pa[q]));
        while (need < s + l) {
          const t = (need - s) / l,
            pt = pa.map((v, q) => v + (pb[q] - v) * t),
            q = pin(geo, pt, t < 0.5 ? a : b),
            up = pb.map((v, k) => ((v - pa[k]) / l) * 0.034),
            an = Math.atan2(pt[2] * 1.2, pt[0]),
            sd = [-Math.sin(an), 0, Math.cos(an) / 1.2].map((v) => v * -0.056);
          list.push({ q, p: pt, up, side: sd, r: 0.021, puff: 0, sky: q.mix(Q, 4) });
          need += 0.034;
        }
        s += l;
      }
    }
  }
  return list.length ? thread(list, [-1, 1], 9, 7) : null;
}
