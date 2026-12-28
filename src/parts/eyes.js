// The eyes to pick from. Each kind is a drawing: draw(t) says where the eyes stand at this moment.
//
// Units: 1 is 1 % of the head's width; 0,0 is the middle between the eyes, y up.
//   x, y centre · w, h size · d how far it stands out
//   pill 0 ellipse, 1 capsule · flat 2 ball .. 5 coin · bend an arc · r lean in degrees
//   up, low  edges of the two lids, in degrees over the front of the ball: 90 open, -90 open
//   px, py, ps  the pupil · tilt, spin  of a button
// t: st mood, T seconds in it, gx, gy gaze -1..1, lid 0..1, arc 0..1 smile, size, gap and
// eyeSize of the body, calm 0 when the person asked for less motion.
const mix = (a, b, k) => a + (b - a) * k,
  pair = (f) => [f(-1, 0), f(1, 1)];

const hop = (T, i) => {
  const p = (T - i * 0.15) % 0.9;
  return p > 0 && p < 0.34 ? Math.sin((p / 0.34) * Math.PI) : 0;
};
// a smile without lids: the eye becomes an arc
const smile = (p, k, w, h, bend) => {
  p.w = mix(p.w, w, k);
  p.h = mix(p.h, h, k);
  p.pill = mix(0, 1, k);
  p.bend = bend * k;
  p.flat = mix(2, 2.6, k);
  return p;
};
// a smile with lids: the ball is squeezed from below into a soft arch. A squint would look tired
const glad = (p, k, h, bend) => {
  p.w *= 1 + 0.06 * k;
  p.h *= 1 - (1 - h) * k;
  p.bend = bend * k;
  p.py = (p.py || 0) * (1 - k);
  return p;
};
// two ways to blink
const squash = (w, h) => (p, b) => {
  b *= 1 - Math.min(1, (p.bend || 0) / 4);
  p.w = mix(p.w, w, b);
  p.h = mix(p.h, h, b);
  p.pill = mix(p.pill || 0, 1, b);
  p.r = (p.r || 0) * (1 - b);
};
const lids = (to) => (p, b) => {
  p.up = mix(p.up, to, b);
  p.low = mix(p.low, to + 1.5, b * b);
};

export const EYES = {
  oval: {
    name: 'Oval',
    look: 'gloss',
    blink: squash(15, 3.8),
    draw: (t) =>
      pair((s) => {
        const eye = {
          x: s * t.gap + t.gx * 4.6,
          y: t.gy * 3.4,
          w: t.eyeSize[0] * 2 * t.size,
          h: t.eyeSize[1] * 2 * t.size * (1 - 0.62 * t.lid),
          d: t.eyeSize[2],
        };
        return smile(eye, t.arc, 21, 6.6, 9);
      }),
  },
  bead: {
    name: 'Beads',
    look: 'gloss',
    blink: squash(10, 3),
    draw: (t) =>
      pair((s, i) => {
        const eye = {
          x: s * 11.5 + t.gx * 5,
          y: t.gy * 4 + (t.st === 'thinking' ? 1.6 * hop(t.T, i * 2) * t.calm : 0),
          w: 9.4 * t.size,
          h: 9.8 * t.size * (1 - 0.5 * t.lid),
          d: 4.6,
        };
        return smile(eye, t.arc, 13.5, 4.6, 6);
      }),
  },
  button: {
    name: 'Buttons',
    look: 'button',
    blink: (p, b) => {
      p.h = mix(p.h, p.h * 0.24, b);
      p.tilt *= 1 - b;
    },
    draw: (t) =>
      pair((s, i) => ({
        x: s * 14.6 + t.gx * 3.4,
        y: t.gy * 2.6 + 2.4 * t.arc * Math.abs(Math.sin(t.T * 12.5 + i)) * t.calm,
        w: 20.5 * t.size,
        h: 20.5 * t.size,
        d: 2.9,
        flat: 4.5,
        spin:
          s * 12 +
          t.gx * 26 +
          (t.st === 'thinking' ? s * t.T * 34 * t.calm : 0) +
          t.arc * 24 * Math.sin(t.T * 12.5) * t.calm,
        tilt: 20 * t.lid + 16 * t.arc,
      })),
  },
  sleepy: {
    name: 'Sleepy',
    look: 'gloss',
    lids: true,
    blink: lids(-34),
    draw: (t) =>
      pair((s, i) => {
        const open = { listening: 42, thinking: i ? 28 : 3 }[t.st] ?? 12,
          eye = {
            x: s * 13.6 + t.gx * 2.6,
            y: t.gy * 2,
            w: 19 * t.size,
            h: 20 * t.size,
            d: 7,
            r: s * -7 * (1 - t.arc),
            px: t.gx * 5,
            py: t.gy * 4,
            up: mix(open, 92, t.arc),
          };
        return glad(eye, t.arc, 0.36, 8);
      }),
  },
  wide: {
    name: 'Wide',
    look: 'white',
    lids: true,
    blink: lids(-22),
    draw: (t) =>
      pair((s) => {
        const eye = {
          x: s * 13.4,
          y: 0,
          w: 24.5,
          h: 25.5 * (t.st === 'listening' ? 1.06 : 1),
          d: 8,
          px: -s * 1.5 * (1 - Math.abs(t.gx)) + t.gx * 5.4,
          py: t.gy * 5.4,
          ps: { listening: 13.5, thinking: 9 }[t.st] ?? 11,
          up: 92 - 60 * t.lid * (1 - t.arc),
        };
        return glad(eye, t.arc, 0.54, 7);
      }),
  },
  single: {
    name: 'One eye',
    look: 'iris',
    lids: true,
    one: true,
    blink: lids(-22),
    draw: (t) => {
      const eye = {
        x: t.gx * 1.5,
        y: 6 + t.gy,
        w: 35,
        h: 35 * (t.st === 'listening' ? 1.04 : 1),
        d: 12,
        px: t.gx * 7,
        py: t.gy * 6,
        ps: { listening: 11.5, thinking: 7.5 }[t.st] ?? 9.5,
        up: mix(46, 92, t.arc) - 40 * t.lid * (1 - t.arc),
      };
      return [null, null, glad(eye, t.arc, 0.56, 9)];
    },
  },
};

// The colour of the eyes is a choice of its own. Without one it suits the coat (core/eyes.js)
export const EYE_COLORS = [
  { name: 'Onyx', color: '#0b090d' },
  { name: 'Amber', color: '#e08a12' },
  { name: 'Ruby', color: '#b5162f' },
  { name: 'Violet', color: '#6a3fd0' },
  { name: 'Cobalt', color: '#1f5fe0' },
  { name: 'Petrol', color: '#0f8494' },
  { name: 'Emerald', color: '#0f9156' },
  { name: 'Pearl', color: '#ddd6cf' },
];
