// What the animals have in common. An animal is a body like the others, with three more fields:
//   patches  [kind, x, y, z, rx, ry, rz, soft]: a ball of another colour in the resting body.
//            Kinds: light, dark, blush, beak, deep (the coat's own colour, darker). Later ones lie
// on top
//   nose     { p: [x, y], w, h, d, color, pill, flat }, sizes in hundredths of the head.
//            It sits in the coat as an eye does: hair, thread and clay make room for it
//   bumps    [x, y, z, r]: the eyes sit on two balls, as on the frog
import { limb, tip, two, up } from '../core/limb.js';

export const EYE_SMALL = [0.04, 0.05, 0.026];
export const PINK = '#f2678f';
export const INK = '#0b090d';

export const trunk = (rest) =>
  limb(5, rest, {
    listen: [0.022, 0.03, 0],
    think: [-0.035, -0.005, 0],
    laugh: [0, -0.04, 0, 0.03],
  });
// s: -1 the left one, 1 the right one. more: other ends for some moods
export const ear = (n, s, rest, more = {}) =>
  limb(
    n,
    rest,
    {
      listen: [-s * 0.012, 0.035, 0.02],
      think: [s * 0.02, -0.01, 0],
      laugh: [s * 0.035, -0.02, -0.01],
      ...more,
    },
    { on: 0 },
  );
export const pads = (x, y, z, r) => two((s) => [s * x, y, z, r]);
export const cheeks = (x, y, z) => two((s) => ['blush', s * x, y, z, 0.05, 0.036, 0.09, 0.5]);

// a short twitch once in a while
const blip = (t, every, at, length) => {
  t = (t % every) - at;
  return t > 0 && t < length ? Math.sin((t / length) * Math.PI) ** 2 : 0;
};
// Limbs 1 and 2 are the ears and answer in every mood. ears: how much.
// tail, arms: the number of that limb, if there is one
export const lively = ({ ears = 1, tail = 0, arms = 0 }) => ({
  resting: (p, t) => {
    const left = blip(t, 5.2, 3.9, 0.22),
      right = blip(t, 5.2, 4.2, 0.2) + blip(t, 5.2, 4.45, 0.2);
    tip(p, 1, -0.03 * ears * left, -0.01 * left);
    tip(p, 2, 0.03 * ears * right, 0);
    if (tail) tip(p, tail, 0.035 * Math.sin(t * 1.1), 0.012 * Math.sin(t * 2.2));
  },
  listening: (p, t) => {
    tip(p, 1, 0.012 * ears * Math.sin(t * 2.1), 0.012 * ears);
    tip(p, 2, 0.012 * ears * Math.sin(t * 2.1 + 0.8), 0.012 * ears);
    if (tail) tip(p, tail, 0.05 * Math.sin(t * 2.6), 0.02);
  },
  thinking: (p, t) => {
    const k = up(Math.sin(t * 4.4)) * (t % 3.4 < 1.5 ? 1 : 0);
    tip(p, 2, 0.03 * ears * k, -0.05 * ears * k, 0.03 * k);
    if (tail) tip(p, tail, 0.06 * Math.sin(t * 1.6), 0);
    if (arms) tip(p, arms + 1, -0.05, 0.16, 0.06);
  },
  laughing: (p, t, e) => {
    const k = Math.sin(t * 25) * e;
    tip(p, 1, -0.03 * ears * e, 0.04 * ears * k);
    tip(p, 2, 0.03 * ears * e, 0.04 * ears * k);
    if (tail) tip(p, tail, 0.09 * Math.sin(t * 16) * e, 0);
    if (arms) {
      tip(p, arms, 0, 0.05 * e + 0.05 * k);
      tip(p, arms + 1, 0, 0.05 * e - 0.05 * k);
    }
  },
});
