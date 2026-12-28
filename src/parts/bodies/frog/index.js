import { tip, two } from '../../../core/limb.js';
import { trunk, pads, EYE_SMALL } from '../../animal.js';

export default {
  order: 12,
  group: 'animals',
  name: 'Frog',
  names: { pl: 'Żaba' },
  turn: 12,
  eye: [0, 0.66, 0.165],
  eyeSize: EYE_SMALL,
  wide: 1.12,
  bumps: [0.165, 0.635, 0.045, 0.118],
  short: 0.92,
  floor: 0.05,
  soft: 0.06,
  puffs: [
    ...pads(0.165, 0.27, 0.0, 0.215),
    ...pads(0.13, 0.43, 0.03, 0.185),
    ...pads(0.165, 0.635, 0.045, 0.118),
    ...pads(0.41, 0.062, 0.2, 0.058),
    ...pads(0.33, 0.062, 0.27, 0.055),
  ],
  tubes: [
    ...two((s) => [
      [s * 0.3, 0.15, -0.04, 0.13],
      [s * 0.42, 0.125, 0.05, 0.095],
      [s * 0.37, 0.068, 0.22, 0.058],
    ]),
    ...two((s) => [
      [s * 0.17, 0.24, 0.19, 0.068],
      [s * 0.15, 0.1, 0.27, 0.06],
      [s * 0.155, 0.058, 0.32, 0.056],
    ]),
  ],
  patches: [
    ['light', 0, 0.25, 0.28, 0.215, 0.2, 0.2, 0.14],
    ...two((s) => ['blush', s * 0.235, 0.43, 0.2, 0.052, 0.036, 0.1, 0.5]),
    ...two((s) => ['deep', s * 0.1, 0.56, -0.1, 0.05, 0.05, 0.1, 0.3]),
  ],
  branches: [
    trunk([
      [0, 0.19, 0, 0.22],
      [0, 0.29, 0, 0.25],
      [0, 0.4, 0, 0.235],
      [0, 0.47, 0, 0.19],
    ]),
  ],
  moves: {
    resting: (p, t) => p[0].forEach((v) => (v[3] *= 1 + 0.012 * Math.sin(t * 2.4))),
    listening: (p, t) => p[0].forEach((v) => (v[3] *= 1 + 0.015 * Math.sin(t * 3))),
    thinking: (p, t) => tip(p, 0, 0.02 * Math.sin(t * 1.5), 0),
    laughing: (p, t, e) => {
      p[0][1][3] *= 1 + 0.05 * e * Math.sin(t * 25);
      tip(p, 0, 0, 0.02 * e * Math.sin(t * 25));
    },
  },
};
