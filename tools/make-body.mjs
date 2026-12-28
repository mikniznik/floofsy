// node tools/make-body.mjs cat dog : makes body.bin of these bodies from their index.js. Without a
// name it makes all of them. See docs/bodies.md.
import { readdirSync, writeFileSync } from 'node:fs';
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { pack } from '../src/core/pack.js';
import { along, clamp, shapeOf, smax } from './body/shapes.mjs';
import { meshOf, slopeOf } from './body/mesh.mjs';

const FOLDER = new URL('../src/parts/bodies/', import.meta.url),
  FLOOR = 0.004,
  CELL = 0.0165;

// ---- the ribbed cuff of the mitten, a second coat over the first
const RIBS = 26;
function cuff() {
  const around = RIBS * 9,
    outline = along(
      [
        [0.012, 0.262],
        [0.004, 0.285],
        [0.02, 0.312],
        [0.06, 0.325],
        [0.12, 0.325],
        [0.165, 0.318],
        [0.19, 0.3],
        [0.198, 0.27],
      ],
      20,
    ),
    P = [],
    I = [],
    length = [];
  outline.forEach(([y, r], i) => {
    for (let j = 0; j < around; j++) {
      const a = (j / around) * Math.PI * 2,
        rib = Math.abs(Math.cos((a * RIBS) / 2)) ** 0.7,
        q = r - 0.017 * (1 - rib) * clamp((r - 0.25) / 0.05, 0, 1);
      P.push(q * Math.cos(a), y, (q * Math.sin(a)) / 1.2);
      length.push(i < 2 ? 0 : 0.2 + 0.28 * rib);
      if (i === outline.length - 1) continue;
      const u = i * around + j,
        v = i * around + ((j + 1) % around);
      I.push(u, u + around, v, v, u + around, v + around);
    }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(P, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return { P, I, N: [...g.attributes.normal.array], length };
}

// ---- light: how much open sky every root sees and from where, by walking away from the skin. The
// table gives a little light back
const RAYS = Array.from({ length: 96 }, (_, k) => {
  const y = 1 - (2 * (k + 0.5)) / 96,
    q = Math.sqrt(1 - y * y),
    a = k * 2.399963;
  return [Math.cos(a) * q, y, Math.sin(a) * q];
});
function skyAt(solid, p, n) {
  const from = p.map((v, q) => v + n[q] * 0.012),
    way = [0, 0, 0];
  let seen = 0,
    all = 0;
  for (const d of RAYS) {
    const w = d[0] * n[0] + d[1] * n[1] + d[2] * n[2];
    if (w <= 0) continue;
    all += w;
    let t = 0.02,
      open = 1;
    for (let s = 0; s < 22 && t < 0.9; s++) {
      const h = solid(from[0] + d[0] * t, from[1] + d[1] * t, from[2] + d[2] * t);
      if (h < 0.002) {
        open = 0;
        break;
      }
      t += Math.max(h, 0.008);
    }
    if (d[1] < 0) open *= 0.1 + 0.75 * clamp(p[1] / 0.3, 0, 1);
    seen += open * w;
    for (let q = 0; q < 3; q++) way[q] += d[q] * open * w;
  }
  const l = Math.hypot(...way) || 1;
  return [...way.map((v) => v / l), seen / all];
}

async function make(id) {
  const { default: body } = await import(new URL(`${id}/index.js`, FOLDER)),
    form = shapeOf(body),
    shape = (x, y, z) => smax(form(x, y, z), FLOOR - y, body.floor), // it stands flat
    slope = slopeOf(shape);
  let { P, I } = meshOf(shape, CELL),
    solid = shape;
  const N = [],
    coat = []; // length of the hair, 1 where the skin is knitted
  for (let i = 0; i < P.length; i += 3) {
    const y = P[i + 1],
      bare = body.cuff ? clamp((y - 0.15) / 0.05, 0, 1) : 1;
    N.push(...slope(P[i], y, P[i + 2]));
    coat.push(clamp((y - FLOOR) / 0.014, 0, 1) * bare, 0);
  }
  if (body.cuff) {
    const c = cuff(),
      first = P.length / 3;
    P = P.concat(c.P);
    I = I.concat(c.I.map((i) => i + first));
    N.push(...c.N);
    c.length.forEach((l) => coat.push(l, 1));
    solid = (x, y, z) =>
      Math.min(
        shape(x, y, z),
        Math.max(Math.hypot(x, z * 1.2) - 0.312, y - 0.195, FLOOR - 0.001 - y),
      );
  }
  const n = P.length / 3,
    light = new Float32Array(n * 4);
  if (n > 65535) throw new Error(`${id}: more than 65535 points`);
  for (let i = 0; i < n; i++) {
    const sky = skyAt(solid, P.slice(i * 3, i * 3 + 3), N.slice(i * 3, i * 3 + 3));
    if (coat[i * 2 + 1]) sky[3] *= 0.35 + 0.65 * clamp((coat[i * 2] - 0.2) / 0.22, 0, 1);
    light.set(sky, i * 4);
  }
  // where the eyes stand: from the front, straight on until the skin
  const [x0, y0, gap] = body.eye,
    eyes = [-1, 1].map((s) => {
      const x = x0 + s * gap;
      let z = 0.5;
      for (let i = 0; i < 140; i++) z -= shape(x, y0, z) * 0.6;
      return { p: [x, y0, z], n: slope(x, y0, z) };
    });
  const bytes = pack(
    {
      position: new Float32Array(P),
      normal: new Float32Array(N),
      _light: light,
      _coat: new Float32Array(coat),
    },
    new Uint16Array(I),
    { eyes },
  );
  writeFileSync(new URL(`${id}/body.bin`, FOLDER), bytes);
  console.log(`${id}: ${n} points, ${I.length / 3} triangles, ${bytes.length >> 10} KB`);
}

const all = readdirSync(FOLDER, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name),
  asked = process.argv.slice(2);
for (const id of asked) if (!all.includes(id)) throw new Error(`no folder src/parts/bodies/${id}`);
for (const id of asked.length ? asked : all) await make(id);
