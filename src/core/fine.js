// Finer skins, made from the one that is simulated.
import * as THREE from 'three';
import { around } from './weave.js';

// The skin once more with four triangles for each one: round outlines close up. New points sit on
// the curve that the normals of both ends describe, and they follow the two old points they came
// from (aAB), so nothing new has to be simulated.
export function fineGeometry(geo) {
  const I = geo.index.array,
    n = geo.attributes.position.count,
    P = geo.attributes.position.array,
    N = geo.attributes.normal.array,
    mid = new Map(),
    A = Array.from({ length: n }, (_, i) => i),
    B = A.slice(),
    ix = new Uint32Array(I.length * 4);
  const half = (a, b) => {
    const k = a < b ? a * 1e5 + b : b * 1e5 + a;
    let m = mid.get(k);
    if (m === undefined) {
      mid.set(k, (m = A.length));
      A.push(a);
      B.push(b);
    }
    return m;
  };
  for (let t = 0, o = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t], I[t + 1], I[t + 2]],
      x = half(a, b),
      y = half(b, c),
      z = half(c, a);
    for (const i of [a, x, z, x, b, y, z, y, c, x, y, z]) ix[o++] = i;
  }
  const g = new THREE.BufferGeometry(),
    m = A.length,
    ab = new Float32Array(m * 2);
  for (let i = 0; i < m; i++) {
    ab[i * 2] = A[i];
    ab[i * 2 + 1] = B[i];
  }
  g.setIndex(new THREE.BufferAttribute(ix, 1));
  g.setAttribute('aAB', new THREE.BufferAttribute(ab, 2));
  for (const [k, a] of Object.entries(geo.attributes)) {
    const s = a.itemSize,
      v = new Float32Array(m * s);
    for (let i = 0; i < m; i++)
      for (let q = 0; q < s; q++)
        v[i * s + q] = (a.array[A[i] * s + q] + a.array[B[i] * s + q]) / 2;
    g.setAttribute(k, new THREE.BufferAttribute(v, s));
  }
  const p = g.attributes.position.array;
  for (let i = n; i < m; i++) {
    const a = A[i] * 3,
      b = B[i] * 3;
    let da = 0,
      db = 0;
    for (let q = 0; q < 3; q++) {
      const e = P[b + q] - P[a + q];
      da += e * N[a + q];
      db += e * N[b + q];
    }
    for (let q = 0; q < 3; q++) p[i * 3 + q] += (N[b + q] * db - N[a + q] * da) / 8;
  }
  for (const k of ['normal', 'aSoft']) {
    const v = g.attributes[k]?.array;
    if (v)
      for (let i = n * 3; i < m * 3; i += 3) {
        const l = Math.hypot(v[i], v[i + 1], v[i + 2]) || 1;
        v[i] /= l;
        v[i + 1] /= l;
        v[i + 2] /= l;
      }
  }
  return g;
}

// aPuff: how far the filling is let out at each point. aSoft: calm normals, for a mirror shows
// edges that fur hides
export function soften(geo, thick) {
  if (geo.attributes.aSoft) return;
  const K = geo.attributes._coat.array;
  geo.setAttribute(
    'aPuff',
    new THREE.BufferAttribute(
      Float32Array.from(thick, (t, i) =>
        K[i * 2 + 1] > 0.5 ? 0 : K[i * 2] * Math.min(1, t * 2.3),
      ),
      1,
    ),
  );
  const { near } = (geo.near ||= around(geo));
  let A = Float32Array.from(geo.attributes.normal.array),
    n = A.length / 3;
  for (let k = 0; k < 6; k++) {
    const B = new Float32Array(A.length);
    for (let i = 0; i < n; i++) {
      let x = A[i * 3],
        y = A[i * 3 + 1],
        z = A[i * 3 + 2];
      for (const j of near[i]) {
        x += A[j * 3];
        y += A[j * 3 + 1];
        z += A[j * 3 + 2];
      }
      const l = Math.hypot(x, y, z) || 1;
      B[i * 3] = x / l;
      B[i * 3 + 1] = y / l;
      B[i * 3 + 2] = z / l;
    }
    A = B;
  }
  geo.setAttribute('aSoft', new THREE.BufferAttribute(A, 3));
}
