// The dice: chance picks, taste says no. Eyes that can be seen, and a new body in every throw.
import { BODIES } from '../parts/bodies/index.js';
import { COLORS } from '../parts/colors.js';
import { EYES, EYE_COLORS } from '../parts/eyes.js';

const MATERIAL = {
  fur: 5,
  curls: 2.2,
  knit: 1.8,
  cord: 1.6,
  foil: 1.4,
  clay: 1.4,
  glass: 1.8,
  clear: 1.2,
};
const LENGTH = { short: 2, long: 4, shaggy: 1.4 };
const MOOD = { laughing: 3, thinking: 2, listening: 2, resting: 1 };

const pick = (list) => list[Math.floor(Math.random() * list.length)],
  odds = (o) => {
    let n = Math.random() * Object.values(o).reduce((a, b) => a + b, 0);
    for (const k in o) if ((n -= o[k]) <= 0) return k;
    return Object.keys(o)[0];
  },
  rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)),
  light = (c) => rgb(c).reduce((a, v, i) => a + (v / 255) * [0.3, 0.59, 0.11][i], 0),
  apart = (a, b) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));

// not: the bodies that stand there already
export function throwDice(...not) {
  const shape = pick(Object.keys(BODIES).filter((id) => !not.includes(id))),
    { color } = pick(COLORS),
    material = odds(MATERIAL),
    length = odds(LENGTH),
    dark = light(color) < 0.33,
    deep = material === 'fur' && length === 'shaggy',
    eyes = pick(
      Object.keys(EYES).filter(
        (e) => !(dark && !['wide', 'single'].includes(e)) && !(deep && e === 'bead'),
      ),
    ),
    // sometimes coloured eyes, never the coat's own colour
    eyeColor =
      Math.random() < 0.4
        ? (pick(EYE_COLORS.filter((c) => apart(c.color, color) > 150))?.color ?? null)
        : null;
  return { shape, material, length, color, eyes, eyeColor };
}
export function throwMood(now, eyes) {
  return odds(
    Object.fromEntries(
      Object.entries(MOOD).filter(([m]) => m !== now && !(m === 'laughing' && eyes === 'wide')),
    ),
  );
}
