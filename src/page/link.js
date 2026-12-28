// The creature in the address, after #. It is written in names, so a link can be read and changed
// by hand: #v=1&shape=cat&material=fur-long&color=apricot&eyes=oval&lamp=pink
// What a link does not say, or says wrong, is as in the opening creature.
import { BODIES } from '../parts/bodies/index.js';
import { COLORS } from '../parts/colors.js';
import { EYES, EYE_COLORS } from '../parts/eyes.js';
import { LAMPS } from '../parts/lamps.js';
import { OPENING } from '../core/state.js';
import { PICKS, pickOf } from './options.js';

const VERSION = '1';
const word = (name) => name.toLowerCase().replace(/\W+/g, '-'),
  named = (list, name) => list.find((c) => word(c.name) === name)?.color,
  nameOf = (list, color) => word(list.find((c) => c.color === color)?.name || ''),
  known = (table, id) => (Object.hasOwn(table, id) ? id : undefined);

export function toLink(s) {
  const q = new URLSearchParams({
    v: VERSION,
    shape: s.shape,
    material: pickOf(s),
    color: nameOf(COLORS, s.color),
    eyes: s.eyes,
  });
  if (s.eyeColor) q.set('eyecolor', nameOf(EYE_COLORS, s.eyeColor));
  if (s.lamp) q.set('lamp', s.lampColor);
  return '#' + q;
}
// null: there is no creature in it
export function fromLink(hash) {
  const q = new URLSearchParams(hash.slice(1).toLowerCase());
  if (q.get('v') !== VERSION) return null;
  const get = (key) => q.get(key) || '',
    { material, length } = PICKS[known(PICKS, get('material')) || pickOf(OPENING)],
    lamp = known(LAMPS, get('lamp'));
  return {
    shape: known(BODIES, get('shape')) || OPENING.shape,
    material,
    length: length || OPENING.length,
    color: named(COLORS, get('color')) || OPENING.color,
    eyes: known(EYES, get('eyes')) || OPENING.eyes,
    eyeColor: named(EYE_COLORS, get('eyecolor')) || null,
    lamp: !!lamp,
    lampColor: lamp || OPENING.lampColor,
  };
}
