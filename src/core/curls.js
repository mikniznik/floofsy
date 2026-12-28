// Loops of yarn: each a short coil, drawn as a ribbon that always faces us.
import * as THREE from 'three';
import { STUDIO, TONE, NOISE, GROUND, coat } from './shaders/common.js';
import { EYES, SLOTS } from './shaders/eyes.js';
import { OCT } from './shaders/hair.js';
import { FETCH, LIGHT } from './shaders/light.js';
import { MATERIALS } from '../parts/materials.js';

export const curlMaterial = (uniforms) =>
  new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
  precision highp sampler2D;
  in vec4 aRoot, aNor, aTuft, aRnd, aSky;
  ${FETCH}
  uniform float uLen, uPuff;
  out vec3 vP, vN, vX, vB;
  out vec4 vQ, vSk;
  out vec2 vI;
  out vec3 vRest;
  ${OCT}
  ${STUDIO}
  ${EYES}
  ${GROUND}
  vec3 root, nrm, lean, lk, tf, e1, e2, ax;
  float L, R, turn, kn;
  vec3 at(float t) {
    float a = aRnd.x*6.283+t*turn, r = R*(1.-.45*t)*(1.+.22*sin(t*9.+aRnd.w*6.28));
    return root+nrm*(uLen*(.20+.34*t+.16*aRnd.z)*L)+(cos(a)*e1+sin(a)*e2)*r+ax*(t-.5)*R*1.9;
  }
  void main() {
    float t = position.y;
    kn = 0.;
    int v = int(aRoot.w+.5);
    ivec2 id = ivec2(v%128, v/128);
    vec4 A = texelFetch(tA, id, 0), B = texelFetch(tB, id, 0);
    nrm = octD(B.xy);
    vec3 bend = texelFetch(tC, id, 0).xyz, groom = texelFetch(tD, id, 0).xyz, n0 = aNor.xyz,
        k = cross(n0, nrm);
    float c0 = 1.+max(-.95, dot(n0, nrm));
    tf = aTuft.xyz+cross(k, aTuft.xyz)+cross(k, cross(k, aTuft.xyz))/c0;
    float grow = 1.;
    L = 1.;
    lk = vec3(0.);
    lean = vec3(0.);
    float mound = 1.-smoothstep(.0, .050, length(tf)); // the loops gather in small mounds
    root = aRoot.xyz+A.xyz+nrm*(uPuff*min(1., aNor.w*2.3)+uLen*(.42*mound-.1));
    root -= nrm*.012*eyeSocket(root, uLen);
    root.y = uLen*.38+ground(root.y-uLen*.38);
    float low = 1., edge = 0.;
    vec3 along = vec3(0.);
    vec2 g;
    for (int i = 0; i < ${SLOTS}; i++) if (uEyeB[i].w > .5) {
      vec3 q = (uEyeI[i]*vec4(root, 1.)).xyz;
      if (abs(q.z) < .16 && dot(transpose(mat3(uEyeI[i]))[2], nrm) > 0.) {
        float s = eyeSd(q.xy, i, g);
        if (s < -.0005) grow = 0.;
        low = min(low, mix(.72, 1., smoothstep(.0, .026, s)));
        float w = 1.-smoothstep(.009, .016, s);
        if (w > edge) {
          edge = w;
          along = transpose(mat3(uEyeI[i]))*vec3(-g.y, g.x, 0.);
          root += transpose(mat3(uEyeI[i]))*vec3(g, 0.)*(max(.0064, s-.0050)-s);
        }
      }
    }
    if (grow < .02) {
      gl_Position = vec4(2., 2., 2., 1.);
      return;
    }
    root -= nrm*uLen*.42*(1.-low);
    vec3 tn = normalize(cross(nrm, abs(nrm.y) < .9 ? vec3(0, 1, 0) : vec3(1, 0, 0))), bt =
        cross(nrm, tn);
    float a = aRnd.y*6.283;
    vec3 dir = cos(a)*tn+sin(a)*bt;
    // the row next to an eye lies along its edge
    ax = normalize(mix(dir+nrm*(aRnd.w-.35)*.9, along*(aRnd.y < .5 ? -1. : 1.)+nrm*
        (aRnd.w-.5)*.35, edge));
    e1 = normalize(cross(ax, nrm+dir*.01));
    e2 = cross(ax, e1);
    R = uLen*.25*(.72+.6*aRnd.z)*grow*mix(.8, 1., low)*(1.-.20*edge);
    L = low;
    turn = 6.283*(1.9+1.1*aRnd.w);
    lean = (bend*.35+groom*.5);
    lean -= nrm*dot(lean, nrm);
    float s = 1.;
    root += lean*uLen*.25;
    vec3 p = at(t), T = normalize(at(t+.04)-at(t-.04)+1e-6), V = normalize(cameraPosition-p),
        X = normalize(cross(T, V));
    float w = .0031*(.85+.3*aRnd.x)*grow*(1.-.93*pow(abs(2.*t-1.), 5.))*1.45;
    p += X*position.x*w;
    p.y = ground(p.y);
    s *= nearGround(p.y, nrm);
    vRest = aRoot.xyz;
    vP = p;
    vX = X;
    vN = normalize(nrm-tf*15.);
    vB = V;
    vQ = vec4(position.x, t, dot(p-root, nrm)/uLen, s);
    vSk = aSky;
    vI = vec2(A.w, aRnd.y);
    vLs = dot(texelFetch(tL, id, 0).xy, vec2(.5));
    gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
  }
`,
    alphaToCoverage: true,
    fragmentShader: /* glsl */ `
  precision highp float;
  in vec3 vP, vN, vX, vB;
  in vec4 vQ, vSk;
  in vec2 vI;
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
    float x = vQ.x, cx = clamp(x/.76, -.98, .98), z = sqrt(max(0., 1.-cx*cx));
    vec4 y = texture(tYarn, vec2(asin(cx)/6.28319+vI.y*3., vQ.y*5.5+vI.y*13.));
    vec2 g = y.xy*2.-1.;
    // a round thread, and single fibres that leave it
    vec4 y2 = texture(tYarn, vec2(x*.23+vI.y*5., vQ.y*2.3+x*.10+vI.y*3.));
    float ax = abs(x), fx = max(fwidth(x), 1e-4), core =
        clamp((.66+.12*y.b-ax)/fx+.5, 0., 1.), cover =
        max(core, smoothstep(.62, .80, y2.b+.32*(1.-ax)-.12)*(1.-smoothstep(.75, 1., ax)));
    if (cover < .02) discard;
    vec3 M = normalize(vN), X = normalize(vX), B = normalize(vB), T = cross(B, X), N =
        normalize(X*cx+B*z);
    N = normalize(N*.75+M*.55+(X*g.x+T*g.y)*.55);
    float ao = clamp(vSk.w, 0., 1.), deep = mix(.20, 1., smoothstep(.02, .85, vQ.z));
    vec3 n = N;
    float e = byEye(vP, n, 0.)*vQ.w;
    vec3 li = lampOn(N, .34, vI.x, ao)+ambient(normalize(vSk.xyz+M+N))*mix(.34, 1., ao)*.74;
    vec3 a = mix(pow(uC, vec3(1.40)), pow(uC, vec3(.86)), smoothstep(.1, .95, vQ.z))*
        (.86+.22*vI.y)*mix(.50, 1.14, y.b);
    vec3 c = a*warm(li*deep, uC)*mix(.55, 1., max(z, .0))*mix(e, 1., .3);
    float nv = abs(dot(M, B));
    c += sqrt(uC)*(uSky*.4+uRimCol*.6*clamp(dot(M, uRimDir)+.5, 0., 1.))*
        pow(1.-min(nv, 1.), 2.5)*.5*deep*ao;
    c += lampSheen(uC)*lampEdge(vP, normalize(M+N*.5), normalize(vB), 1.4)*vLs*1.3*
        mix(.4, 1., deep);
    o = vec4(vivid(c), cover);
  }
`,
  });
// evenly spread: taken from the shuffled list of hair roots, never closer than one loop
export function curlGeometry(roots, seg) {
  const { aRoot: A, aNor: N, aComb: C } = roots,
    n = A.length / 4,
    out = (i) => MATERIALS.curls.puff * Math.min(1, N[i + 3] * 2.3),
    F = new Float32Array(A.length); // the roots on the skin as it is let out
  for (let i = 0; i < A.length; i += 4)
    for (let k = 0; k < 3; k++) F[i + k] = A[i + k] + N[i + k] * out(i);
  const r = 0.0092,
    cell = r,
    grid = new Map(),
    pick = [];
  for (let i = 0; i < n && pick.length < 36000; i++) {
    const o = i * 4,
      x = F[o],
      y = F[o + 1],
      z = F[o + 2];
    if (C[o + 3] > 0.5 || A[o + 1] < 0.006) continue;
    const X = Math.floor(x / cell) + 200,
      Y = Math.floor(y / cell) + 200,
      Z = Math.floor(z / cell) + 200;
    let ok = true;
    for (let a = -1; ok && a < 2; a++)
      for (let b = -1; ok && b < 2; b++)
        for (let c = -1; ok && c < 2; c++)
          for (const j of grid.get(((X + a) * 1e3 + Y + b) * 1e3 + Z + c) || [])
            if ((F[j] - x) ** 2 + (F[j + 1] - y) ** 2 + (F[j + 2] - z) ** 2 < r * r) {
              ok = false;
              break;
            }
    if (!ok) continue;
    const k = (X * 1e3 + Y) * 1e3 + Z;
    (grid.get(k) || grid.set(k, []).get(k)).push(o);
    pick.push(i);
  }
  const g = new THREE.InstancedBufferGeometry(),
    p = [],
    ix = [];
  for (let k = 0; k <= seg; k++) {
    p.push(-1, k / seg, 0, 1, k / seg, 0);
    if (k < seg) ix.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 2, k * 2 + 1, k * 2 + 3);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(ix);
  for (const k of ['aRoot', 'aNor', 'aTuft', 'aRnd', 'aSky']) {
    const a = new Float32Array(pick.length * 4);
    pick.forEach((i, j) => {
      for (let q = 0; q < 4; q++) a[j * 4 + q] = roots[k][i * 4 + q];
    });
    g.setAttribute(k, new THREE.InstancedBufferAttribute(a, 4));
  }
  g.instanceCount = pick.length;
  return g;
}
