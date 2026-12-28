// The flat weld that runs round a foil balloon.
import * as THREE from 'three';
import { STUDIO, TONE, NOISE, coat } from './shaders/common.js';
import { EYES } from './shaders/eyes.js';
import { OCT } from './shaders/hair.js';
import { FETCH, LIGHT, ROOM } from './shaders/light.js';
import { pin, seam } from './weave.js';
import { thread } from './thread.js';

export const finMaterial = (uniforms) =>
  new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
  precision highp sampler2D;
  in vec4 aTri, aBar, aUp, aAt, aSky, bTri, bBar, bUp, bSky;
  uniform sampler2D tP;
  ${FETCH}
  uniform float uPuff;
  out vec3 vP, vN, vR;
  out vec3 vQ, vRest;
  ${OCT}
  ${NOISE}
  ivec2 id(float f) {
    int v = int(f+.5);
    return ivec2(v%128, v/128);
  }
  void main() {
    bool e = position.x > .0;
    vec4 T = e ? bTri : aTri, W = e ? bBar : aBar, U = e ? bUp : aUp;
    ivec2 a = id(T.x), b = id(T.y), c = id(T.z);
    vec4 A = texelFetch(tA, a, 0);
    vec3 pa = texelFetch(tP, a, 0).xyz+A.xyz, u = texelFetch(tP, b, 0).xyz+
        texelFetch(tA, b, 0).xyz-pa, v = texelFetch(tP, c, 0).xyz+
        texelFetch(tA, c, 0).xyz-pa, n =
        normalize(octD(texelFetch(tB, a, 0).xy)*(1.-W.x-W.y)+octD(texelFetch(tB, b, 0).xy)*
        W.x+octD(texelFetch(tB, c, 0).xy)*W.y), sd = normalize(u*U.z+v*U.w), p = pa+u*W.x+v*
        W.y;
    float y = position.y, q = aAt.w+(e ? 1. : 0.), wv = sin(q*1.9)*.0014+sin(q*.83)*.0016;
    p += n*(uPuff*W.w-.004+y*.0165)+sd*wv*y;
    p.y = max(p.y, .003);
    vRest = texelFetch(tP, a, 0).xyz;
    vP = p;
    vN = sd;
    vR = vec3(q, y, 0.);
    vQ = vec3(A.w, aSky.w, y);
    vLs = texelFetch(tL, a, 0).y;
    gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
  }
`,
    fragmentShader: /* glsl */ `
  precision highp float;
  in vec3 vP, vN, vR, vQ;
  out vec4 o;
  uniform vec3 uC;
  in vec3 vRest;
  ${coat('vP', 'vRest')}
  ${STUDIO}
  ${TONE}
  ${NOISE}
  ${EYES}
  ${LIGHT}
  ${ROOM}
  void main() {
    vec3 V = normalize(cameraPosition-vP), N = normalize(vN);
    if (dot(N, V) < 0.) N = -N;
    vec3 T = normalize(dFdx(vP)*dFdy(vR.x)-dFdy(vP)*dFdx(vR.x)+1e-9), S =
        normalize(cross(N, T));
    N = normalize(N+S*(sin(vR.x*.9)*.16+sin(vR.x*.37+1.)*.16));
    vec3 R = reflect(-V, N);
    float ao = clamp(vQ.y, 0., 1.), edge = smoothstep(.0, .25, vR.y);
    vec3 li = lampOn(N, .3, vQ.x, ao)+ambient(N)*mix(.34, 1., ao)*.7;
    o = vec4(vivid((room(R)*pow(uC, vec3(.92))*.80+uC*li*.30)*mix(.45, 1., edge)*
        mix(.6, 1., vQ.x))+lampThru(vP, V)*vLs*edge, 1.);
  }
`,
  });
export function finGeometry(geo) {
  const Q = geo.attributes._light.array,
    N = geo.attributes.normal.array,
    step = 0.011,
    list = seam(geo, step).map((s) => {
      const q = pin(geo, s.p, s.i),
        n = q.mix(N, 3),
        d = s.d;
      return {
        q,
        p: s.p,
        up: d.map((x) => x * step),
        side: [n[1] * d[2] - n[2] * d[1], n[2] * d[0] - n[0] * d[2], n[0] * d[1] - n[1] * d[0]].map(
          (x) => x * step,
        ),
        r: 0,
        puff: q.mix(geo.attributes.aPuff.array, 1)[0],
        sky: q.mix(Q, 4),
      };
    });
  const g = thread(list, [0], 1, 3),
    next = list.map((q, i) => {
      const p = list[i + 1];
      return p && Math.hypot(...p.p.map((v, k) => v - q.p[k])) < step * 1.7 ? i + 1 : i;
    });
  for (const k of ['Tri', 'Bar', 'Up', 'Sky']) {
    const a = g.attributes['a' + k].array,
      b = new Float32Array(a.length);
    next.forEach((j, i) => b.set(a.subarray(j * 4, j * 4 + 4), i * 4));
    g.setAttribute('b' + k, new THREE.InstancedBufferAttribute(b, 4));
  }
  list.forEach((_, i) => (g.attributes.aAt.array[i * 4 + 3] = i));
  g.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0], 3),
  );
  g.setIndex([0, 1, 2, 2, 1, 3]);
  return g;
}
