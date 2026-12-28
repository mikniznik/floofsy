import { limb, up, EYE } from '../../../core/limb.js';

export default {
  order: 7,
  group: 'critters',
  name: 'Walker',
  names: { pl: 'Piechur' },
  turn: -16,
  eye: [0, 0.775, 0.088],
  eyeSize: EYE,
  floor: 0.025,
  soft: 0.06,
  join: 0.43,
  tall: 1.075,
  laugh: { hop: 1.4, back: 0.8 },
  branches: [
    limb(
      4,
      [
        [0, 0.665, 0, 0.235],
        [0, 0.735, 0, 0.25],
        [0, 0.8, 0, 0.24],
      ],
      {
        listen: [0.03, 0.03, 0],
        think: [-0.035, -0.01, 0],
        laugh: [0, -0.05, 0, 0.025],
      },
    ),
    ...[-1, 1].map((s) =>
      limb(
        5,
        [
          [s * 0.115, 0.5, 0, 0.076],
          [s * 0.155, 0.3, 0.015, 0.062],
          [s * 0.165, 0.1, 0, 0.068],
          [s * 0.185, 0.07, 0.09, 0.082],
          [s * 0.2, 0.068, 0.13, 0.076],
        ],
        {},
        { on: 0, hold: 1 },
      ),
    ),
  ],
  moves: {
    thinking: (p, t) => {
      const k = up(Math.sin(t * 5.2)) * (t % 3.4 < 1.8 ? 1 : 0);
      p[2][4][1] += 0.06 * k;
      p[2][3][1] += 0.03 * k;
    },
    laughing: (p, t, e) => {
      const a = up(Math.sin(t * 13)) * e,
        b = up(-Math.sin(t * 13)) * e;
      for (const [i, k] of [
        [1, a],
        [2, b],
      ]) {
        p[i][4][1] += 0.07 * k;
        p[i][3][1] += 0.06 * k;
        p[i][2][1] += 0.05 * k;
        p[i][1][1] += 0.02 * k;
      }
    },
  },
};
