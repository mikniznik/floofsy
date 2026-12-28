import { limb, tip, EYE } from '../../../core/limb.js';

export default {
  order: 3,
  group: 'critters',
  name: 'Cactus',
  names: { pl: 'Kaktus' },
  turn: -10,
  eye: [0, 0.7, 0.088],
  eyeSize: EYE,
  floor: 0.045,
  soft: 0.07,
  laugh: { press: 0.7, shake: 0.7 },
  branches: [
    limb(
      6,
      [
        [0, 0.11, 0, 0.205],
        [0, 0.36, 0, 0.215],
        [0, 0.62, 0, 0.215],
        [0, 0.79, 0, 0.2],
      ],
      {
        listen: [0.035, 0.035, 0],
        think: [-0.035, -0.005, 0],
        laugh: [0.01, -0.03, 0, 0.03],
      },
    ),
    limb(
      5,
      [
        [-0.1, 0.335, 0, 0.098],
        [-0.33, 0.345, 0, 0.094],
        [-0.455, 0.43, 0, 0.092],
        [-0.475, 0.62, 0, 0.088],
      ],
      {
        listen: [0.05, 0.06, 0],
        think: [0.1, 0.03, 0.1],
        laugh: [-0.05, 0.05, 0],
      },
      { on: 0 },
    ),
    limb(
      5,
      [
        [0.1, 0.235, 0, 0.092],
        [0.31, 0.24, 0, 0.088],
        [0.42, 0.31, 0, 0.086],
        [0.44, 0.455, 0, 0.082],
      ],
      {
        listen: [0.02, 0.09, 0],
        think: [-0.01, -0.03, 0],
        laugh: [0.06, 0.05, 0],
      },
      { on: 0 },
    ),
  ],
  moves: {
    listening: (p, t) => tip(p, 1, 0.012 * Math.sin(t * 2), 0.01 * Math.sin(t * 2)),
    thinking: (p, t) => tip(p, 2, 0.02 * Math.sin(t * 2.6), 0.03 * Math.sin(t * 2.6)),
    laughing: (p, t, e) => {
      const k = Math.sin(t * 25) * e;
      tip(p, 1, 0.06 * k, 0.03 * k);
      tip(p, 2, 0.06 * k, -0.03 * k);
    },
  },
};
