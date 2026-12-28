import { limb, tip, up, EYE } from '../../../core/limb.js';

export default {
  order: 6,
  group: 'critters',
  name: 'Octopus',
  names: { pl: 'Ośmiornica' },
  turn: 12,
  eye: [0, 0.575, 0.092],
  eyeSize: EYE,
  floor: 0.03,
  soft: 0.055,
  join: 0.335,
  laugh: { hop: 2 },
  branches: [
    limb(
      4,
      [
        [0, 0.36, 0, 0.205],
        [0, 0.5, 0, 0.262],
        [0, 0.6, 0, 0.268],
      ],
      {
        listen: [0.02, 0.04, 0],
        think: [-0.03, 0, 0],
        laugh: [0, -0.05, 0, 0.03],
      },
    ),
    ...[
      [66, 0.4, 1],
      [114, 0.4, -1],
      [2, 0.5, 1],
      [178, 0.5, -1],
      [-58, 0.42, 1],
      [-122, 0.42, -1],
    ].map(([a, l, s]) => {
      const c = Math.cos((a * Math.PI) / 180),
        d = Math.sin((a * Math.PI) / 180);
      return limb(
        3,
        [
          [c * 0.11, 0.3, d * 0.11, 0.105],
          [c * (l * 0.62), 0.125, d * (l * 0.62), 0.092],
          [c * l, 0.075, d * l, 0.074],
          [c * (l + 0.075) + 0.02 * s, 0.135, d * (l + 0.075), 0.056],
        ],
        {
          listen: [-c * 0.02, 0.02, 0],
          think: [c * 0.01, 0, 0],
          laugh: [c * 0.05, 0.03, d * 0.05],
        },
        { on: 0, hold: 1 },
      );
    }),
  ],
  moves: {
    listening: (p, t) => tip(p, 3, 0, 0.02 * up(Math.sin(t * 2))),
    thinking: (p, t) => {
      const k = up(Math.sin(t * 4.6)) * (t % 3.4 < 1.8 ? 1 : 0);
      tip(p, 3, 0, 0.09 * k);
    },
    laughing: (p, t, e) =>
      [1, 2, 3, 4].forEach((b) => tip(p, b, 0, 0.08 * e * up(Math.sin(t * 13 + b * 3.14)))),
  },
};
