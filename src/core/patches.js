// Patches of another colour: balls in the resting body, asked for by every material through coat()
// in shaders/common.js, and by the eyelids in JS.
import * as THREE from 'three';
export const MANY = 14;
const KIND = { light: 0, dark: 1, blush: 2, deep: 3, beak: 4 },
  V4 = () => new THREE.Vector4(0, 9, 0, 1),
  ss = (a, b, x) => {
    x = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return x * x * (3 - 2 * x);
  };
// red, green, blue that is added, and how much is left of the coat's colour and of its deep shade
// (linear light)
const MIX = [
  [1.02, 0.93, 0.8, 0.08, 0],
  [0.016, 0.015, 0.019, 0.04, 0],
  [0.86, 0.2, 0.27, 0.08, 0],
  [0, 0, 0, 0, 1],
  [0.95, 0.24, 0.015, 0, 0],
];
export const patchUniforms = () => ({
  uPatA: { value: Array.from({ length: MANY }, V4) },
  uPatB: { value: Array.from({ length: MANY }, V4) },
  uPatN: { value: 0 },
});
export function setPatches(u, g) {
  const L = g.patches || [];
  if (L.length > MANY) throw new Error('patches: ' + L.length);
  u.uPatN.value = L.length;
  L.forEach(([k, x, y, z, a, b, c, s], i) => {
    u.uPatA.value[i].set(x, y, z, s);
    u.uPatB.value[i].set(1 / a, 1 / b, 1 / c, KIND[k]);
  });
}
const byKind = (type, from, to) =>
  MIX.map((m, i) => {
    const last = i === MIX.length - 1,
      v = m.slice(from, to).map((x) => x.toFixed(3));
    return `${last ? '' : `b.w<${i}.5?`}${type}(${v})`;
  }).join(':');
export const PATCH = /* glsl */ `
  uniform vec4 uPatA[${MANY}], uPatB[${MANY}];
  uniform int uPatN;
  bool patOn = false;
  vec3 patC = vec3(0.);
  vec2 patK = vec2(1., 0.);
  vec3 patched(vec3 c, vec3 r) {
    if (!patOn) {
      patOn = true;
      for (int i = 0; i < uPatN; i++) {
        vec4 a = uPatA[i], b = uPatB[i];
        float w = smoothstep(1.+a.w, 1.-a.w, length((r-a.xyz)*b.xyz));
        if (w <= 0.) continue;
        vec3 t = ${byKind('vec3', 0, 3)};
        vec2 k = ${byKind('vec2', 3, 5)};
        patC = mix(patC, t, w);
        patK = mix(patK, k, w);
      }
    }
    return patC+c*patK.x+pow(max(c, 0.), vec3(1.30))*.40*patK.y;
  }
`;
// the colour c of the coat of body g at its resting point p
export function paintAt(g, p, c, out) {
  let a = [0, 0, 0],
    k = [1, 0];
  for (const [n, x, y, z, rx, ry, rz, s] of g.patches || []) {
    const w = 1 - ss(1 - s, 1 + s, Math.hypot((p.x - x) / rx, (p.y - y) / ry, (p.z - z) / rz)),
      m = MIX[KIND[n]];
    a = a.map((v, i) => v + (m[i] - v) * w);
    k = k.map((v, i) => v + (m[3 + i] - v) * w);
  }
  const f = (v, i) => a[i] + v * k[0] + v ** 1.3 * 0.4 * k[1];
  return out.setRGB(f(c.r, 0), f(c.g, 1), f(c.b, 2));
}
