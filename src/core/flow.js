import * as THREE from 'three';
import { around } from './weave.js';

// Shapes of glass flow together: the skin is let out, then every hollow is filled as a drop fills a
// corner. aLiq: normal of the filled skin, aOut: the way to it, aDeep: how thick the glass is.
// Slow, so it is kept with the body (ground) and made once
export async function flow(geo, ground, puff, rest) {
  const put3 = (L) => {
    for (const [k, a, n] of [
      ['aLiq', L.normal, 3],
      ['aOut', L.out, 3],
      ['aDeep', L.deep, 1],
    ])
      geo.setAttribute(k, new THREE.BufferAttribute(a, n));
  };
  if (ground.glass) return put3(ground.glass);
  const thick = ground.thick,
    P = geo.attributes.position.array,
    N = geo.attributes.normal.array,
    K = geo.attributes._coat.array,
    I = geo.index.array,
    n = P.length / 3,
    { near } = (geo.near ||= around(geo));
  let h = Float32Array.from(
    { length: n },
    (_, i) => puff * (K[i * 2 + 1] > 0.5 ? 0.35 : K[i * 2] * Math.min(1, thick[i] * 2.3)),
  );
  const Q = new Float32Array(n * 3),
    put = () => {
      for (let i = 0; i < n * 3; i++) Q[i] = P[i] + N[i] * h[(i / 3) | 0];
    };
  let hold;
  for (let k = 0; k < 110; k++) {
    if ((hold = rest())) await hold;
    put();
    const H = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let x = 0,
        y = 0,
        z = 0,
        s = 0,
        c = 0;
      for (const j of near[i]) {
        x += Q[j * 3];
        y += Q[j * 3 + 1];
        z += Q[j * 3 + 2];
        s += h[j];
        c++;
      }
      const o = i * 3,
        d = (x / c - Q[o]) * N[o] + (y / c - Q[o + 1]) * N[o + 1] + (z / c - Q[o + 2]) * N[o + 2];
      H[i] =
        h[i] +
        (K[i * 2 + 1] > 0.5 ? (k < 30 ? d * 0.9 : 0) : Math.max(0, d)) +
        (s / c - h[i]) * 0.12;
      // never through the table
      if (N[o + 1] < -0.05) H[i] = Math.min(H[i], Math.max(0, P[o + 1] - 0.003) / -N[o + 1]);
    }
    h = H;
  }
  put();
  // where a hollow was filled the two walls may cross: there the net itself is relaxed
  let S = Q;
  for (let k = 0; k < 30; k++) {
    if ((hold = rest())) await hold;
    const B = Float32Array.from(S);
    for (let i = 0; i < n; i++) {
      const w = K[i * 2 + 1] > 0.5 ? 0.8 : Math.min(0.9, Math.max(0, h[i] - puff - 0.002) * 60);
      if (!w) continue;
      let x = 0,
        y = 0,
        z = 0,
        c = 0;
      for (const j of near[i]) {
        x += S[j * 3];
        y += S[j * 3 + 1];
        z += S[j * 3 + 2];
        c++;
      }
      if (c < 5) continue;
      const o = i * 3;
      B[o] += (x / c - S[o]) * w;
      B[o + 1] += (y / c - S[o + 1]) * w;
      B[o + 2] += (z / c - S[o + 2]) * w;
    }
    S = B;
  }
  Q.set(S);
  let M = new Float32Array(n * 3);
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3],
      u = [0, 1, 2].map((k) => Q[b + k] - Q[a + k]),
      w = [0, 1, 2].map((k) => Q[c + k] - Q[a + k]),
      q = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    for (const o of [a, b, c]) for (let k = 0; k < 3; k++) M[o + k] += q[k];
  }
  for (let k = 0; k < 9; k++) {
    const B = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      let x = M[i * 3],
        y = M[i * 3 + 1],
        z = M[i * 3 + 2];
      if (k)
        for (const j of near[i]) {
          x += M[j * 3];
          y += M[j * 3 + 1];
          z += M[j * 3 + 2];
        }
      const l = Math.hypot(x, y, z) || 1;
      B[i * 3] = x / l;
      B[i * 3 + 1] = y / l;
      B[i * 3 + 2] = z / l;
    }
    M = B;
  }
  put3(
    (ground.glass = {
      normal: M,
      out: Q.map((q, i) => q - P[i]),
      deep: Float32Array.from(thick, (t) => 0.035 + 0.16 * t),
    }),
  );
}

// one more net for the picture: every edge gets a middle point, pushed out to the curve, so that
// the outline is round and not a polygon
export function finer(geo, g) {
  return (g.glass.fine ||= (() => {
    const at = geo.attributes,
      I = geo.index.array,
      n = at.position.count,
      N = at.aLiq.array,
      D = at.aOut.array,
      P = at.position.array,
      mid = new Map(),
      A = [],
      B = [],
      J = new Uint32Array(I.length * 4);
    for (let i = 0; i < n; i++) {
      A.push(i);
      B.push(i);
    }
    const m = (a, b) => {
      const k = a < b ? a * n + b : b * n + a;
      let i = mid.get(k);
      if (i === undefined) {
        mid.set(k, (i = A.length));
        A.push(a);
        B.push(b);
      }
      return i;
    };
    for (let t = 0, o = 0; t < I.length; t += 3) {
      const a = I[t],
        b = I[t + 1],
        c = I[t + 2],
        x = m(a, b),
        y = m(b, c),
        z = m(c, a);
      for (const q of [a, x, z, x, b, y, z, y, c, x, y, z]) J[o++] = q;
    }
    const G = new THREE.BufferGeometry(),
      c = A.length;
    for (const k of ['position', 'normal', '_coat', 'aLiq', 'aOut', 'aDeep']) {
      const s = at[k].itemSize,
        S = at[k].array,
        O = new Float32Array(c * s);
      for (let i = 0; i < c; i++)
        for (let j = 0; j < s; j++) O[i * s + j] = (S[A[i] * s + j] + S[B[i] * s + j]) / 2;
      if (k === 'normal' || k === 'aLiq')
        for (let i = 0; i < c * 3; i += 3) {
          const l = Math.hypot(O[i], O[i + 1], O[i + 2]) || 1;
          O[i] /= l;
          O[i + 1] /= l;
          O[i + 2] /= l;
        }
      if (k === 'aOut')
        for (let i = n; i < c; i++) {
          const a = A[i] * 3,
            b = B[i] * 3;
          let u = 0,
            w = 0;
          for (let j = 0; j < 3; j++) {
            const h = (P[b + j] + D[b + j] - P[a + j] - D[a + j]) / 2;
            u += h * N[a + j];
            w -= h * N[b + j];
          }
          for (let j = 0; j < 3; j++) O[i * 3 + j] -= (u * N[a + j] + w * N[b + j]) * 0.25;
        }
      G.setAttribute(k, new THREE.BufferAttribute(O, s));
    }
    const Q = new Float32Array(c * 2);
    for (let i = 0; i < c; i++) {
      Q[i * 2] = A[i];
      Q[i * 2 + 1] = B[i];
    }
    G.setAttribute('aPair', new THREE.BufferAttribute(Q, 2));
    G.setIndex(new THREE.BufferAttribute(J, 1));
    return G;
  })());
}
