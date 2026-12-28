import { limb, leg, tip, foot, two, up, EYE } from '../../../core/limb.js';

export default {
  order: 22,
  group: 'things',
  name: 'Alarm clock',
  names: { pl: 'Budzik' },
  turn: 13,
  eye: [0, 0.505, 0.094],
  eyeSize: EYE,
  floor: 0.025,
  soft: 0.035,
  room: [0.08, 0.13],
  laugh: { shake: 1.4, hop: 1.8 },
  plates: [
    {
      pts: Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * Math.PI * 2;
        return [0.345 * Math.sin(a), 0.475 + 0.335 * Math.cos(a)];
      }),
      fat: 0.55,
      max: 0.175,
    },
  ],
  domes: [
    { p: [-0.295, 0.865, 0], up: [-0.62, 1, 0], r: 0.165, h: 0.135, low: 0.014 },
    { p: [0.305, 0.885, 0], up: [0.62, 1, 0], r: 0.165, h: 0.135, low: 0.014 },
  ],
  branches: [
    limb(
      3,
      [
        [0, 0.34, 0, 0.3],
        [0, 0.48, 0, 0.31],
        [0, 0.6, 0, 0.3],
      ],
      {
        listen: [0.02, 0.035, 0],
        think: [-0.03, 0, 0],
        laugh: [0, -0.035, 0, 0.02],
      },
      { ghost: 1, flat: 'up' },
    ),
    limb(
      4,
      [
        [-0.2, 0.74, 0, 0.05],
        [-0.255, 0.825, 0, 0.048],
        [-0.292, 0.885, 0, 0.046],
        [-0.325, 0.935, 0, 0.12],
      ],
      {
        listen: [-0.04, 0.05, 0],
        think: [0.02, -0.01, 0],
        laugh: [-0.03, 0.02, 0],
      },
      { on: 0 },
    ),
    limb(
      4,
      [
        [0.2, 0.74, 0, 0.05],
        [0.262, 0.83, 0, 0.048],
        [0.302, 0.905, 0, 0.046],
        [0.335, 0.955, 0, 0.12],
      ],
      {
        listen: [0.04, 0.05, 0],
        think: [0.02, -0.02, 0],
        laugh: [0.03, 0.02, 0],
      },
      { on: 0 },
    ),
    limb(
      4,
      [
        [0, 0.78, 0, 0.046],
        [0.002, 0.9, 0, 0.04],
        [0.005, 0.985, 0, 0.044],
        [0.005, 1.04, 0, 0.074],
      ],
      {
        listen: [0.01, 0.03, 0],
        think: [-0.06, -0.01, 0],
        laugh: [0, 0.02, 0],
      },
      { on: 0 },
    ),
    ...two((s) =>
      leg(4, [
        [s * 0.185, 0.22, 0, 0.088],
        [s * 0.265, 0.135, 0.02, 0.07],
        [s * 0.325, 0.078, 0.05, 0.07],
        [s * 0.355, 0.07, 0.09, 0.07],
      ]),
    ),
  ],
  moves: {
    resting: (p, t) => {
      const q = (t % 2) - 1,
        k = Math.sign(q) * Math.min(1, (1 - Math.abs(q)) * 9, Math.abs(q) * 9);
      tip(p, 3, 0.032 * k, 0);
    },
    listening: (p, t) => {
      tip(p, 1, -0.012 * Math.sin(t * 2), 0.012 * Math.sin(t * 2));
      tip(p, 2, 0.012 * Math.sin(t * 2), 0.012 * Math.sin(t * 2));
    },
    thinking: (p, t) => tip(p, 3, 0.06 * Math.sin(t * 1.6), -0.012 * Math.abs(Math.sin(t * 1.6))),
    laughing: (p, t, e) => {
      const k = Math.sin(t * 31) * e;
      tip(p, 3, 0.1 * k, -0.015 * e);
      tip(p, 1, -0.03 * up(-k), 0.03 * up(-k));
      tip(p, 2, 0.03 * up(k), 0.03 * up(k));
      foot(p, 4, 0.06 * up(Math.sin(t * 13)) * e);
      foot(p, 5, 0.06 * up(-Math.sin(t * 13)) * e);
    },
  },
};
