import { MATERIALS } from '../parts/materials.js';
import { fineSkin } from './eyeparts.js';
import { fineGeometry, soften } from './fine.js';
import { knitGeometry } from './thread.js';
import { panels, pressed } from './cloth.js';
import { flow, finer } from './flow.js';

// The shapes a material needs on a body, worked out once and kept with it (G). near: where the skin
// must be fine, because it rises against an eye.
export async function skins(id, m, geo, G, near, rest) {
  const d = MATERIALS[id],
    keep = async (k, make) => {
      if (!G[k]) {
        const g = await make();
        G[k] ||= g;
      }
    },
    raise = async (g) => {
      if (!near || !d.hold) return g;
      const f = await fineSkin(g, near, rest);
      f.marks = g.marks;
      return f;
    };
  if (!d.shell) return;
  soften(geo, G.thick);
  if (d.shell === 'glass') {
    await flow(geo, G, d.puff, rest);
    finer(geo, G);
    return;
  }
  if (d.shell === 'cord') await keep('cord', async () => raise(await panels(m, geo, d.puff, rest)));
  else if (d.shell === 'clay') await keep('clay', async () => raise(await pressed(m, geo, rest)));
  else if (d.hold) await keep('foil', async () => raise(fineGeometry(geo)));
  else await keep('fine', async () => fineGeometry(geo));
  if (d.knit) await keep('knit', () => knitGeometry(m, geo, rest));
}
// the name the skin of a material is kept under
export const skinOf = (d) =>
  ({ cord: 'cord', clay: 'clay', glass: 'glass' })[d.shell] || (d.hold ? 'foil' : 'fine');
