// body.bin: positions in 16 bits a number, normals folded on an octahedron, light and coat in 8
// bits, triangles as they are. tools/make-body.mjs writes it.
import * as THREE from 'three';
const f = (v) => (v >= 0 ? 1 : -1);
// a: { position, normal, _light, _coat } as Float32Array
export function pack(a, index, meta) {
  const n = a.position.length / 3,
    lo = [9, 9, 9],
    hi = [-9, -9, -9];
  for (let i = 0; i < n * 3; i++) {
    lo[i % 3] = Math.min(lo[i % 3], a.position[i]);
    hi[i % 3] = Math.max(hi[i % 3], a.position[i]);
  }
  const span = hi.map((v, i) => v - lo[i]),
    head = new TextEncoder().encode(JSON.stringify({ n, t: index.length, lo, span, meta })),
    pad = (4 - (head.length % 4)) % 4,
    out = new Uint8Array(4 + head.length + pad + n * 16 + index.length * 2),
    b = 4 + head.length + pad;
  new DataView(out.buffer).setUint32(0, head.length, true);
  out.set(head, 4);
  const P = new Uint16Array(out.buffer, b, n * 3),
    N = new Int16Array(out.buffer, b + n * 6, n * 2),
    L = new Int8Array(out.buffer, b + n * 10, n * 4),
    K = new Uint8Array(out.buffer, b + n * 14, n * 2),
    I = new Uint16Array(out.buffer, b + n * 16, index.length);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++)
      P[i * 3 + k] = Math.round(((a.position[i * 3 + k] - lo[k]) / span[k]) * 65535);
    let [x, y, z] = a.normal.subarray(i * 3, i * 3 + 3),
      s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
    x /= s;
    y /= s;
    if (z < 0) [x, y] = [(1 - Math.abs(y)) * f(x), (1 - Math.abs(x)) * f(y)];
    N[i * 2] = Math.round(x * 32767);
    N[i * 2 + 1] = Math.round(y * 32767);
    for (let k = 0; k < 4; k++)
      L[i * 4 + k] = Math.round(Math.max(-1, Math.min(1, a._light[i * 4 + k])) * 127);
    for (let k = 0; k < 2; k++)
      K[i * 2 + k] = Math.round(Math.max(0, Math.min(1, a._coat[i * 2 + k])) * 255);
  }
  I.set(index);
  return out;
}
// is it really a body, to the last byte? The sign-in page of a public network is a good answer too
export const whole = (buf) => {
  try {
    const len = new DataView(buf).getUint32(0, true),
      { n, t } = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len)));
    return buf.byteLength === 4 + len + ((4 - (len % 4)) % 4) + n * 16 + t * 2;
  } catch {
    return false;
  }
};
export function unpack(buf) {
  const len = new DataView(buf).getUint32(0, true),
    { n, t, lo, span, meta } = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))),
    b = 4 + len + ((4 - (len % 4)) % 4),
    P = new Uint16Array(buf, b, n * 3),
    N = new Int16Array(buf, b + n * 6, n * 2),
    L = new Int8Array(buf, b + n * 10, n * 4),
    K = new Uint8Array(buf, b + n * 14, n * 2);
  const p = Float32Array.from(P, (v, i) => lo[i % 3] + (v / 65535) * span[i % 3]),
    q = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    let x = N[i * 2] / 32767,
      y = N[i * 2 + 1] / 32767,
      z = 1 - Math.abs(x) - Math.abs(y);
    if (z < 0) [x, y] = [(1 - Math.abs(y)) * f(x), (1 - Math.abs(x)) * f(y)];
    const s = Math.hypot(x, y, z) || 1;
    q[i * 3] = x / s;
    q[i * 3 + 1] = y / s;
    q[i * 3 + 2] = z / s;
  }
  const geo = new THREE.BufferGeometry(),
    set = (k, a, s) => geo.setAttribute(k, new THREE.BufferAttribute(a, s));
  set('position', p, 3);
  set('normal', q, 3);
  set(
    '_light',
    Float32Array.from(L, (v) => v / 127),
    4,
  );
  set(
    '_coat',
    Float32Array.from(K, (v) => v / 255),
    2,
  );
  geo.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, b + n * 16, t).slice(), 1));
  return { geo, meta };
}
