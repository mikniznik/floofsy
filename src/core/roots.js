import * as THREE from 'three';

// What is known of a root, four numbers each: place and nearest point of the skin · normal, length
// · way it is combed, knit · to the middle of its lock · of its tuft · chance · light from around
export const ROOT = ['aRoot', 'aNor', 'aComb', 'aLock', 'aTuft', 'aRnd', 'aSky'];

// Where every hair stands: evenly over the skin, each one a member of a small lock and of a larger
// tuft. The list is shuffled, so any first part of it is still an even coat.
export async function plant(geo, comb, thick, most, rest) {
  const P = geo.attributes.position.array,
    N = geo.attributes.normal.array,
    K = geo.attributes._coat.array,
    Q = geo.attributes._light.array,
    I = geo.index.array,
    T = I.length / 3,
    cum = new Float64Array(T);
  let s = 11,
    area = 0;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let t = 0; t < T; t++) {
    const [a, b, c] = [I[t * 3] * 3, I[t * 3 + 1] * 3, I[t * 3 + 2] * 3],
      u = [0, 1, 2].map((k) => P[b + k] - P[a + k]),
      v = [0, 1, 2].map((k) => P[c + k] - P[a + k]),
      ar =
        Math.hypot(
          u[1] * v[2] - u[2] * v[1],
          u[2] * v[0] - u[0] * v[2],
          u[0] * v[1] - u[1] * v[0],
        ) / 2,
      bare = K[I[t * 3] * 2] + K[I[t * 3 + 1] * 2] + K[I[t * 3 + 2] * 2] < 0.2,
      knit = K[I[t * 3] * 2 + 1] > 0.5;
    area += bare ? 0 : ar * (knit ? 1.8 : 1);
    cum[t] = area;
  }
  const pick = () => {
    const x = rnd() * area;
    let lo = 0,
      hi = T - 1;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      cum[m] < x ? (lo = m + 1) : (hi = m);
    }
    let u = rnd(),
      v = rnd();
    if (u + v > 1) {
      u = 1 - u;
      v = 1 - v;
    }
    const w = 1 - u - v,
      i = [I[lo * 3], I[lo * 3 + 1], I[lo * 3 + 2]],
      m = w > u && w > v ? i[0] : u > v ? i[1] : i[2],
      mix = (A, n, k) => A[i[0] * n + k] * w + A[i[1] * n + k] * u + A[i[2] * n + k] * v;
    return { m, mix };
  };
  const centres = (size) => {
    const n = Math.round(area / (size * size)),
      c = new Float32Array(n * 6),
      grid = new Map(),
      g = size * 1.7,
      cell = (x, y, z) =>
        (Math.floor(x / g) + 50) * 1e4 + (Math.floor(y / g) + 50) * 100 + Math.floor(z / g) + 50;
    for (let i = 0; i < n; i++) {
      const { mix } = pick();
      for (let k = 0; k < 3; k++) {
        c[i * 6 + k] = mix(P, 3, k);
        c[i * 6 + 3 + k] = mix(N, 3, k);
      }
      const q = cell(c[i * 6], c[i * 6 + 1], c[i * 6 + 2]);
      (grid.get(q) || grid.set(q, []).get(q)).push(i);
    }
    return (x, y, z, a, b, d, out, o) => {
      let best = 9,
        bi = -1;
      for (let i = -1; i < 2; i++)
        for (let j = -1; j < 2; j++)
          for (let k = -1; k < 2; k++)
            for (const e of grid.get(cell(x + i * g, y + j * g, z + k * g)) || []) {
              const f = e * 6;
              if (c[f + 3] * a + c[f + 4] * b + c[f + 5] * d < 0.3) continue;
              const r = (c[f] - x) ** 2 + (c[f + 1] - y) ** 2 + (c[f + 2] - z) ** 2;
              if (r < best) {
                best = r;
                bi = f;
              }
            }
      if (bi < 0) {
        out[o] = out[o + 1] = out[o + 2] = 0;
        out[o + 3] = 0.5;
        return;
      }
      let v = [c[bi] - x, c[bi + 1] - y, c[bi + 2] - z];
      const h = v[0] * a + v[1] * b + v[2] * d;
      out[o] = v[0] - a * h;
      out[o + 1] = v[1] - b * h;
      out[o + 2] = v[2] - d * h;
      out[o + 3] = Math.abs(Math.sin(bi * 12.9898) * 43758.5) % 1;
    };
  };
  let w = rest();
  if (w) await w;
  const lock = centres(0.03);
  w = rest();
  if (w) await w;
  const tuft = centres(0.088);
  w = rest();
  if (w) await w;
  const A = Object.fromEntries(ROOT.map((k) => [k, new Float32Array(most * 4)]));
  for (let h = 0; h < most; h++) {
    if (!(h & 255)) {
      const w = rest();
      if (w) await w;
    }
    const o = h * 4,
      { m, mix } = pick(),
      x = mix(P, 3, 0),
      y = mix(P, 3, 1),
      z = mix(P, 3, 2);
    let a = mix(N, 3, 0),
      b = mix(N, 3, 1),
      d = mix(N, 3, 2);
    const l = Math.hypot(a, b, d) || 1;
    a /= l;
    b /= l;
    d /= l;
    const knit = mix(K, 2, 1);
    A.aRoot.set([x, y, z, m], o);
    A.aNor.set([a, b, d, mix(K, 2, 0) * (knit > 0.5 ? 1 : thick[m])], o);
    A.aComb.set([mix(comb, 3, 0), mix(comb, 3, 1), mix(comb, 3, 2), knit], o);
    lock(x, y, z, a, b, d, A.aLock, o);
    tuft(x, y, z, a, b, d, A.aTuft, o);
    A.aRnd.set([rnd(), rnd(), rnd(), rnd()], o);
    for (let k = 0; k < 4; k++) A.aSky[o + k] = mix(Q, 4, k);
  }
  return { list: A, side: Math.sqrt(area) };
}
// one hair: a ribbon in seg steps, pointed at the end
export function blade(seg) {
  const p = [],
    i = [];
  for (let k = 0; k <= seg; k++) {
    const h = (k / seg) ** 0.9;
    if (k === seg) p.push(0, 1, 0);
    else p.push(-1, h, 0, 1, h, 0);
    if (k < seg - 1) i.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 2, k * 2 + 1, k * 2 + 3);
    else if (k < seg) i.push(k * 2, k * 2 + 1, k * 2 + 2);
  }
  return { p: new THREE.Float32BufferAttribute(p, 3), i };
}
