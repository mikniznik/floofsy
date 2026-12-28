// The page round the creature: the drawer, the buttons on top, the address and the steps back.
import './style.css';
import { createPlush } from '../core/plush.js';
import { OPENING } from '../core/state.js';
import { BODIES } from '../parts/bodies/index.js';
import { LAMPS } from '../parts/lamps.js';
import { createDrawer } from './drawer/drawer.js';
import { throwDice, throwMood } from './dice.js';
import { makeGround } from './ground.js';
import { History } from './history.js';
import { label, languages, tr } from './i18n.js';
import { fromLink, toLink } from './link.js';
import { LAMP_ROW, MOODS, PICKS, TABS } from './options.js';
import { makeSave } from './save.js';

const $ = (q) => document.querySelector(q),
  { body } = document,
  pause = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- the creature, and what the page does when it changes
let ui = null,
  ground = () => {},
  asked = null, // the step that belongs to a body on its way
  still = null, // stops the wriggle of a creature whose next body is slow to come
  noteTimer = 0;
const plush = createPlush($('canvas'), fromLink(location.hash) || OPENING, {
  free: () => ui.room(),
  live: () => ui.live(),
  change: () => ui && sync(),
  busy: (yes) => body.classList.toggle('busy', yes),
  waiting(shape) {
    ui.wait(shape);
    still?.();
    still = shape && !throwing ? wriggle() : null;
  },
  failed() {
    if (asked) history.trim(asked, plush.state);
    note('This creature did not load. Check your connection and try again.');
    write();
  },
  lost: (why) =>
    picture(
      why === 'taken'
        ? 'This device took 3D graphics away from the page, so you see a picture instead of the live creature.'
        : 'This browser cannot draw the live creature, so you see a picture of it.',
      why === 'taken',
    ),
  back() {
    $('#still').hidden = true;
    body.classList.remove('nogl');
    ui.still(false);
  },
  heat: (v) => ui.heat(v),
  drawn(n) {
    ground(n);
    // close up an eye can come under one of the buttons on top: they step aside until it is free
    body.classList.toggle('hush', covered());
  },
  tapLamp: () => pick({ lamp: !plush.state.lamp }),
  tapWall: () => ui.close(),
});
function sync() {
  const s = plush.state;
  $('#lampBtn').style.setProperty('--light', LAMPS[s.lampColor].dot);
  ui.sync(s);
  if (!$('#still').hidden) picture();
}
function covered() {
  const eyes = plush.eyes();
  if (!eyes.length) return false;
  return ['#save', '#lampBtn'].some((q) => {
    const b = $(q).getBoundingClientRect();
    return eyes.some((e) => Math.hypot(e.x - b.left - 28, e.y - b.top - 28) < 28 + e.r);
  });
}
function note(text) {
  const el = $('#note');
  clearTimeout(noteTimer);
  if (text) label(el, text);
  el.classList.toggle('on', !!text);
  if (text) noteTimer = setTimeout(() => el.classList.remove('on'), 4500);
}

// the creature wriggles from side to side until the function it gives back is called
function wriggle() {
  let side = Math.random() < 0.5 ? 1 : -1;
  const go = () => plush.wriggle((side = -side)),
    timer = setInterval(go, 330);
  go();
  return () => clearInterval(timer);
}

// ---- without 3D: a picture of the body, and the bodies to pick from
function picture(text, again) {
  const el = $('#still'),
    img = el.querySelector('img'),
    button = el.querySelector('button'),
    { name, poster } = BODIES[plush.state.shape];
  img.src = poster;
  img.alt = tr(name);
  if (text) {
    label(el.querySelector('p'), text);
    button.hidden = !again;
    button.onclick = async () => (button.hidden = !(await plush.revive()));
  }
  if (!el.hidden) return;
  el.hidden = false;
  body.classList.add('nogl');
  body.style.background = '#eee2cd'; // the ground of those pictures
  ui.still(true);
  place();
}
// what stands in for the creature, the outline while it is made or the picture, gets the part of
// the screen the controls leave free
function place() {
  const bare = body.classList.contains('nogl'),
    room = ui.room(),
    foot = !bare
      ? room.bottom
      : room.side
        ? 16
        : innerHeight - $('#cast').getBoundingClientRect().top + 8,
    set = (k, v) => body.style.setProperty('--free-' + k, v + 'px');
  set('top', room.side && !bare ? room.top : 80);
  set('foot', foot);
  set('side', room.side);
}

// ---- the address and the steps back
const history = new History((any) => ui.undo(any));
let written = location.hash,
  writeTimer = 0;
// the address follows the creature. In quiet moments, for browsers count how often it is written
function write() {
  clearTimeout(writeTimer);
  writeTimer = setTimeout(() => {
    const link = toLink(plush.state);
    if (link === written) return;
    written = link;
    window.history.replaceState(null, '', link);
  }, 300);
}
// a choice: only what is named changes. How it is brought there is the caller's
function choose(part, bring = (p) => plush.set(p)) {
  const step = history.keep(plush.state, part);
  if (part.shape) asked = step;
  const done = bring(part);
  write();
  return done;
}
function pick(part) {
  if (part.shape) throwing = null; // the hand's own choice comes instead
  finishRoll();
  return choose(part);
}
function undo() {
  rolling = throwing = null; // what has not fallen yet stays where it was
  const step = history.back();
  if (!step) return;
  const { state } = plush,
    part = Object.fromEntries(Object.entries(step).filter(([k, v]) => state[k] !== v));
  plush.set(part);
  write();
}
addEventListener('hashchange', () => {
  const link = fromLink(location.hash);
  written = location.hash;
  if (link) pick(link);
});
addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'z') return;
  e.preventDefault();
  undo();
});

// ---- the dice: its choices fall into place one after another, the body with its material, the
// colour out of the dice, then the eyes. What has not fallen yet falls at once when the hand picks
// something
let throwing = null, // the throw whose body is not here yet
  rolling = null, // what has not fallen yet
  handMoods = 0,
  next = null; // the next throw is known beforehand, so its body can be made ready in quiet moments
function finishRoll() {
  const left = rolling;
  rolling = null;
  if (left) plush.set(left);
}
function foresee() {
  const mine = (next = throwDice(plush.state.shape));
  plush.foresee(mine.shape, mine.material, {
    fetches: !navigator.connection?.saveData,
    still: () => next === mine,
  });
}
// A throw is answered at once: the dice tumbles and the creature wriggles until the new body stands
// there. Pressed again meanwhile it only shrinks back: the throw under way is not given up
async function roll() {
  if (throwing) return plush.poke();
  const { state } = plush,
    thrown = next && next.shape !== state.shape ? next : throwDice(state.shape),
    { shape, material, length, color, eyes, eyeColor } = thrown,
    mood = throwMood(state.mood, eyes),
    moods = handMoods,
    left = plush.calm ? null : { color, eyes, eyeColor },
    on = () => rolling === left,
    mine = (throwing = {}),
    settle = wriggle();
  next = null; // used up: a second quick throw must not bring the same creature back
  rolling = left;
  ui.tumble(true);
  let here = false;
  try {
    here = await choose(thrown, () => plush.set(left ? { shape, material, length } : thrown));
  } finally {
    if (throwing === mine) throwing = null;
    settle();
    if (!throwing) ui.tumble(false);
    setTimeout(foresee, 250);
  }
  if (!here) {
    if (on()) rolling = null;
    return;
  }
  // the mood comes with the new body, never before it, and not over one chosen by hand meanwhile
  if (moods === handMoods) {
    asked.mood = state.mood;
    plush.set({ mood });
    sync();
  }
  if (!left || !on()) return;
  ui.hop('body');
  pause(70).then(() => ui.hop('mat'));
  await pause(60);
  if (!on()) return;
  delete left.color;
  await Promise.race([plush.drop(color, (to) => ui.drop(color, true, to)), pause(400)]);
  if (!on()) return;
  ui.hop('color');
  await pause(90);
  if (!on()) return;
  rolling = null;
  plush.set({ eyes, eyeColor });
  plush.blink();
  ui.hop('eyes');
  write();
}

// ---- the controls
const PICK = {
  shape: (shape) => pick({ shape }),
  material: (id) => {
    const { material, length } = PICKS[id];
    pick(length ? { material, length } : { material });
  },
  color(color) {
    finishRoll();
    choose({ color }, () => plush.drop(color, (to) => ui.drop(color, false, to)));
  },
  eyes: (eyes) => pick({ eyes }),
  eyeColor: (v) => pick({ eyeColor: v === 'none' ? null : v }),
  lampColor: (lampColor) => pick({ lamp: true, lampColor }),
};
ui = createDrawer({
  tabs: TABS,
  moods: MOODS,
  lamps: LAMP_ROW,
  on: {
    pick: (kind, id) => PICK[kind](id),
    mood(mood) {
      handMoods++;
      plush.set({ mood });
      sync();
    },
    dice: roll,
    undo,
    move: () => ui && plush.fit(),
  },
});
const save = makeSave($('#save'), {
  plush,
  calm: plush.calm,
  open: (left) => ui.share(left),
  failed: () => note('The picture did not save. Try once more.'),
});
$('#lampBtn').onclick = () => plush.alive && pick({ lamp: !plush.state.lamp });
ground = makeGround(plush);
function layout() {
  ui.layout();
  save.lay();
  place();
}
languages(() => {
  layout();
  plush.fit();
});
document.fonts?.ready.then(() => save.lay());
addEventListener('resize', () => {
  layout();
  plush.resize();
});
for (const type of ['pointerdown', 'pointerup', 'pointermove', 'keydown'])
  addEventListener(type, (e) => (type !== 'pointermove' || e.buttons) && plush.rest(900), {
    capture: true,
    passive: true,
  });

// ---- start
sync();
place();
label($('#making p'), 'Making the creature');
// the outline and its words are on the screen before the long work starts
await Promise.race([
  new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
  pause(120),
]);
if (!(await plush.start())) {
  picture('This browser cannot draw the live creature, so you see a picture of it.');
}
$('#making p').textContent = '';
$('#save').disabled = $('#lampBtn').disabled = false;
body.classList.add('ready');
await pause(700);
ui.warm();
foresee();
