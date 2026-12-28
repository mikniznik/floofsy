// What the plush is made of. Fur is a coat of single hairs (core/coat.js); every other material
// is a drawing of the skin and whatever grows on it.
//
//   shell  which skin is drawn: under, cord, foil, clay (core/shells.js) or glass (core/glass.js)
//   curls  loops of yarn grow on it · knit  stitches lie on it · fin  the welded edge of a balloon
//   puff   how far the filling is let out, so that the body keeps the size it has in fur
//   len    height of the pile, which the eyes ask for
//   hold   how the skin meets an eye: 1 clay, 2 foil, 3 cloth (eyeRelief in core/shaders/eyes.js)
//   trim   a cord is sewn round the eye
//   press  how much of its depth the eye sits in, .30 when left out
//   seat   how much higher the eye sits · dent  how deep the skin gives way under it
//   maps   the textures it needs (core/bake.js)
//   fuzz   loose fibres: how many, how long, how wide, how high they start, how many on the face
//   tint   how deep the colour of the glass is
const glass = { shell: 'glass', len: 0.012, puff: 0.05, dent: 0.002, seat: 0.001 };

export const MATERIALS = {
  fur: { name: 'Fur' },
  curls: {
    name: 'Curls',
    len: 0.04,
    puff: 0.03,
    shell: 'under',
    curls: true,
    dent: 0.012,
    seat: 0.012,
    maps: ['yarn', 'pile'],
    fuzz: { n: 90000, len: 0.017, wide: 0.00026, up: 0.018, face: 0.45 },
  },
  knit: {
    name: 'Knit',
    len: 0.026,
    puff: 0.03,
    shell: 'under',
    knit: true,
    trim: true,
    dent: 0.012,
    seat: 0.016,
    maps: ['yarn', 'pile'],
    fuzz: { n: 120000, len: 0.015, wide: 0.00022, up: 0.013, face: 0.85 },
  },
  cord: {
    name: 'Corduroy',
    len: 0.018,
    puff: 0.044,
    shell: 'cord',
    hold: 3,
    trim: true,
    press: 0.36,
    dent: 0,
    seat: 0.003,
    maps: ['pile', 'yarn'],
    fuzz: { n: 130000, len: 0.0062, wide: 0.00026, up: -0.001, face: 0 },
  },
  foil: {
    name: 'Balloon',
    len: 0.012,
    puff: 0.052,
    shell: 'foil',
    fin: true,
    hold: 2,
    press: 0.42,
    dent: 0,
    seat: 0.001,
  },
  clay: {
    name: 'Clay',
    len: 0.012,
    puff: 0.046,
    shell: 'clay',
    maps: ['clay', 'marks'],
    hold: 1,
    press: 0.46,
    dent: 0,
    seat: 0.001,
  },
  glass: { ...glass, name: 'Glass', tint: 0.76 },
  clear: { ...glass, name: 'Clear glass', tint: 0.1 },
};

// Lengths of fur
export const LENGTHS = {
  short: { name: 'Short fur', len: 0.045 },
  long: { name: 'Long fur', len: 0.088 },
  shaggy: { name: 'Shaggy fur', len: 0.128 },
};
