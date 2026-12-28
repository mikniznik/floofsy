import { limb, tip, up, EYE } from '../../../core/limb.js';

export default {
  order: 4,
  group: 'critters',
  name: 'Bunny',
  names: { pl: 'Zajączek' },
  turn: 14,
  eye: [0, 0.505, 0.082],
  eyeSize: EYE,
  floor: 0.045,
  soft: 0.06,
  laugh: { press: 1.2 },
  branches: [
    limb(
      6,
      [
        [0, 0.17, 0, 0.27],
        [0, 0.33, 0, 0.275],
        [0, 0.5, 0, 0.245],
      ],
      {
        listen: [0.02, 0.03, 0],
        think: [-0.03, -0.005, 0],
        laugh: [0, -0.035, 0, 0.03],
      },
    ),
    limb(
      5,
      [
        [-0.135, 0.6, -0.03, 0.085],
        [-0.18, 0.78, -0.04, 0.088],
        [-0.205, 0.93, -0.04, 0.092],
        [-0.215, 1.07, -0.03, 0.075],
      ],
      {
        listen: [0.05, 0.02, 0.03],
        think: [-0.03, -0.01, 0],
        laugh: [-0.1, -0.05, -0.02],
      },
      { on: 0 },
    ),
    limb(
      6,
      [
        [0.135, 0.6, -0.03, 0.085],
        [0.185, 0.78, -0.04, 0.088],
        [0.255, 0.925, -0.02, 0.092],
        [0.385, 0.925, 0.02, 0.088],
        [0.435, 0.8, 0.05, 0.072],
      ],
      {
        listen: [-0.03, 0.13, 0],
        think: [0.02, -0.05, 0.02],
        laugh: [0.05, 0.05, 0],
      },
      { on: 0 },
    ),
  ],
  moves: {
    resting: (p, t) => {
      const k = t % 5.5 > 5.1 ? Math.sin(((t % 5.5) - 5.1) * 23) : 0;
      tip(p, 1, 0.035 * k, 0);
    },
    listening: (p, t) => {
      tip(p, 1, 0.02 * Math.sin(t * 2.2), 0);
      tip(p, 2, 0, 0.025 * Math.sin(t * 2.2 + 1));
    },
    thinking: (p, t) => {
      const k = up(Math.sin(t * 4.6)) * (t % 3.4 < 1.7 ? 1 : 0);
      tip(p, 2, 0.01 * k, 0.07 * k);
    },
    laughing: (p, t, e) => {
      const k = Math.sin(t * 25) * e;
      tip(p, 1, 0.055 * k, 0);
      tip(p, 2, 0.03 * k, 0.06 * k);
    },
  },
};
