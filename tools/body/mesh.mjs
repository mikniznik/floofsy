// An even mesh over a shape: surface nets, relaxed and pulled back to the skin, so that no facets
// are seen in a grazing light.
import { clamp } from './shapes.mjs';

const LOW = [-0.86, -0.05, -0.6],
  SIZE = [1.62, 1.3, 1.2];

export const slopeOf = (shape) => (x, y, z) => {
  const e = 0.002,
    v = [
      shape(x + e, y, z) - shape(x - e, y, z),
      shape(x, y + e, z) - shape(x, y - e, z),
      shape(x, y, z + e) - shape(x, y, z - e),
    ],
    l = Math.hypot(...v) || 1;
  return v.map((q) => q / l);
};
// cell: length of an edge, about
export function meshOf(shape, cell) {
  const N = SIZE.map((s) => Math.ceil(s / cell)),
    value = new Float32Array(N[0] * N[1] * N[2]),
    at = (i, j, k) => i + N[0] * (j + N[1] * k);
  for (let k = 0; k < N[2]; k++)
    for (let j = 0; j < N[1]; j++)
      for (let i = 0; i < N[0]; i++)
        value[at(i, j, k)] = shape(LOW[0] + i * cell, LOW[1] + j * cell, LOW[2] + k * cell);
  // one point in every cell the skin goes through
  const id = new Int32Array(value.length).fill(-1),
    P = [],
    I = [];
  for (let k = 0; k < N[2] - 1; k++)
    for (let j = 0; j < N[1] - 1; j++)
      for (let i = 0; i < N[0] - 1; i++) {
        const corner = (q) => value[at(i + (q & 1), j + ((q >> 1) & 1), k + ((q >> 2) & 1))],
          s = [0, 0, 0];
        let n = 0;
        for (let a = 0; a < 8; a++)
          for (const b of [1, 2, 4]) {
            if (a & b) continue;
            const u = corner(a),
              v = corner(a | b);
            if (u < 0 === v < 0) continue;
            const t = u / (u - v);
            s[0] += (a & 1) + (b === 1 ? t : 0);
            s[1] += ((a >> 1) & 1) + (b === 2 ? t : 0);
            s[2] += ((a >> 2) & 1) + (b === 4 ? t : 0);
            n++;
          }
        if (!n) continue;
        id[at(i, j, k)] = P.length / 3;
        P.push(
          LOW[0] + (i + s[0] / n) * cell,
          LOW[1] + (j + s[1] / n) * cell,
          LOW[2] + (k + s[2] / n) * cell,
        );
      }
  const quad = (a, b, c, d, front) => (front ? I.push(a, b, c, a, c, d) : I.push(a, c, b, a, d, c));
  for (let k = 1; k < N[2] - 1; k++)
    for (let j = 1; j < N[1] - 1; j++)
      for (let i = 1; i < N[0] - 1; i++) {
        const v = value[at(i, j, k)] < 0,
          p = (x, y, z) => id[at(i - x, j - y, k - z)];
        if (v !== value[at(i + 1, j, k)] < 0)
          quad(p(0, 1, 1), p(0, 0, 1), p(0, 0, 0), p(0, 1, 0), v);
        if (v !== value[at(i, j + 1, k)] < 0)
          quad(p(1, 0, 1), p(1, 0, 0), p(0, 0, 0), p(0, 0, 1), v);
        if (v !== value[at(i, j, k + 1)] < 0)
          quad(p(1, 1, 0), p(0, 1, 0), p(0, 0, 0), p(1, 0, 0), v);
      }
  relax(P, I, shape);
  return { P, I };
}
function relax(P, I, shape) {
  const n = P.length / 3,
    slope = slopeOf(shape);
  for (let it = 0; it < 5; it++) {
    const S = new Float64Array(n * 3),
      C = new Float64Array(n);
    for (let t = 0; t < I.length; t += 3)
      for (let e = 0; e < 3; e++) {
        const a = I[t + e],
          b = I[t + ((e + 1) % 3)];
        for (let q = 0; q < 3; q++) {
          S[a * 3 + q] += P[b * 3 + q];
          S[b * 3 + q] += P[a * 3 + q];
        }
        C[a]++;
        C[b]++;
      }
    for (let i = 0; i < n; i++) {
      let p = [0, 1, 2].map((q) => P[i * 3 + q] * 0.4 + (S[i * 3 + q] / C[i]) * 0.6);
      for (let r = 0; r < 2; r++) {
        const g = slope(...p),
          d = clamp(shape(...p), -0.008, 0.008);
        p = p.map((v, q) => v - g[q] * d);
      }
      for (let q = 0; q < 3; q++) P[i * 3 + q] = p[q];
    }
  }
}
