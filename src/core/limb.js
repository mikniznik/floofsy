// The words a body is written in (src/parts/bodies/*/index.js), see docs/bodies.md.
// Points are [x, y, z, radius] in the body's own space: the floor is y = 0, the face looks at +z.
const MOODS = ['listen', 'think', 'laugh'];

// Eyes: half width, half height, depth
export const EYE = [0.04, 0.057, 0.026];
export const two = (f) => [-1, 1].map(f);
export const up = (x) => Math.max(0, x);
// one soft bump while t goes from a to b
export const pulse = (t, a, b) => {
  t = (t - a) / (b - a);
  return t > 0 && t < 1 ? Math.sin(t * Math.PI) ** 2 : 0;
};

// n joints along the points of `rest`. flex: where the far end goes in a mood [x, y, z, thicker];
// the nearer to the root, the less a point moves
export const limb = (n, rest, flex = {}, more = {}) => {
  const last = rest.length - 1,
    b = { n, rest, ...more };
  for (const mood of MOODS) {
    const d = flex[mood] || [0, 0, 0];
    b[mood] = rest.map((p, i) => {
      const u = (i / last) ** 1.4;
      return [p[0] + d[0] * u, p[1] + d[1] * u, p[2] + d[2] * u, p[3] * (1 + (d[3] || 0))];
    });
  }
  return b;
};
export const leg = (n, rest) => limb(n, rest, {}, { on: 0, hold: 1 });

// a body whose trunk bends point by point: bend[mood] = [[x, y, thicker], ...]
export function withBend(body) {
  if (!body.bend) return body;
  const trunk = { ...body.branches[0] };
  for (const mood of MOODS)
    trunk[mood] = trunk.rest.map((p, i) => {
      const d = body.bend[mood][i] || [0, 0];
      return [p[0] + d[0], p[1] + d[1], p[2], p[3] * (1 + (d[2] || 0))];
    });
  return { ...body, branches: [trunk, ...body.branches.slice(1)] };
}

// ---- small moves. p: the points of this moment, one list a limb. They are changed in place
// the far end of limb b goes there and takes the rest along
export const tip = (p, b, x, y, z = 0) => {
  const q = p[b],
    last = q.length - 1;
  q.forEach((v, i) => {
    const u = (i / last) ** 1.6;
    v[0] += x * u;
    v[1] += y * u;
    v[2] += z * u;
  });
};
export const move = (p, b, x, y, z = 0) =>
  p[b].forEach((v) => {
    v[0] += x;
    v[1] += y;
    v[2] += z;
  });
export const foot = (p, b, y) => {
  const q = p[b],
    last = q.length - 1;
  q.forEach((v, i) => (v[1] += y * (i / last) ** 0.7));
};
// a limb swings round its root in the plane of the face
export const swing = (p, b, angle) => {
  const q = p[b],
    [x, y] = q[0],
    c = Math.cos(angle),
    s = Math.sin(angle);
  for (let i = 1; i < q.length; i++) {
    const u = q[i][0] - x,
      v = q[i][1] - y;
    q[i][0] = x + u * c - v * s;
    q[i][1] = y + u * s + v * c;
  }
};
// the same round the upright axis, like the page of a book
export const page = (p, b, angle) => {
  const q = p[b],
    x = q[0][0],
    z = q[0][2],
    c = Math.cos(angle),
    s = Math.sin(angle) * Math.sign(q[q.length - 1][0] - x);
  for (let i = 1; i < q.length; i++) {
    const u = q[i][0] - x,
      w = q[i][2] - z;
    q[i][0] = x + u * c - w * s;
    q[i][2] = z + u * s + w * c;
  }
};
