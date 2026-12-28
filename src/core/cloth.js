// How cloth is cut, how a knit is closed and how clay is pressed: all that has to be worked out on
// a body once.
//   split    which limb every point belongs to, which way the limb runs there, where its front is
//   panels   corduroy: front and back of every limb is one flat piece with straight ribs; ribs end
//            only where two pieces are sewn
//   rounds   knit: row over row round every limb, stitches taken away one by one until the end
//            closes to a point
//   pressed  clay: a finer skin with lumps, flats, thumb dents, tool marks and joins
import * as THREE from 'three';
import { around } from './weave.js';
const cl = (x, a, b) => Math.min(b, Math.max(a, x)),
  ss = (a, b, x) => {
    x = cl((x - a) / (b - a), 0, 1);
    return x * x * (3 - 2 * x);
  };
const V = (...a) => new THREE.Vector3(...a),
  UP = V(0, 1, 0),
  FRONT = V(0, 0, 1);

export async function split(m, geo, rest) {
  if (geo.split) return geo.split;
  const P = geo.attributes.position.array,
    n = P.length / 3,
    J = m.rest,
    B = m.body.branches;
  // flat pieces that hang together are one cut of cloth
  const whole = B.findIndex((b) => b.flat === 'up'),
    raw = J.map((j) => (B[j.bi].flat === 'up' ? whole : j.bi)),
    use = [...new Set(raw)],
    id = raw.map((r) => use.indexOf(r)),
    parts = use.length,
    dir = J.map(() => V()),
    out = J.map(() => V(0, 0, 1));
  let p;
  for (let k = 0; k < parts; k++) {
    // the front of a limb: the face's side; on limbs that run over the floor, the top
    const L = J.map((_, i) => i).filter((i) => id[i] === k),
      flat =
        L.length > 1 &&
        Math.abs(L.reduce((s, i) => s + J[i].t.y * J[i].r, 0) / L.reduce((s, i) => s + J[i].r, 0)) <
          0.3;
    L.forEach((i) =>
      dir[i].copy(B[use[k]].flat === 'up' || (k === 0 && flat && m.body.puffs) ? UP : J[i].t),
    );
    const lay =
        (B[use[k]].hold || B[use[k]].flat === 'top') && Math.abs(dir[L[L.length - 1]].y) < 0.8,
      O = lay ? [...L].reverse() : L;
    let f = lay ? UP.clone() : FRONT.clone(),
      was = null;
    for (const i of O) {
      const t = dir[i];
      if (was) f.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(was, t));
      f.addScaledVector(t, -f.dot(t)).normalize();
      out[i].copy(f);
      was = t;
    }
  }
  const W = new Float32Array(n * parts),
    own = new Uint8Array(n),
    Q = new Float32Array(n * parts),
    Tk = Array.from({ length: parts }, () => new Float32Array(n * 3)),
    Fk = Array.from({ length: parts }, () => new Float32Array(n * 3)),
    t = V(),
    f = V(),
    c = V(),
    near = [...J].sort((a, b) => a.c.distanceTo(m.mid) - b.c.distanceTo(m.mid))[0],
    sign = near.t.y < -0.3 ? -1 : near.t.y > 0.3 ? 1 : 0,
    face = id[J.indexOf(near)];
  for (let i = 0; i < n; i++) {
    if (!(i & 127) && (p = rest())) await p;
    const x = P[i * 3],
      y = P[i * 3 + 1],
      z = P[i * 3 + 2];
    const w = m.weights(x, y, z);
    let best = -1;
    for (let k = 0; k < parts; k++) {
      let s = 1e-20;
      t.set(0, 0, 0).addScaledVector(dir[id.indexOf(k)], 1e-20);
      f.set(0, 0, 0).addScaledVector(out[id.indexOf(k)], 1e-20);
      c.set(0, 0, 0).addScaledVector(J[id.indexOf(k)].c, 1e-20);
      for (let j = 0; j < J.length; j++)
        if (id[j] === k) {
          const q = w[j];
          s += q;
          t.addScaledVector(dir[j], q);
          f.addScaledVector(out[j], q);
          c.addScaledVector(J[j].c, q);
        }
      t.divideScalar(s);
      f.divideScalar(s);
      c.divideScalar(s);
      if (k === face && sign)
        t.y += 5 * sign * Math.exp(-((x - m.mid.x) ** 2 + (y - m.mid.y) ** 2) / 0.05);
      t.normalize();
      f.addScaledVector(t, -f.dot(t)).normalize();
      Tk[k].set([t.x, t.y, t.z], i * 3);
      Fk[k].set([f.x, f.y, f.z], i * 3);
      W[i * parts + k] = s;
      // no seam right under the eyes. A thing may hang lower between its legs: that part stays its
      // own
      if (k === face && m.body.join) {
        const low = m.body.group === 'things' ? 0 : -9;
        W[i * parts + k] = s *= Math.exp(cl((y - m.body.join) * 60, low, 9));
      }
      Q[i * parts + k] = (x - c.x) * f.x + (y - c.y) * f.y + (z - c.z) * f.z;
      if (s > best) {
        best = s;
        own[i] = k;
      }
    }
    if (m.body.join) {
      let u = 0;
      for (let k = 0; k < parts; k++) u += W[i * parts + k];
      for (let k = 0; k < parts; k++) W[i * parts + k] /= u;
    }
  }
  return (geo.split = { parts, W, own, Q, Tk, Fk });
}

// the skin as it is worn: let out by the filling, so that ribs and stitches keep their size on thin
// limbs
function full(geo, puff) {
  const P = geo.attributes.position.array,
    N = geo.attributes.normal.array,
    U = geo.attributes.aPuff.array,
    o = new Float32Array(P.length);
  for (let i = 0; i < P.length; i++) o[i] = P[i] + N[i] * puff * U[(i / 3) | 0];
  return o;
}
// the height whose slope is D, as nearly as a closed surface allows: conjugate gradients on the net
// of edges
async function flatten(P, E, D, start, rest, turns = 260) {
  const n = start.length,
    m = E.length / 2,
    x = Float64Array.from(start),
    r = new Float64Array(n),
    d = new Float64Array(n),
    q = new Float64Array(n),
    deg = new Float64Array(n);
  let p;
  for (let e = 0; e < m; e++) {
    const a = E[e * 2],
      b = E[e * 2 + 1];
    let g = 0;
    for (let k = 0; k < 3; k++)
      g += ((D[a * 3 + k] + D[b * 3 + k]) / 2) * (P[b * 3 + k] - P[a * 3 + k]);
    g -= x[b] - x[a];
    r[b] += g;
    r[a] -= g;
    deg[a]++;
    deg[b]++;
  }
  let rz = 0;
  for (let i = 0; i < n; i++) {
    d[i] = r[i] / (deg[i] || 1);
    rz += r[i] * d[i];
  }
  const stop = rz * 1e-7;
  for (let t = 0; t < turns && rz > stop; t++) {
    if ((p = rest())) await p;
    q.fill(0);
    for (let e = 0; e < m; e++) {
      const a = E[e * 2],
        b = E[e * 2 + 1],
        g = d[b] - d[a];
      q[b] += g;
      q[a] -= g;
    }
    let dq = 0;
    for (let i = 0; i < n; i++) dq += d[i] * q[i];
    if (dq < 1e-18) break;
    const al = rz / dq;
    let nz = 0;
    for (let i = 0; i < n; i++) {
      x[i] += al * d[i];
      r[i] -= al * q[i];
      nz += (r[i] * r[i]) / (deg[i] || 1);
    }
    const be = nz / rz;
    rz = nz;
    for (let i = 0; i < n; i++) d[i] = r[i] / (deg[i] || 1) + be * d[i];
  }
  return x;
}
// a small mesh of its own for the points of some triangles
function patch(geo, tris, A) {
  const I = geo.index.array,
    to = new Map(),
    ids = [],
    seen = new Set(),
    E = [],
    at = (i) => {
      let j = to.get(i);
      if (j === undefined) {
        to.set(i, (j = ids.length));
        ids.push(i);
      }
      return j;
    };
  for (const t of tris)
    for (let e = 0; e < 3; e++) {
      const a = at(I[t + e]),
        b = at(I[t + ((e + 1) % 3)]),
        k = a < b ? a * 1e5 + b : b * 1e5 + a;
      if (!seen.has(k)) {
        seen.add(k);
        E.push(a, b);
      }
    }
  const P = new Float32Array(ids.length * 3);
  ids.forEach((i, j) => {
    for (let k = 0; k < 3; k++) P[j * 3 + k] = A[i * 3 + k];
  });
  return { to, ids, P, E: Int32Array.from(E) };
}

export async function panels(m, geo, puff, rest, w = 0.0172) {
  const S = await split(m, geo, rest),
    { parts, W, Q, Tk, Fk } = S,
    I = geo.index.array,
    P = full(geo, puff),
    N = geo.attributes.normal.array,
    polys = [],
    use = new Map();
  let p;
  const cut = (poly, f) => {
    const o = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i],
        b = poly[(i + 1) % poly.length],
        u = f(a),
        v = f(b);
      if (u >= 0) o.push(a);
      if (u >= 0 !== v >= 0) {
        const t = u / (u - v);
        o.push(a.map((x, k) => x + (b[k] - x) * t));
      }
    }
    return o;
  };
  for (let t = 0; t < I.length; t += 3) {
    if (!(t & 511) && (p = rest())) await p;
    const v = [I[t], I[t + 1], I[t + 2]],
      K = [...new Set(v.map((i) => S.own[i]))],
      val = (A, k, b) =>
        A[v[0] * parts + k] * b[0] + A[v[1] * parts + k] * b[1] + A[v[2] * parts + k] * b[2];
    for (const k of K) {
      let poly = [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ];
      for (const j of K)
        if (j !== k && poly.length) poly = cut(poly, (b) => val(W, k, b) - val(W, j, b));
      if (poly.length < 3) continue;
      for (const side of [1, -1]) {
        const g = cut(poly, (b) => side * val(Q, k, b));
        if (g.length < 3) continue;
        const id = k * 2 + (side < 0 ? 1 : 0);
        polys.push({ v, g, id });
        (use.get(id) || use.set(id, []).get(id)).push(t);
      }
    }
  }
  const F = new Map(); // two numbers on every piece: which rib, and how far along it
  for (const [id, tris] of use) {
    if ((p = rest())) await p;
    const k = id >> 1,
      side = id & 1 ? -1 : 1,
      M = patch(geo, tris, P),
      n = M.ids.length,
      Da = new Float32Array(n * 3),
      Db = new Float32Array(n * 3),
      fa = new Float64Array(n),
      fb = new Float64Array(n),
      t = V(),
      f = V(),
      c = V(),
      nn = V(),
      q = V(),
      k1 = V(),
      k2 = V();
    M.ids.forEach((i, j) => {
      t.fromArray(Tk[k], i * 3);
      f.fromArray(Fk[k], i * 3).multiplyScalar(side);
      c.crossVectors(t, f);
      nn.fromArray(N, i * 3);
      q.crossVectors(f, nn);
      const e = 1 + Math.max(-0.7, f.dot(nn));
      for (const [x, D] of [
        [c, Da],
        [t, Db],
      ]) {
        k1.crossVectors(q, x);
        k2.crossVectors(q, k1);
        D[j * 3] = x.x + k1.x + k2.x / e;
        D[j * 3 + 1] = x.y + k1.y + k2.y / e;
        D[j * 3 + 2] = x.z + k1.z + k2.z / e;
      }
      fa[j] = P[i * 3] * c.x + P[i * 3 + 1] * c.y + P[i * 3 + 2] * c.z;
      fb[j] = P[i * 3] * t.x + P[i * 3 + 1] * t.y + P[i * 3 + 2] * t.z;
    });
    F.set(id, {
      to: M.to,
      a: await flatten(M.P, M.E, Da, fa, rest),
      b: await flatten(M.P, M.E, Db, fb, rest, 90),
    });
  }
  // the pieces as one mesh: a point on a seam is written once for each side
  const key = new Map(),
    tri = [],
    bar = [],
    cloth = [],
    ix = [];
  if ((p = rest())) await p;
  for (const [e, { v, g, id }] of polys.entries()) {
    if (!(e & 511) && (p = rest())) await p;
    const R = F.get(id),
      L = g.map((b) => {
        const o = [0, 1, 2].filter((e) => b[e] > 1e-5).sort((x, y) => v[x] - v[y]),
          h = id + ':' + o.map((e) => v[e] + '_' + Math.round(b[e] * 4096)).join('|');
        let j = key.get(h);
        if (j === undefined) {
          key.set(h, (j = cloth.length / 4));
          tri.push(...v);
          bar.push(b[1], b[2]);
          let x = 0,
            y = 0;
          for (let e = 0; e < 3; e++) {
            const q = R.to.get(v[e]);
            x += R.a[q] * b[e];
            y += R.b[q] * b[e];
          }
          cloth.push(x / w, y, 1, id);
        }
        return j;
      });
    for (let e = 1; e < L.length - 1; e++)
      if (L[0] !== L[e] && L[e] !== L[e + 1] && L[0] !== L[e + 1]) ix.push(L[0], L[e], L[e + 1]);
  }
  const n = cloth.length / 4,
    g = new THREE.BufferGeometry(),
    at = (name, s) => {
      const A = geo.attributes[name].array,
        o = new Float32Array(n * s);
      for (let i = 0; i < n; i++) {
        const a = tri[i * 3],
          b = tri[i * 3 + 1],
          c = tri[i * 3 + 2],
          y = bar[i * 2],
          z = bar[i * 2 + 1],
          x = 1 - y - z;
        for (let q = 0; q < s; q++)
          o[i * s + q] = A[a * s + q] * x + A[b * s + q] * y + A[c * s + q] * z;
      }
      g.setAttribute(name, new THREE.BufferAttribute(o, s));
      return o;
    };
  const X = at('position', 3);
  for (const [k, s] of [
    ['normal', 3],
    ['_light', 4],
    ['_coat', 2],
    ['aPuff', 1],
    ['aSoft', 3],
  ])
    at(k, s);
  // how far the nearest seam is
  const edge = new Map();
  for (let t = 0; t < ix.length; t += 3)
    for (let e = 0; e < 3; e++) {
      const a = ix[t + e],
        b = ix[t + ((e + 1) % 3)],
        k = Math.min(a, b) * 1e6 + Math.max(a, b);
      edge.set(k, edge.has(k) ? null : [a, b]);
    }
  const reach = 0.036,
    grid = new Map(),
    cell = (x, y, z) =>
      (Math.floor(x / reach) + 60) * 4e4 +
      (Math.floor(y / reach) + 60) * 200 +
      Math.floor(z / reach) +
      60;
  for (const s of edge.values())
    if (s) {
      const [a, b] = s,
        k = cell(
          (X[a * 3] + X[b * 3]) / 2,
          (X[a * 3 + 1] + X[b * 3 + 1]) / 2,
          (X[a * 3 + 2] + X[b * 3 + 2]) / 2,
        );
      (grid.get(k) || grid.set(k, []).get(k)).push(s);
    }
  for (let i = 0; i < n; i++) {
    if (!(i & 127) && (p = rest())) await p;
    const x = X[i * 3],
      y = X[i * 3 + 1],
      z = X[i * 3 + 2];
    let d = reach * reach;
    for (let a = -1; a < 2; a++)
      for (let b = -1; b < 2; b++)
        for (let c = -1; c < 2; c++)
          for (const [s, e] of grid.get(cell(x + a * reach, y + b * reach, z + c * reach)) || []) {
            const ux = X[e * 3] - X[s * 3],
              uy = X[e * 3 + 1] - X[s * 3 + 1],
              uz = X[e * 3 + 2] - X[s * 3 + 2],
              l = ux * ux + uy * uy + uz * uz || 1e-12,
              vx = x - X[s * 3],
              vy = y - X[s * 3 + 1],
              vz = z - X[s * 3 + 2],
              q = cl((vx * ux + vy * uy + vz * uz) / l, 0, 1),
              r = (vx - ux * q) ** 2 + (vy - uy * q) ** 2 + (vz - uz * q) ** 2;
            if (r < d) d = r;
          }
    cloth[i * 4 + 2] = Math.sqrt(d);
  }
  g.setAttribute('aTri', new THREE.BufferAttribute(Float32Array.from(tri), 3));
  g.setAttribute('aBar', new THREE.BufferAttribute(Float32Array.from(bar), 2));
  g.setAttribute('aCloth', new THREE.BufferAttribute(Float32Array.from(cloth), 4));
  g.setIndex(
    n > 65535 ? new THREE.Uint32BufferAttribute(ix, 1) : new THREE.Uint16BufferAttribute(ix, 1),
  );
  return finer(g, tri, bar, ix, puff, rest);
}

// a point in the middle of every edge, on the curve and not on the chord: outlines, dents and ribs
// lose their corners
async function finer(g, tri, bar, ix, puff, rest) {
  let hold;
  const X = g.attributes.position.array,
    N = g.attributes.normal.array,
    U = g.attributes.aPuff.array,
    C = g.attributes.aCloth.array,
    n = X.length / 3,
    G = new Float64Array(n * 3),
    Y = new Float32Array(n * 3),
    out = [],
    mid = new Map(),
    a = [],
    b = [];
  for (let i = 0; i < n * 3; i++) Y[i] = X[i] + N[i] * puff * U[(i / 3) | 0];
  const area = new Float64Array(n);
  for (let t = 0; t < ix.length; t += 3) {
    if (!(t & 511) && (hold = rest())) await hold;
    const [i, j, k] = [ix[t], ix[t + 1], ix[t + 2]],
      u = [0, 1, 2].map((q) => Y[j * 3 + q] - Y[i * 3 + q]),
      v = [0, 1, 2].map((q) => Y[k * 3 + q] - Y[i * 3 + q]),
      uu = u[0] ** 2 + u[1] ** 2 + u[2] ** 2,
      vv = v[0] ** 2 + v[1] ** 2 + v[2] ** 2,
      uv = u[0] * v[0] + u[1] * v[1] + u[2] * v[2],
      D = uu * vv - uv * uv;
    if (D < 1e-16) continue;
    const fu = C[j * 4] - C[i * 4],
      fv = C[k * 4] - C[i * 4],
      p = (vv * fu - uv * fv) / D,
      q = (uu * fv - uv * fu) / D,
      w = Math.sqrt(D);
    for (const e of [i, j, k]) {
      area[e] += w;
      for (let s = 0; s < 3; s++) G[e * 3 + s] += (u[s] * p + v[s] * q) * w;
    }
  }
  for (let i = 0; i < n; i++) {
    a.push(i);
    b.push(i);
    for (let s = 0; s < 3; s++) G[i * 3 + s] /= area[i] || 1;
  }
  const at = (x, y) => {
    const k = Math.min(x, y) * 1e6 + Math.max(x, y);
    let j = mid.get(k);
    if (j === undefined) {
      mid.set(k, (j = a.length));
      a.push(x);
      b.push(y);
    }
    return j;
  };
  for (let t = 0; t < ix.length; t += 3) {
    if (!(t & 511) && (hold = rest())) await hold;
    const x = ix[t],
      y = ix[t + 1],
      z = ix[t + 2],
      u = at(x, y),
      v = at(y, z),
      w = at(z, x);
    out.push(x, u, w, u, y, v, w, v, z, u, v, w);
  }
  const m = a.length,
    h = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', '_light', '_coat', 'aPuff', 'aSoft', 'aCloth']) {
    const A = g.attributes[k],
      s = A.itemSize,
      o = new Float32Array(m * s);
    for (let i = 0; i < m; i++)
      for (let q = 0; q < s; q++)
        o[i * s + q] = (A.array[a[i] * s + q] + A.array[b[i] * s + q]) / 2;
    h.setAttribute(k, new THREE.BufferAttribute(o, s));
    if ((hold = rest())) await hold;
  }
  const P = h.attributes.position.array,
    M = h.attributes.normal.array,
    F = h.attributes.aCloth.array,
    T = new Float32Array(m * 3),
    B = new Float32Array(m * 2);
  for (let i = 0; i < m; i++) {
    if (!(i & 255) && (hold = rest())) await hold;
    const x = a[i],
      y = b[i];
    if (x === y) {
      T.set(tri.slice(x * 3, x * 3 + 3), i * 3);
      B.set(bar.slice(x * 2, x * 2 + 2), i * 2);
      continue;
    }
    let c = 0,
      f = 0;
    for (let q = 0; q < 3; q++) {
      c += (X[y * 3 + q] - X[x * 3 + q]) * (N[y * 3 + q] - N[x * 3 + q]);
      f += (Y[y * 3 + q] - Y[x * 3 + q]) * (G[x * 3 + q] - G[y * 3 + q]);
    }
    c = cl(c / 8, -0.001, 0.001);
    for (let q = 0; q < 3; q++) P[i * 3 + q] += M[i * 3 + q] * c;
    F[i * 4] += cl(f / 8, -0.12, 0.12);
    const w = new Map();
    for (const e of [x, y]) {
      const l = [1 - bar[e * 2] - bar[e * 2 + 1], bar[e * 2], bar[e * 2 + 1]];
      for (let q = 0; q < 3; q++)
        if (l[q] > 1e-6) w.set(tri[e * 3 + q], (w.get(tri[e * 3 + q]) || 0) + l[q] / 2);
    }
    const L = [...w].sort((p, q) => q[1] - p[1]).slice(0, 3);
    while (L.length < 3) L.push([L[0][0], 0]);
    T.set(
      L.map((e) => e[0]),
      i * 3,
    );
    B.set([L[1][1], L[2][1]], i * 2);
  }
  h.setAttribute('aTri', new THREE.BufferAttribute(T, 3));
  h.setAttribute('aBar', new THREE.BufferAttribute(B, 2));
  h.setIndex(new THREE.Uint32BufferAttribute(out, 1));
  g.dispose();
  return h;
}

// rows laid one over another round each limb. Gives stitches: place, a point of the skin near it,
// the way up (to the stitch it holds), the way aside
export async function rounds(m, geo, puff, { w, h }, rest) {
  const S = await split(m, geo, rest),
    { parts, W, Tk } = S,
    I = geo.index.array,
    A0 = geo.attributes.position.array,
    P = full(geo, puff),
    N = geo.attributes.normal.array,
    K = geo.attributes._coat.array,
    out = [];
  let p;
  for (let k = 0; k < parts; k++) {
    const mine = (i) => {
        let o = 0;
        for (let j = 0; j < parts; j++) if (j !== k) o = Math.max(o, W[i * parts + j]);
        return W[i * parts + k] - o;
      },
      tris = [];
    for (let t = 0; t < I.length; t += 3)
      if (
        (mine(I[t]) > -0.55 || mine(I[t + 1]) > -0.55 || mine(I[t + 2]) > -0.55) &&
        K[I[t] * 2 + 1] < 0.5
      )
        tris.push(t);
    if (!tris.length) continue;
    const M = patch(geo, tris, P),
      n = M.ids.length,
      D = new Float32Array(n * 3),
      start = new Float64Array(n),
      t = V(),
      nn = V();
    M.ids.forEach((i, j) => {
      t.fromArray(Tk[k], i * 3);
      start[j] = P[i * 3] * t.x + P[i * 3 + 1] * t.y + P[i * 3 + 2] * t.z;
      nn.fromArray(N, i * 3);
      t.addScaledVector(nn, -t.dot(nn));
      const l = t.length();
      t.multiplyScalar(1 / Math.max(l, 0.12)).toArray(D, j * 3);
    });
    const H = await flatten(M.P, M.E, D, start, rest, 320),
      own = Float32Array.from(M.ids, mine);
    let lo = 1e9,
      hi = -1e9,
      from = 0,
      near = 1e9;
    for (let j = 0; j < n; j++) {
      if (own[j] < 0) continue;
      lo = Math.min(lo, H[j]);
      hi = Math.max(hi, H[j]);
    }
    {
      for (let j = 0; j < n; j++) {
        const z = M.P[j * 3 + 2],
          d = Math.hypot(M.P[j * 3] - m.mid.x, M.P[j * 3 + 1] - m.mid.y) + (z < 0 ? 9 : 0);
        if (own[j] > 0 && d < near) {
          near = d;
          from = H[j];
        }
      }
      if (near > 0.15) from = (lo + hi) / 2;
    }
    const a0 = Math.ceil((lo - from) / h),
      a1 = Math.floor((hi - from) / h),
      rows = new Map();
    for (let j = a0; j <= a1; j++) rows.set(j, { pts: [], link: [], at: new Map() });
    for (const tr of tris) {
      const v = [0, 1, 2].map((e) => M.to.get(I[tr + e])),
        x = v.map((j) => (H[j] - from) / h),
        A = Math.ceil(Math.min(...x)),
        B = Math.floor(Math.max(...x));
      for (let j = Math.max(A, a0); j <= Math.min(B, a1); j++) {
        const R = rows.get(j),
          c = [];
        for (let e = 0; e < 3; e++) {
          const a = v[e],
            b = v[(e + 1) % 3],
            u = x[e] - j,
            q = x[(e + 1) % 3] - j;
          if (u >= 0 === q >= 0) continue;
          const key = a < b ? a * 1e5 + b : b * 1e5 + a;
          let id = R.at.get(key);
          if (id === undefined) {
            const f = u / (u - q);
            id = R.pts.length;
            R.at.set(key, id);
            R.pts.push({
              p: [0, 1, 2].map((s) => M.P[a * 3 + s] + (M.P[b * 3 + s] - M.P[a * 3 + s]) * f),
              r: [0, 1, 2].map(
                (s) => A0[M.ids[a] * 3 + s] + (A0[M.ids[b] * 3 + s] - A0[M.ids[a] * 3 + s]) * f,
              ),
              i: M.ids[a],
              own: own[a] + (own[b] - own[a]) * f,
            });
            R.link.push([]);
          }
          c.push(id);
        }
        if (c.length === 2) {
          R.link[c[0]].push(c[1]);
          R.link[c[1]].push(c[0]);
        }
      }
    }
    const loops = (R) => {
      const done = new Uint8Array(R.pts.length),
        L = [],
        walk = (s, shut) => {
          const X = [s];
          done[s] = 1;
          for (let i = s; ;) {
            const j = R.link[i].find((j) => !done[j]);
            if (j === undefined) break;
            done[j] = 1;
            X.push(j);
            i = j;
          }
          const c = X.map((i) => R.pts[i]);
          if (shut) c.push(c[0]);
          const len = [0];
          for (let i = 1; i < c.length; i++)
            len.push(len[i - 1] + Math.hypot(...c[i].p.map((v, q) => v - c[i - 1].p[q])));
          if (len[len.length - 1] > w * (shut ? 1.6 : 1))
            L.push({ c, len, all: len[len.length - 1], shut });
        };
      R.pts.forEach((_, i) => !done[i] && R.link[i].length < 2 && walk(i, false));
      R.pts.forEach((_, i) => !done[i] && walk(i, true));
      return L;
    };
    const place = (L, s) => {
      if (L.shut) s = ((s % L.all) + L.all) % L.all;
      else s = cl(s, 0, L.all);
      let a = 0,
        b = L.len.length - 1;
      while (b - a > 1) {
        const q = (a + b) >> 1;
        L.len[q] <= s ? (a = q) : (b = q);
      }
      const f = (s - L.len[a]) / (L.len[b] - L.len[a] || 1),
        A = L.c[a],
        B = L.c[b];
      return {
        p: A.p.map((v, q) => v + (B.p[q] - v) * f),
        r: A.r.map((v, q) => v + (B.r[q] - v) * f),
        i: A.i,
        own: A.own + (B.own - A.own) * f,
      };
    };
    // stitches of one row stand over those of the row before; where it is too tight two become one,
    // where it is loose one is added
    const row = (j, prev, turn) => {
      const L = loops(rows.get(j));
      L.forEach((q) => (q.s = []));
      if (prev)
        for (const st of prev) {
          let best = (w * 1.7) ** 2,
            hit = null;
          for (const q of L)
            for (let i = 1; i < q.c.length; i++) {
              const a = q.c[i - 1].p,
                b = q.c[i].p,
                u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
                l = u[0] ** 2 + u[1] ** 2 + u[2] ** 2 || 1e-12,
                f = cl(
                  ((st.p[0] - a[0]) * u[0] + (st.p[1] - a[1]) * u[1] + (st.p[2] - a[2]) * u[2]) / l,
                  0,
                  1,
                ),
                d =
                  (a[0] + u[0] * f - st.p[0]) ** 2 +
                  (a[1] + u[1] * f - st.p[1]) ** 2 +
                  (a[2] + u[2] * f - st.p[2]) ** 2;
              if (d < best) {
                best = d;
                hit = [q, q.len[i - 1] + (q.len[i] - q.len[i - 1]) * f];
              }
            }
          if (hit) hit[0].s.push({ s: hit[1], of: [st] });
        }
      const res = [];
      for (const q of L) {
        let s = q.s.sort((a, b) => a.s - b.s);
        const T = q.all,
          gap = (i) => (i + 1 < s.length ? s[i + 1].s - s[i].s : q.shut ? s[0].s + T - s[i].s : 9);
        if (s.length < 3) {
          const c = Math.max(3, Math.round(T / w)),
            o = s[0]?.s || 0;
          s = Array.from({ length: c }, (_, i) => ({
            s: (((o + ((i + (q.shut ? 0 : 0.5)) * T) / c) % T) + T) % T,
            of: [],
          })).sort((a, b) => a.s - b.s);
        } else
          for (let r = 0; r < 14; r++) {
            let b = -1,
              v = r > 9 ? 0.74 * w : 0.58 * w;
            if (s.length > 4) {
              for (let i = 0; i < s.length; i++) {
                const g = gap(i);
                if (g < v) {
                  v = g;
                  b = i;
                }
              }
              while (b >= 0 && s.length > 4) {
                const c = (b + 1) % s.length,
                  A = s[b],
                  B = s[c],
                  g = gap(b);
                A.s = (A.s + g / 2) % T;
                A.of.push(...B.of);
                s.splice(c, 1);
                s.sort((x, y) => x.s - y.s);
                b = -1;
                v = 0.58 * w;
                for (let i = 0; i < s.length; i++) {
                  const g = gap(i);
                  if (g < v) {
                    v = g;
                    b = i;
                  }
                }
              }
            }
            for (let i = s.length - 1; i >= 0; i--) {
              const g = gap(i);
              if (g < 9 && g > 1.5 * w) s.splice(i + 1, 0, { s: s[i].s + g / 2, of: [] });
            }
            if (q.shut) s.forEach((x) => (x.s %= T));
            s.sort((x, y) => x.s - y.s);
            const o = s.map((x) => x.s);
            s.forEach((x, i) => {
              if (!q.shut && (!i || i === s.length - 1)) return;
              const a = i ? o[i - 1] : o[s.length - 1] - T,
                b = i < s.length - 1 ? o[i + 1] : o[0] + T;
              x.s += ((a + b) / 2 - x.s) * 0.3;
            });
          }
        s.forEach((x, i) => {
          const g = cl(
              ((i ? x.s - s[i - 1].s : q.shut ? x.s - s[s.length - 1].s + T : w) +
                (i < s.length - 1 ? s[i + 1].s - x.s : q.shut ? s[0].s + T - x.s : w)) /
                2 /
                w,
              0.5,
              1.55,
            ),
            c = place(q, x.s),
            a = place(q, x.s - 0.008).p,
            b = place(q, x.s + 0.008).p,
            l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1,
            st = {
              p: c.p,
              r: c.r,
              i: c.i,
              own: c.own,
              g,
              side: [0, 1, 2].map((e) => (b[e] - a[e]) / l),
              up: null,
              turn,
              mid:
                q.shut && T < 9 * w
                  ? (q.mid ||= [0, 1, 2].map(
                      (e) => q.c.slice(1).reduce((a, o) => a + o.p[e], 0) / (q.c.length - 1),
                    ))
                  : null,
              midr:
                q.shut && T < 9 * w
                  ? (q.midr ||= [0, 1, 2].map(
                      (e) => q.c.slice(1).reduce((a, o) => a + o.r[e], 0) / (q.c.length - 1),
                    ))
                  : null,
            };
          for (const o of x.of) {
            o.kid = 1;
            if (turn > 0) {
              o.up = st.p.map((v, e) => v - o.p[e]);
              o.to = st.r;
            } else if (!st.up) {
              st.up = o.p.map((v, e) => v - st.p[e]);
              st.to = o.r;
            }
          }
          res.push(st);
        });
      }
      return res;
    };
    const done = [];
    for (const turn of [1, -1]) {
      let prev = null;
      for (let j = turn > 0 ? 0 : -1; rows.has(j); j += turn) {
        if ((p = rest())) await p;
        if (!prev && turn < 0) prev = done.first;
        const r = row(j, prev, turn);
        if (j === 0) done.first = r;
        done.push(...r);
        prev = r;
      }
    }
    // the last round is drawn together: its stitches lean to the middle, or start from it, and a
    // small knot of two stitches closes the hole that is left
    {
      const ends = new Map();
      for (const s of done) if (!s.kid && s.mid && !ends.has(s.mid)) ends.set(s.mid, s);
      for (const s of ends.values()) {
        const d = V(...s.mid).sub(t.set(...s.p)),
          e = V(...s.side);
        if (d.lengthSq() < 1e-9) continue;
        d.setLength(h);
        e.setLength(h);
        for (const [a, b] of [
          [d, e],
          [e, d],
        ])
          done.push({
            ...s,
            kid: 1,
            cap: 1,
            mid: null,
            to: null,
            p: s.mid.map((v, q) => v - a.getComponent(q) * 0.55),
            r: s.midr,
            up: a.toArray(),
            side: b.clone().normalize().toArray(),
            g: 1.05,
          });
      }
    }
    for (const s of [...done])
      if (!s.kid && s.mid) {
        const d = s.mid.map((v, e) => v - s.p[e]);
        if (s.turn > 0) s.up = d.map((v) => v * 1.15);
        else
          done.push({
            ...s,
            kid: 1,
            mid: null,
            p: s.mid.map((v, e) => v - d[e] * 0.12),
            r: s.midr.map((v, e) => v + (s.r[e] - v) * 0.12),
            up: d.map((v) => -v * 0.95),
            g: s.g * 0.8,
            cap: 1,
          });
      } else if (s.kid) s.mid = null;
    // where a bend spreads the rows, short rows go in between: one long stitch would leave the skin
    for (const s of [...done]) {
      if (!s.to || s.mid || s.cap) continue;
      const L = Math.hypot(...s.up),
        c = Math.min(5, Math.round(L / h / 1.12));
      if (L < 1.5 * h || L > 6 * h || c < 2) continue;
      const up = s.up.map((v) => v / c);
      for (let j = 1; j < c; j++)
        done.push({
          ...s,
          p: s.p.map((v, e) => v + up[e] * j),
          r: s.r.map((v, e) => v + ((s.to[e] - v) * j) / c),
          up,
        });
      s.up = up;
    }
    for (const s of done) {
      if (s.own < -0.1 || A0[s.i * 3 + 1] < 0.004) continue;
      nn.fromArray(N, s.i * 3);
      t.fromArray(Tk[k], s.i * 3);
      t.addScaledVector(nn, -t.dot(nn)).normalize();
      const u = s.up ? V(...s.up) : t.clone().multiplyScalar(h);
      if (u.length() > h * 3 || u.length() < h * (s.mid || s.cap ? 0.1 : 0.4))
        u.copy(t).multiplyScalar(h);
      const l = cl(u.length(), h * (s.mid || s.cap ? 0.55 : 0.8), h * 1.7);
      u.setLength(l);
      const q = V(...s.side);
      if (V().crossVectors(u, q).dot(nn) > 0) q.negate();
      out.push({
        p: s.r,
        at: s.p,
        i: s.i,
        up: u.toArray(),
        side: q.multiplyScalar(w * s.g).toArray(),
        g: s.g,
        thick: Math.max(1, l / h / 1.15) ** 0.6,
      });
    }
  }
  // short rows: wherever the lining would still show, one more stitch lies the way its neighbour
  // does
  const G = new Map(),
    cell = w * 1.5,
    key = (x, y, z) => (x * 73856093) ^ (y * 19349663) ^ (z * 83492791),
    put = (s) => {
      const a = [0, 1, 2].map((e) => Math.floor((s.at[e] + s.up[e] / 2) / cell)),
        k = key(...a);
      (G.get(k) || G.set(k, []).get(k)).push(s);
    };
  out.forEach(put);
  const far = (i) => {
    const x = P[i * 3],
      y = P[i * 3 + 1],
      z = P[i * 3 + 2],
      c = [x, y, z].map((v) => Math.floor(v / cell));
    let b = 9,
      hit = null;
    for (let e = 0; e < 27; e++)
      for (const s of G.get(
        key(c[0] + (e % 3) - 1, c[1] + (((e / 3) | 0) % 3) - 1, c[2] + ((e / 9) | 0) - 1),
      ) || []) {
        const u = s.up,
          l = u[0] ** 2 + u[1] ** 2 + u[2] ** 2,
          dx = x - s.at[0],
          dy = y - s.at[1],
          dz = z - s.at[2],
          f = cl((dx * u[0] + dy * u[1] + dz * u[2]) / l, 0, 1),
          ex = dx - u[0] * f,
          ey = dy - u[1] * f,
          ez = dz - u[2] * f,
          sl = Math.hypot(...s.side),
          la = (ex * s.side[0] + ey * s.side[1] + ez * s.side[2]) / sl,
          d = ex * ex + ey * ey + ez * ez - la * la + ((0.8 * la) / Math.max(1, s.g)) ** 2;
        if (d < b) {
          b = d;
          hit = s;
        }
      }
    return [Math.sqrt(b), hit];
  };
  const free = [];
  for (let i = 0; i < A0.length / 3; i++)
    if (K[i * 2] > 0.5 && K[i * 2 + 1] < 0.5 && A0[i * 3 + 1] > 0.012) free.push(i);
  const t = V(),
    nn = V();
  for (const lim of [0.7 * w, 0.45 * w])
    for (const [k, i] of free.entries()) {
      if (!(k & 255) && (p = rest())) await p;
      const [d, s] = far(i);
      if (d < lim || !s) continue;
      nn.fromArray(N, i * 3);
      t.fromArray(s.up).addScaledVector(nn, -t.dot(nn));
      if (t.lengthSq() < 1e-8) continue;
      t.setLength(h);
      const a = P.slice(i * 3, i * 3 + 3).map((v, e) => v - t.getComponent(e) / 2),
        q = V().crossVectors(nn, t).setLength(w),
        o = {
          p: Array.from(A0.slice(i * 3, i * 3 + 3)).map((v, e) => v - t.getComponent(e) / 2),
          at: Array.from(a),
          i,
          up: t.toArray(),
          side: q.toArray(),
          g: 1,
          thick: 1,
        };
      out.push(o);
      put(o);
    }
  return out;
}

// ---- clay
const hash = (x, y, z) => {
    const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
    return s - Math.floor(s);
  },
  lerp = (a, b, t) => a + (b - a) * t;
const noise = (x, y, z) => {
  const X = Math.floor(x),
    Y = Math.floor(y),
    Z = Math.floor(z),
    f = (t) => t * t * t * (t * (t * 6 - 15) + 10),
    u = f(x - X),
    v = f(y - Y),
    w = f(z - Z),
    g = (a, b, c) => hash(X + a, Y + b, Z + c);
  return lerp(
    lerp(lerp(g(0, 0, 0), g(1, 0, 0), u), lerp(g(0, 1, 0), g(1, 1, 0), u), v),
    lerp(lerp(g(0, 0, 1), g(1, 0, 1), u), lerp(g(0, 1, 1), g(1, 1, 1), u), v),
    w,
  );
};
export const MARKS = 20;
export async function pressed(m, geo, rest) {
  const { parts, W } = await split(m, geo, rest),
    P = geo.attributes.position.array,
    N = geo.attributes.normal.array,
    I = geo.index.array,
    n = P.length / 3,
    { near } = (geo.near ||= around(geo)),
    fold = new Float32Array(n),
    join = new Float32Array(n),
    gap = new Float32Array(n);
  let p;
  for (let i = 0; i < n; i++) {
    let h = 0,
      a = 0,
      b = 0;
    for (const j of near[i]) {
      const x = P[j * 3] - P[i * 3],
        y = P[j * 3 + 1] - P[i * 3 + 1],
        z = P[j * 3 + 2] - P[i * 3 + 2];
      h +=
        (2 * (x * N[i * 3] + y * N[i * 3 + 1] + z * N[i * 3 + 2])) / (x * x + y * y + z * z + 1e-9);
    }
    fold[i] = h / near[i].length;
    for (let k = 0; k < parts; k++) {
      const w = W[i * parts + k];
      if (w > a) {
        b = a;
        a = w;
      } else if (w > b) b = w;
    }
    gap[i] = a - b;
  }
  for (let k = 0; k < 2; k++) {
    const o = fold.slice();
    for (let i = 0; i < n; i++) {
      let s = o[i];
      for (const j of near[i]) s += o[j];
      fold[i] = s / (near[i].length + 1);
    }
  }
  // join: about how far the line is on which two pieces were put together
  for (let i = 0; i < n; i++) {
    let g = 0,
      c = 0;
    for (const j of near[i]) {
      const d = Math.hypot(
        P[j * 3] - P[i * 3],
        P[j * 3 + 1] - P[i * 3 + 1],
        P[j * 3 + 2] - P[i * 3 + 2],
      );
      g += Math.abs(gap[j] - gap[i]) / d;
      c++;
    }
    join[i] = Math.min(0.2, gap[i] / Math.max((1.6 * g) / c, 1e-3));
  }
  // where thumbs and tools went in: spread out, none on the face itself
  const marks = [],
    pick = Array.from({ length: n }, (_, i) => i)
      .filter((i) => P[i * 3 + 1] > 0.05 && geo.attributes._coat.array[i * 2 + 1] < 0.5)
      .sort((a, b) => hash(a, 3, 1) - hash(b, 3, 1));
  for (const i of pick) {
    if (marks.length >= MARKS) break;
    const c = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]],
      z = c[2] > 0 ? 1 : 0.5;
    if (
      fold[i] > 5 ||
      join[i] < 0.035 ||
      marks.some((q) => Math.hypot(...q.c.map((v, k) => v - c[k])) < 0.135 / z ** 0.5) ||
      (Math.hypot(c[0] - m.mid.x, c[1] - m.mid.y) < 0.135 && c[2] > 0)
    )
      continue;
    const nn = V().fromArray(N, i * 3),
      k = marks.length,
      kind = [0, 1, 3, 0, 1, 3, 1, 0, 3, 1][k % 10],
      a = (hash(i, 7, 2) - 0.5) * 1.9,
      t = V(0, 1, 0).applyAxisAngle(nn, 0);
    if (Math.abs(nn.y) > 0.9) t.set(1, 0, 0);
    t.addScaledVector(nn, -t.dot(nn)).normalize().applyAxisAngle(nn, a);
    marks.push({
      c,
      n: nn,
      t,
      b: V().crossVectors(t, nn),
      r: [0.046, 0.043, 0, 0.05][kind] * (0.88 + 0.3 * hash(i, 4, 4)),
      kind,
    });
  }
  // every edge gets a point in its middle, on the curve and not on the chord
  const mid = new Map(),
    a = [],
    b = [],
    ix = [];
  for (let i = 0; i < n; i++) {
    a.push(i);
    b.push(i);
  }
  const at = (x, y) => {
    const k = x < y ? x * 1e5 + y : y * 1e5 + x;
    let j = mid.get(k);
    if (j === undefined) {
      mid.set(k, (j = a.length));
      a.push(x);
      b.push(y);
    }
    return j;
  };
  for (let t = 0; t < I.length; t += 3) {
    const [x, y, z] = [I[t], I[t + 1], I[t + 2]],
      u = at(x, y),
      v = at(y, z),
      w = at(z, x);
    ix.push(x, u, w, u, y, v, w, v, z, u, v, w);
  }
  const c = a.length,
    g = new THREE.BufferGeometry(),
    mix = (A, s) => {
      const o = new Float32Array(c * s);
      for (let i = 0; i < c; i++)
        for (let q = 0; q < s; q++) o[i * s + q] = (A[a[i] * s + q] + A[b[i] * s + q]) / 2;
      return o;
    },
    X = mix(P, 3),
    Y = mix(N, 3),
    F = mix(geo.attributes.aPuff.array, 1),
    O = mix(fold, 1),
    D = mix(join, 1),
    H = new Float32Array(c),
    Z = new Float32Array(c * 3),
    L = new Float32Array(c);
  for (let i = 0; i < c; i++) {
    if (!(i & 255) && (p = rest())) await p;
    const o = i * 3;
    {
      const l = Math.hypot(Y[o], Y[o + 1], Y[o + 2]) || 1;
      Y[o] /= l;
      Y[o + 1] /= l;
      Y[o + 2] /= l;
    }
    if (a[i] !== b[i]) {
      let s = 0;
      for (let q = 0; q < 3; q++)
        s += (P[b[i] * 3 + q] - P[a[i] * 3 + q]) * (N[b[i] * 3 + q] - N[a[i] * 3 + q]);
      s = cl(s / 8, -0.001, 0.001);
      for (let q = 0; q < 3; q++) X[o + q] += Y[o + q] * s;
    }
    const x = X[o],
      y = X[o + 1],
      z = X[o + 2];
    let h =
      (noise(x * 9, y * 9, z * 9) - 0.5) * 0.026 +
      (noise(x * 21 + 5, y * 21, z * 21) - 0.5) * 0.011 +
      (noise(x * 47, y * 47 + 3, z * 47) - 0.5) * 0.0032;
    // flats left by fingers
    {
      const s = 11.5,
        qx = x * s,
        qy = y * s,
        qz = z * s,
        X0 = Math.floor(qx - 0.5),
        Y0 = Math.floor(qy - 0.5),
        Z0 = Math.floor(qz - 0.5);
      let top = 0,
        all = 0;
      for (let e = 0; e < 8; e++) {
        const A = X0 + (e & 1),
          B = Y0 + ((e >> 1) & 1),
          C = Z0 + ((e >> 2) & 1),
          dx = qx - A - 0.2 - 0.6 * hash(A, B, C),
          dy = qy - B - 0.2 - 0.6 * hash(B, C, A + 9),
          dz = qz - C - 0.2 - 0.6 * hash(C, A + 5, B),
          k = Math.exp(-(dx * dx + dy * dy + dz * dz) * 9);
        top +=
          k *
          ((hash(A, B + 7, C) - 0.5) * dx +
            (hash(A + 3, B, C) - 0.5) * dy +
            (hash(A, B, C + 4) - 0.5) * dz);
        all += k;
      }
      h += (top / (all + 1e-6)) * 0.026;
    }
    for (const q of marks) {
      const dx = x - q.c[0],
        dy = y - q.c[1],
        dz = z - q.c[2],
        e = dx * q.n.x + dy * q.n.y + dz * q.n.z;
      if (Math.abs(e) > q.r) continue;
      const u = (dx * q.b.x + dy * q.b.y + dz * q.b.z) / (q.r * 0.8),
        v = (dx * q.t.x + dy * q.t.y + dz * q.t.z) / q.r,
        r = Math.sqrt(u * u + v * v);
      h +=
        0.0062 *
        (-(1 - ss(0.25, 1.02, r)) +
          0.34 *
            Math.exp(-(((r - 1.12) / 0.17) ** 2)) *
            (0.6 + 0.8 * noise(x * 40, y * 40, z * 40)));
    }
    const j = D[i],
      un = noise(x * 26 + 8, y * 26, z * 26),
      k = ss(5, 15, O[i]);
    h -=
      (0.0085 * Math.exp(-((j / 0.0085) ** 2)) -
        0.004 * Math.exp(-(((j - 0.021) / 0.01) ** 2)) * un * 1.7) *
        (parts > 1 ? 1 : 0) +
      0.0085 * k * (0.6 + 0.7 * un);
    L[i] = Math.max(k * 0.8, parts > 1 ? Math.exp(-((j / 0.013) ** 2)) : 0);
    H[i] = h * F[i];
    const all = 0.046 * F[i] + H[i];
    for (let q = 0; q < 3; q++) Z[o + q] = X[o + q] + Y[o + q] * all;
  }
  const R = new Float32Array(c * 3);
  for (let t = 0; t < ix.length; t += 3) {
    const [i, j, k] = [ix[t] * 3, ix[t + 1] * 3, ix[t + 2] * 3],
      ux = Z[j] - Z[i],
      uy = Z[j + 1] - Z[i + 1],
      uz = Z[j + 2] - Z[i + 2],
      vx = Z[k] - Z[i],
      vy = Z[k + 1] - Z[i + 1],
      vz = Z[k + 2] - Z[i + 2],
      nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx;
    for (const q of [i, j, k]) {
      R[q] += nx;
      R[q + 1] += ny;
      R[q + 2] += nz;
    }
  }
  for (let i = 0; i < c * 3; i += 3) {
    const l = Math.hypot(R[i], R[i + 1], R[i + 2]) || 1;
    R[i] /= l;
    R[i + 1] /= l;
    R[i + 2] /= l;
  }
  const tri = new Float32Array(c * 3),
    bar = new Float32Array(c * 2);
  for (let i = 0; i < c; i++) {
    tri.set([a[i], b[i], b[i]], i * 3);
    bar[i * 2] = a[i] === b[i] ? 0 : 0.5;
  }
  const set = (k, v, s) => g.setAttribute(k, new THREE.BufferAttribute(v, s));
  set('position', X, 3);
  set('normal', Y, 3);
  set('_light', mix(geo.attributes._light.array, 4), 4);
  set('_coat', mix(geo.attributes._coat.array, 2), 2);
  set('aPuff', F, 1);
  set('aSoft', R, 3);
  set('aTri', tri, 3);
  set('aBar', bar, 2);
  const Cc = new Float32Array(c * 4);
  for (let i = 0; i < c; i++) Cc.set([H[i], L[i], O[i], 0], i * 4);
  set('aCloth', Cc, 4);
  g.setIndex(new THREE.Uint32BufferAttribute(ix, 1));
  g.marks = {
    at: Array.from({ length: MARKS }, (_, i) =>
      marks[i] ? new THREE.Vector4(...marks[i].c, marks[i].r) : new THREE.Vector4(0, -9, 0, 0.01),
    ),
    up: Array.from({ length: MARKS }, (_, i) =>
      marks[i]
        ? new THREE.Vector4(marks[i].t.x, marks[i].t.y, marks[i].t.z, marks[i].kind)
        : new THREE.Vector4(0, 1, 0, 0),
    ),
    nor: Array.from({ length: MARKS }, (_, i) => (marks[i] ? marks[i].n.clone() : V(0, 0, 1))),
  };
  return g;
}
