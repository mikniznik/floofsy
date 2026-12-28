// Catmull-Rom through the rows of p, u in 0..1. A row is any list of numbers, here [x, y, z,
// radius]
export function spline(p, u, out = []) {
  const m = p.length - 1,
    s = Math.min(1, Math.max(0, u)) * m,
    i = Math.min(Math.floor(s), m - 1),
    t = s - i,
    b = p[i],
    c = p[i + 1];
  for (let q = 0; q < b.length; q++) {
    const a = i ? p[i - 1][q] : 2 * b[q] - c[q],
      d = i + 2 <= m ? p[i + 2][q] : 2 * c[q] - b[q];
    out[q] =
      0.5 *
      (2 * b[q] +
        (c[q] - a) * t +
        (2 * a - 5 * b[q] + 4 * c[q] - d) * t * t +
        (3 * b[q] - a - 3 * c[q] + d) * t * t * t);
  }
  return out;
}
