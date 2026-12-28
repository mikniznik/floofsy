// What the drawer offers: every tab with its rows, and what in the state each sample stands for.
import { BODIES } from '../parts/bodies/index.js';
import { COLORS } from '../parts/colors.js';
import { EYES, EYE_COLORS } from '../parts/eyes.js';
import { LAMPS } from '../parts/lamps.js';
import { LENGTHS, MATERIALS } from '../parts/materials.js';
import { eyeIcon } from './drawer/icons.js';
import { edge } from './drawer/tone.js';

// a sample of a material is a shade map that is laid over the colour of the creature
const samples = import.meta.glob('../parts/samples/*.webp', {
  eager: true,
  import: 'default',
  query: '?url',
});
for (const path in samples)
  document.documentElement.style.setProperty(
    '--' + path.match(/([\w-]+)\.webp$/)[1],
    `url("${new URL(samples[path], document.baseURI)}")`,
  );

// materials as they are picked: fur is one for each length
export const PICKS = {
  ...Object.fromEntries(
    Object.entries(LENGTHS).map(([length, { name }]) => [
      'fur-' + length,
      { name, material: 'fur', length },
    ]),
  ),
  ...Object.fromEntries(
    Object.entries(MATERIALS)
      .filter(([id]) => id !== 'fur')
      .map(([id, { name }]) => [id, { name, material: id }]),
  ),
};
export const pickOf = (s) => (s.material === 'fur' ? 'fur-' + s.length : s.material);

const icon = (d) => `<svg viewBox="0 0 24 24">${d}</svg>`,
  dot = (color, kind = '') =>
    `<span class="dot ${kind} ${edge(color)}" data-s="--k:${color}"></span>`,
  sample = (id) =>
    `<span class="mat" data-s="--m:var(--mat-${id})${
      id === 'clear' ? ';--k:color-mix(in srgb,var(--c) 26%,#fff)' : ''
    }"></span>`;
const GROUPS = { critters: 'Critters', animals: 'Animals', things: 'Things' };

export const TABS = [
  {
    id: 'body',
    name: 'Shape',
    cols: 6,
    slide: true,
    air: 20,
    icon: icon(
      '<path d="M5 20V12a7 7 0 0 1 14 0v8Z"/><path d="M9.500 12h.01M14.500 12h.01" stroke-width="2.400"/>',
    ),
    rows: Object.entries(GROUPS).map(([group, head]) => ({
      kind: 'shape',
      name: head,
      head,
      chosen: (s) => s.shape,
      items: Object.entries(BODIES)
        .filter(([, b]) => b.group === group)
        .map(([id, b]) => ({
          id,
          name: b.name,
          html: b.icon.replace('<svg', '<svg class="shape"'),
        })),
    })),
  },
  {
    id: 'mat',
    name: 'Material',
    cols: 5,
    icon: icon(
      '<circle cx="12" cy="12" r="7.500"/><path d="M5.500 9c4 0 8 2.500 10 9.500M9 5.200c4 .8 8 4 9.800 9.300"/>',
    ),
    rows: [
      {
        kind: 'material',
        name: 'Material',
        chosen: pickOf,
        items: Object.entries(PICKS).map(([id, p]) => ({ id, name: p.name, html: sample(id) })),
      },
    ],
  },
  {
    id: 'color',
    name: 'Colour',
    cols: 6,
    icon: icon('<path d="M12 4s6 6 6 10.200a6 6 0 0 1-12 0C6 10 12 4 12 4Z"/>'),
    rows: [
      {
        kind: 'color',
        name: 'Creature colour',
        chosen: (s) => s.color,
        items: COLORS.map((c) => ({ id: c.color, name: c.name, html: dot(c.color) })),
      },
    ],
  },
  {
    id: 'eyes',
    name: 'Eyes',
    icon: icon(
      '<circle cx="7.500" cy="12" r="4"/><circle cx="16.500" cy="12" r="4"/><path d="M8.500 12h.01M17.500 12h.01" stroke-width="2.600"/>',
    ),
    rows: [
      {
        kind: 'eyes',
        name: 'Eyes',
        chosen: (s) => s.eyes,
        items: Object.entries(EYES).map(([id, e]) => ({
          id,
          name: e.name,
          html: `<span class="dot face">${eyeIcon(id)}</span>`,
        })),
      },
      {
        kind: 'eyeColor',
        name: 'Eye colour',
        chosen: (s) => s.eyeColor || 'none',
        items: [
          {
            id: 'none',
            name: 'Eye colour: matches the creature',
            html: '<span class="dot iris" data-s="--k:linear-gradient(120deg,#2a2220 50%,var(--c) 50%)"></span>',
          },
          ...EYE_COLORS.map((c) => ({
            id: c.color,
            name: 'Eye colour: ' + c.name,
            html: dot(c.name === 'Onyx' ? '#2a2220' : c.color, 'iris'),
          })),
        ],
      },
    ],
  },
];
// the lamp keeps its colours by its own button, away from the colours of the creature
export const LAMP_ROW = {
  kind: 'lampColor',
  name: 'Lamp colour',
  chosen: (s) => s.lampColor,
  items: Object.entries(LAMPS).map(([id, l]) => ({
    id,
    name: 'Lamp: ' + l.name,
    html: dot(l.dot, 'glow'),
  })),
};
export const MOODS = {
  resting: 'Resting',
  listening: 'Listening',
  thinking: 'Thinking',
  laughing: 'Laughing',
};
