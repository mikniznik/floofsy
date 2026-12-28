import { two } from '../../../core/limb.js';
import { trunk, ear, lively, cheeks, pads, PINK, EYE_SMALL } from '../../animal.js';

export default {
  order: 13,
  group: 'animals',
  name: 'Hamster',
  names: { pl: 'Chomik' },
  turn: -10,
  eye: [0, 0.565, 0.112],
  eyeSize: EYE_SMALL,
  wide: 1.28,
  short: 0.92,
  floor: 0.05,
  soft: 0.055,
  puffs: [
    ...pads(0.175, 0.435, 0.095, 0.165),
    ...pads(0.13, 0.23, 0.02, 0.205),
    ...pads(0.13, 0.075, 0.235, 0.07),
  ],
  tubes: two((s) => [
    [s * 0.27, 0.33, 0.13, 0.064],
    [s * 0.19, 0.275, 0.26, 0.058],
    [s * 0.085, 0.3, 0.315, 0.052],
  ]),
  patches: [
    ['light', 0, 0.24, 0.27, 0.19, 0.2, 0.17, 0.14],
    ['light', 0, 0.425, 0.27, 0.235, 0.098, 0.17, 0.16],
    ...two((s) => ['blush', s * 0.2, 0.795, 0.055, 0.058, 0.06, 0.06, 0.2]),
    ...cheeks(0.235, 0.475, 0.2),
  ],
  nose: { p: [0, 0.507], w: 10.4, h: 7.4, d: 5.2, color: PINK },
  branches: [
    trunk([
      [0, 0.23, 0, 0.255],
      [0, 0.36, 0, 0.275],
      [0, 0.5, 0, 0.265],
      [0, 0.56, 0, 0.235],
    ]),
    ...two((s) =>
      ear(3, s, [
        [s * 0.165, 0.7, -0.01, 0.066],
        [s * 0.19, 0.765, -0.005, 0.07],
        [s * 0.205, 0.8, 0, 0.064],
      ]),
    ),
  ],
  moves: lively({ ears: 0.7 }),
};
