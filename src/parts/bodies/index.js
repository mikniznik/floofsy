// Every folder here is a body: index.js says how it is built and moves, body.bin is its skin,
// icon.svg its drawing in the drawer, poster.webp the picture shown when there is no 3D.
// A new folder is picked up by itself. See docs/bodies.md.
import { withBend } from '../../core/limb.js';

const all = (files) =>
  Object.fromEntries(Object.entries(files).map(([path, v]) => [path.split('/')[1], v]));
const index = all(import.meta.glob('./*/index.js', { eager: true, import: 'default' })),
  files = all(import.meta.glob('./*/body.bin', { eager: true, import: 'default', query: '?url' })),
  icons = all(import.meta.glob('./*/icon.svg', { eager: true, import: 'default', query: '?raw' })),
  posters = all(
    import.meta.glob('./*/poster.webp', { eager: true, import: 'default', query: '?url' }),
  );

export const BODIES = Object.fromEntries(
  Object.entries(index)
    .sort(([, a], [, b]) => a.order - b.order)
    .map(([id, body]) => [
      id,
      { ...withBend(body), file: files[id], icon: icons[id], poster: posters[id] },
    ]),
);
