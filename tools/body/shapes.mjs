// Every body as a function: how far a point is from its skin, less than nothing inside. Simple
// forms are melted together (smin), so that a plush has no hard inner corners.
import { spline } from '../../src/core/spline.js';

const { hypot, max, min, abs, exp, sqrt, cos, sin, PI } = Math;
export const clamp = (x, a, b) => min(b, max(a, x));
const smin = (a, b, k) => {
  const h = max(k - abs(a - b), 0) / k;
  return min(a, b) - (h * h * h * k) / 6;
};
export const smax = (a, b, k) => -smin(-a, -b, k);
export const along = (points, n) =>
  Array.from({ length: n }, (_, i) => [...spline(points, i / (n - 1))]);

// ---- a limb: balls along a line, each [x, y, z, radius]
const tube = (S) => (x, y, z) => {
  let m = 9;
  for (let i = 0; i < S.length - 1; i++) {
    const a = S[i],
      b = S[i + 1],
      u = b[0] - a[0],
      v = b[1] - a[1],
      w = b[2] - a[2],
      on = (x - a[0]) * u + (y - a[1]) * v + (z - a[2]) * w,
      h = clamp(on / max(u * u + v * v + w * w, 1e-12), 0, 1);
    m = min(
      m,
      hypot(x - a[0] - h * u, y - a[1] - h * v, z - a[2] - h * w) - a[3] - (b[3] - a[3]) * h,
    );
  }
  return m;
};
const ball = (q) => (x, y, z) => hypot(x - q[0], y - q[1], z - q[2]) - q[3];
const ellipse = (x, y, a, b) => {
  const k = hypot(x / a, y / b),
    g = hypot(x / a ** 2, y / b ** 2);
  return g < 1e-9 ? -b : (k * (k - 1)) / g;
};
const box = (x, y, z, a, b, c, r) => {
  const X = abs(x) - a + r,
    Y = abs(y) - b + r,
    Z = abs(z) - c + r;
  return hypot(max(X, 0), max(Y, 0), max(Z, 0)) + min(max(X, Y, Z), 0) - r;
};

// ---- outlines
const loop = (p, n) => {
  const m = p.length,
    out = [];
  for (let i = 0; i < m; i++)
    for (let k = 0; k < n; k++) {
      const t = k / n,
        [a, b, c, d] = [p[(i + m - 1) % m], p[i], p[(i + 1) % m], p[(i + 2) % m]];
      out.push(
        [0, 1].map(
          (q) =>
            0.5 *
            (2 * b[q] +
              (c[q] - a[q]) * t +
              (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t +
              (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t),
        ),
      );
    }
  return out;
};
const toOutline = (O) => (x, y) => {
  let m = 9,
    inside = false;
  for (let i = 0, j = O.length - 1; i < O.length; j = i++) {
    const a = O[j],
      b = O[i],
      u = b[0] - a[0],
      v = b[1] - a[1],
      h = clamp(((x - a[0]) * u + (y - a[1]) * v) / max(u * u + v * v, 1e-12), 0, 1),
      d = hypot(x - a[0] - h * u, y - a[1] - h * v);
    if (d < m) m = d;
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0])
      inside = !inside;
  }
  return inside ? -m : m;
};
// cubic B-spline over a grid: smooth in slope and in bend
const field = (A, nx, ny, x0, y0, h) => {
  const weights = (t) => [
    (1 - t) ** 3 / 6,
    (3 * t * t * t - 6 * t * t + 4) / 6,
    (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6,
    (t * t * t) / 6,
  ];
  return (x, y) => {
    const u = clamp((x - x0) / h, 1, nx - 2.001),
      v = clamp((y - y0) / h, 1, ny - 2.001),
      i = Math.floor(u),
      j = Math.floor(v),
      a = weights(u - i),
      b = weights(v - j);
    let s = 0;
    for (let q = 0; q < 4; q++) {
      const o = (j - 1 + q) * nx + i - 1;
      s += b[q] * (a[0] * A[o] + a[1] * A[o + 1] + a[2] * A[o + 2] + a[3] * A[o + 3]);
    }
    return s;
  };
};

// ---- plates: a cushion, a closed outline (pts) filled so that wide parts swell more. The height
// squared solves a Poisson equation inside the outline, so it is smooth everywhere: no ridge along
// the middle, as rounding by distance would leave.
// fat: how full, max: at most so thick, z: where it lies, line: [in, width, depth] of a groove
function cushion({ pts, fat = 1, max: most = 0.2, z = 0, line }) {
  const O = loop(pts, 10),
    sd = toOutline(O),
    h = 0.009,
    m = 0.09,
    X = O.map((p) => p[0]),
    Y = O.map((p) => p[1]),
    x0 = min(...X) - m,
    y0 = min(...Y) - m,
    nx = Math.ceil((max(...X) + m - x0) / h) + 1,
    ny = Math.ceil((max(...Y) + m - y0) / h) + 1,
    D = new Float64Array(nx * ny),
    U = new Float64Array(nx * ny);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) D[j * nx + i] = sd(x0 + i * h, y0 + j * h);
  for (let it = 0; it < 900; it++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const o = j * nx + i;
        if (D[o] >= 0) continue;
        let s = h * h,
          n = 4;
        for (const q of [o - 1, o + 1, o - nx, o + nx])
          if (D[q] < 0) s += U[q];
          else n += min(5, D[q] / max(-D[o], 0.1 * h));
        U[o] += 1.6 * (s / n - U[o]);
      }
  // outside it goes on falling at the slope it had on the outline
  let slope = 0,
    c = 0;
  for (let o = 0; o < D.length; o++)
    if (D[o] < 0 && D[o] > -1.5 * h) {
      slope += U[o] / -D[o];
      c++;
    }
  slope /= c;
  const G = U.map((u, o) => {
      if (D[o] >= 0) return -slope * D[o] * 4 * fat;
      const g = u * 4 * fat;
      return most * most * (1 - exp(-g / (most * most)));
    }),
    g = field(G, nx, ny, x0, y0, h),
    edge = field(D, nx, ny, x0, y0, h),
    e = 0.003,
    middle = typeof z === 'function' ? z : () => z,
    X1 = x0 + (nx - 1) * h,
    Y1 = y0 + (ny - 1) * h;
  return (x, y, w) => {
    const qx = clamp(x, x0 + 0.02, X1 - 0.02),
      qy = clamp(y, y0 + 0.02, Y1 - 0.02),
      off = hypot(x - qx, y - qy),
      v = w - middle(qx, qy);
    if (abs(v) > most + 0.09) return hypot(off, abs(v) - most); // far away a rough answer will do
    let H = g(qx, qy);
    if (line && v > 0 && H > 0) {
      const a = sqrt(H) - line[2] * exp(-(((edge(qx, qy) + line[0]) / line[1]) ** 2));
      H = max(a, 0.001) ** 2;
    }
    if (off > 0) return hypot(off, max(0, abs(v) - most)) * 0.8 + 0.03;
    const gx = (g(qx + e, qy) - g(qx - e, qy)) / (2 * e),
      gy = (g(qx, qy + e) - g(qx, qy - e)) / (2 * e);
    return max(-0.2, (v * v - H) / max(0.05, sqrt(4 * v * v + gx * gx + gy * gy)));
  };
}
// ---- round: turned on a wheel from its outline [radius, height]
const turned = (R) => {
  const both = [...R, ...[...R].reverse().map(([r, y]) => [-r, y])],
    O = loop(
      both.filter((p, i, a) => !i || hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > 1e-6),
      6,
    ),
    sd = toOutline(O);
  return (x, y, z) => sd(hypot(x, z), y);
};
// ---- domes and lids: a cap at p that looks up, r wide, h high, low: how far it goes down
const cover = ({ p, up, r, h, low, knob }) => {
  const l = hypot(...up),
    u = up.map((v) => v / l);
  return (x, y, z) => {
    const X = x - p[0],
      Y = y - p[1],
      Z = z - p[2],
      a = X * u[0] + Y * u[1] + Z * u[2],
      q = sqrt(max(0, X * X + Y * Y + Z * Z - a * a)),
      d = smax(ellipse(q, a, r, h), -a - low, 0.035);
    return knob ? smin(d, hypot(q, a - h - knob[0]) - knob[1], 0.03) : d;
  };
};
// ---- slab: a tilted board with rows of keys
const board = ({ p, tilt, half, r, keys }) => {
  const c = cos(tilt),
    s = sin(tilt),
    K = keys ? [...keys.x.flatMap((X) => keys.z.map((Z) => [X, Z, ...keys.half])), keys.bar] : [];
  return (x, y, z) => {
    const X = x - p[0],
      Y = (y - p[1]) * c + (z - p[2]) * s,
      Z = (z - p[2]) * c - (y - p[1]) * s;
    let d = box(X, Y, Z, ...half, r);
    if (Y > 0)
      for (const q of K)
        d = smin(d, box(X - q[0], Y - half[1], Z - q[1], q[2], keys.h, q[3], 0.026), 0.024);
    return d;
  };
};
// ---- feet: flat discs with a rounded edge, leaning so many degrees
const disc = ({ p: [cx, cy], r, h, round, lean }) => {
  const t = (lean * PI) / 180;
  return (x, y, z) => {
    const X = x - cx,
      Y = y - cy,
      a = X * cos(t) - Y * sin(t),
      b = X * sin(t) + Y * cos(t),
      dx = hypot(a, z) - r + round,
      dz = abs(b) - h + round;
    return min(max(dx, dz), 0) + hypot(max(dx, 0), max(dz, 0)) - round;
  };
};

export function shapeOf(g) {
  const limbs = g.branches.filter((b) => !b.apart && !b.ghost),
    k = g.soft;
  if (g.flat) {
    // flatter than it is wide
    const [a, b] = g.branches.map((b, i) => tube(along(b.rest, i ? 40 : 50)));
    return (x, y, z) => smin(a(x, y, z * g.flat), b(x, y, z * g.flat), 0.075) * 0.9;
  }
  if (g.feet) {
    const parts = [tube(along(limbs[0].rest, 90)), ...g.feet.map(disc)];
    return (x, y, z) => parts.map((f) => f(x, y, z)).reduce((a, b) => smin(a, b, 0.1));
  }
  const forms = [
      ...(g.plates || []).map(cushion),
      ...(g.round ? [turned(g.round)] : []),
      ...(g.domes || []).map(cover),
      ...(g.slab ? [board(g.slab)] : []),
      ...limbs.map((b) => tube(along(b.rest, b.n * 7))),
      ...(g.tubes || []).map((p) => tube(along(p, 30))),
    ],
    puffs = (g.puffs || []).map(ball),
    critter = g.group === 'critters',
    lid = g.lid && cover(g.lid),
    w = g.pleats; // p: middle, n: how many, a: how deep, h: how high
  return (x, y, z) => {
    let d = critter ? forms[0](x, y, z) : 9;
    for (let i = critter ? 1 : 0; i < forms.length; i++) d = smin(d, forms[i](x, y, z), k);
    for (const f of puffs) d = smin(d, f(x, y, z), k * (critter ? 0.8 : 1.6));
    if (w) {
      const fold = 0.5 + 0.5 * cos(w.n * Math.atan2(x - w.p[0], z - w.p[2]));
      d += w.a * exp(-(((y - w.p[1]) / w.h) ** 2)) * fold;
    }
    if (lid) d = min(d, lid(x, y, z));
    return d * (critter ? 0.92 : 0.9);
  };
}
