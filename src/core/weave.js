// Places on the skin that thread and welds hold on to.
const cl = (x, a, b) => Math.min(b, Math.max(a, x));

// neighbours of every point, and the triangles it belongs to
export function around(geo) {
  const I = geo.index.array,
    n = geo.attributes.position.count,
    near = Array.from({ length: n }, () => []),
    tris = Array.from({ length: n }, () => []);
  for (let t = 0; t < I.length; t += 3)
    for (let e = 0; e < 3; e++) {
      const a = I[t + e],
        b = I[t + ((e + 1) % 3)];
      if (!near[a].includes(b)) near[a].push(b);
      if (!near[b].includes(a)) near[b].push(a);
      tris[a].push(t);
    }
  return { near, tris };
}

// a place on the skin, given by a triangle, so that whatever sits there follows every stretch
export function pin(geo, p, i) {
  const { near, tris } = (geo.near ||= around(geo)),
    P = geo.attributes.position.array,
    I = geo.index.array,
    sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    at = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  let best = 1e9,
    out = null;
  for (let k = 0; k < 3; k++) {
    let d = 1e9,
      b = i;
    for (const j of [i, ...near[i]]) {
      const e = sub(at(j), p),
        l = dot(e, e);
      if (l < d) {
        d = l;
        b = j;
      }
    }
    if (b === i) break;
    i = b;
  }
  for (const j of [i, ...near[i]])
    for (const t of tris[j]) {
      const a = at(I[t]),
        u = sub(at(I[t + 1]), a),
        v = sub(at(I[t + 2]), a),
        q = sub(p, a),
        uu = dot(u, u),
        uv = dot(u, v),
        vv = dot(v, v),
        qu = dot(q, u),
        qv = dot(q, v),
        D = uu * vv - uv * uv || 1e-12;
      let b = cl((vv * qu - uv * qv) / D, 0, 1),
        c = cl((uu * qv - uv * qu) / D, 0, 1);
      if (b + c > 1) {
        const s = b + c;
        b /= s;
        c /= s;
      }
      const r = [
          q[0] - u[0] * b - v[0] * c,
          q[1] - u[1] * b - v[1] * c,
          q[2] - u[2] * b - v[2] * c,
        ],
        l = dot(r, r);
      if (l < best) {
        best = l;
        out = { t: [I[t], I[t + 1], I[t + 2]], b, c, u, v, uu, uv, vv, D };
      }
    }
  // a direction in the triangle's own edges, measured on the skin let out by full
  out.dir = (d, full = 0) => {
    if (full) {
      const N = geo.attributes.normal.array,
        n = out.t.map((i) => [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]]),
        u = out.u.map((x, e) => x + (n[1][e] - n[0][e]) * full),
        v = out.v.map((x, e) => x + (n[2][e] - n[0][e]) * full),
        uu = dot(u, u),
        uv = dot(u, v),
        vv = dot(v, v),
        D = uu * vv - uv * uv || 1e-12,
        x = dot(d, u),
        y = dot(d, v);
      return [(vv * x - uv * y) / D, (uu * y - uv * x) / D];
    }
    const x = dot(d, out.u),
      y = dot(d, out.v);
    return [(out.vv * x - out.uv * y) / out.D, (out.uu * y - out.uv * x) / out.D];
  };
  // what a list with k numbers a point says here
  out.mix = (A, k) =>
    out.t.reduce((s, i, e) => {
      const f = [1 - out.b - out.c, out.b, out.c][e];
      for (let q = 0; q < k; q++) s[q] += A[i * k + q] * f;
      return s;
    }, new Array(k).fill(0));
  return out;
}

// where front and back are sewn together: the line on which the skin turns away from us
export function seam(geo, step) {
  const N = geo.attributes.normal.array,
    P = geo.attributes.position.array,
    K = geo.attributes._coat.array,
    I = geo.index.array,
    edge = new Map(),
    key = (a, b) => (a < b ? a * 1e5 + b : b * 1e5 + a),
    pt = new Map(),
    pts = [];
  const link = [];
  const cross = (a, b) => {
    const k = key(a, b);
    if (pt.has(k)) return pt.get(k);
    const t = N[a * 3 + 2] / (N[a * 3 + 2] - N[b * 3 + 2]);
    pts.push([0, 1, 2].map((q) => P[a * 3 + q] + (P[b * 3 + q] - P[a * 3 + q]) * t).concat(a));
    link.push([]);
    pt.set(k, pts.length - 1);
    return pts.length - 1;
  };
  for (let t = 0; t < I.length; t += 3) {
    const T = [I[t], I[t + 1], I[t + 2]];
    if (T.some((i) => K[i * 2 + 1] > 0.5 || P[i * 3 + 1] < 0.02)) continue;
    const c = [];
    for (let e = 0; e < 3; e++) {
      const a = T[e],
        b = T[(e + 1) % 3];
      if (N[a * 3 + 2] < 0 !== N[b * 3 + 2] < 0) c.push(cross(a, b));
    }
    if (c.length === 2) {
      link[c[0]].push(c[1]);
      link[c[1]].push(c[0]);
    }
  }
  const done = new Uint8Array(pts.length),
    out = [],
    walk = (s) => {
      const L = [s];
      done[s] = 1;
      for (let i = s; ;) {
        const j = link[i].find((j) => !done[j]);
        if (j === undefined) break;
        done[j] = 1;
        L.push(j);
        i = j;
      }
      return L;
    };
  const run = (L) => {
    if (L.length < 12) return;
    const X = L.map((i) => pts[i]);
    for (let r = 0; r < 4; r++)
      for (let i = 1; i < X.length - 1; i++)
        for (let q = 0; q < 3; q++) X[i][q] = (X[i - 1][q] + 2 * X[i][q] + X[i + 1][q]) / 4;
    let need = 0;
    for (let i = 1; i < X.length; i++) {
      const a = X[i - 1],
        b = X[i],
        l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      let t = need;
      while (t < l) {
        out.push({
          p: [0, 1, 2].map((q) => a[q] + ((b[q] - a[q]) * t) / l),
          i: a[3],
          d: [0, 1, 2].map((q) => (b[q] - a[q]) / l),
        });
        t += step;
      }
      need = t - l;
    }
  };
  pts.forEach((_, i) => !done[i] && link[i].length === 1 && run(walk(i)));
  pts.forEach((_, i) => !done[i] && run(walk(i)));
  return out;
}
