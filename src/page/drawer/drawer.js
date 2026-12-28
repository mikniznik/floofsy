// The drawer: a dock with tabs, and a tray that grows above it. On a wide screen the same dock
// stands bottom right with its tray open and the moods stand alone bottom left; the open tab folds
// its tray. It knows nothing of the scene: it says what was picked, and how much of the screen it
// covers.
//   tabs   [{ id, name, icon, rows, cols?, slide?, air? }], see options.js. cols: so many side by
//          side, all in sight; without it the rows scroll sideways. slide: cols only on a wide
//          screen. air: ink to ink, 16 unless said
//   lamps  one more row, it unrolls from the lamp button while the lamp is lit
//   on     { pick(kind, id), mood(id), dice(), undo(), move() }
import './drawer.css';
import { tr } from '../i18n.js';
import { Spring, calm } from './spring.js';
import { tone, flat } from './tone.js';
import { Row } from './row.js';
import { Strip, buttonSeat } from './strip.js';
import { Words } from './words.js';
import { dieFace, makeDie } from './die.js';
import { flyDrop, hop, swing } from './moves.js';
import { BUTTON, EDGE, GAP, LEAST, clamp, make, twin, under } from './dom.js';

const HEAD = 30, // the strip with the handle over the first row of a phone
  FOLDED = 56, // height of the tray with only the moods in it
  DOCK = 64,
  WIDE = 402, // width on a wide screen
  LIP = 5, // how far the seat stands out from under a sample
  TITLE = 26, // height of a heading
  SIDE = 32, // how far the things of a tab travel when another is taken
  BULB = 32,
  BULB_AIR = 12;
const UNDO_ICON =
  '<svg viewBox="0 0 24 24"><path d="M8.500 5 4.500 9l4 4M5 9h9.500a5 5 0 0 1 0 10H9"/></svg>';

export function createDrawer({ tabs, moods, lamps, on }) {
  const top = document.querySelector('#top'),
    lampBtn = document.querySelector('#lampBtn'),
    brand = document.querySelector('#brand h1');
  const words = Object.entries(moods)
      .map(([id, name]) => `<button data-v="${id}" data-say="${name}">${tr(name)}</button>`)
      .join(''),
    marks = tabs
      .map(
        (t) =>
          `<button data-v="${t.id}">${t.icon}<span data-say="${t.name}">${tr(t.name)}</span></button>`,
      )
      .join('');
  const root = make(`<section id="drawer" data-name="Creature maker">
      <div id="dock">
        <div id="tabs" class="words" role="group" data-name="What to change">${marks}${twin(marks)}</div>
        <button id="undo" data-name="Undo">${UNDO_ICON}</button>
        <button id="dice" data-name="Roll a creature">${dieFace(4)}</button>
      </div>
      <div id="cast"></div>
      <div id="tray"><div id="panes"></div></div>
      <button id="grab" data-name="Close the drawer"><i></i></button>
    </section>`),
    moodBar = make(
      `<div id="mood" class="words" role="group" data-name="What it is doing">${words}${twin(words)}</div>`,
    );
  document.body.append(root);
  const $ = (q) => root.querySelector(q),
    [dock, tabBar, undo, dice, cast, tray, grab] = [
      '#dock',
      '#tabs',
      '#undo',
      '#dice',
      '#cast',
      '#tray',
      '#grab',
    ].map($);

  let open = false,
    wide = null, // the screen has room beside the creature
    land = false, // a phone on its side
    tab = tabs[0].id,
    full = 156, // height of the open tray
    state = null,
    lampOn = false,
    still = false, // no 3D: only the bodies
    thrown = false, // the finger threw the tray, so it may bounce
    drag = null,
    dragged = false;
  const folded = () => (wide ? 0 : FOLDED),
    air = () => (wide ? 16 : HEAD); // over the first row

  // ---- the tabs and their rows
  const hands = { pick: (kind, id) => on.pick(kind, id), held: () => dragged };
  const panes = tabs.map((t, i) => {
    const el = make(`<div class="pane" data-t="${t.id}"></div>`),
      P = {
        t,
        i,
        el,
        from: 1, // the side it comes from
        here: new Spring(0, draw, 380, 31), // how much of it is here
        away: new Spring(0, draw, 380, 33), // how far it stands from its place
      };
    $('#panes').append(el);
    P.here.fine = 0.002;
    P.rows = t.rows.map((r) => new Row(r, el, hands));
    P.rows.forEach((R, n) => {
      // a heading stands nearer to its own row than to the one above
      R.title = R.head ? TITLE + (n ? 8 : 0) : 0;
      if (R.head) R.head.style.height = R.title + 'px';
    });
    return P;
  });
  const now = () => panes.find((P) => P.t.id === tab),
    linesOf = (P) => P.rows.reduce((a, R) => a + R.lines, 0);

  // ---- the colours of the lamp
  const lampPill = make('<div id="lamps" class="strip"><div></div></div>'),
    lampRow = new Row(lamps, lampPill.firstChild, hands),
    bulbs = lampRow.items.map((s) => ({
      el: s.button,
      width: BULB,
      get left() {
        return s.at[0] - lampRow.first;
      },
      seen: (k) => (s.k = k),
    })),
    lampStrip = new Strip(
      lampPill,
      () => (lampRow.lines ? bulbs : []),
      () => {
        if (!lampRow.seat.at) return;
        lampRow.seat.grow = under(lampRow.chosen?.k ?? 1);
        lampRow.seat.draw();
      },
    ),
    lampSeat = buttonSeat(lampBtn);
  let other = null; // left edge of the other strip while it is open
  top.append(lampPill);
  // the lamp's strip waits while the other one is open; the name steps aside for a strip that would
  // reach it
  function strips() {
    const x = lampBtn.getBoundingClientRect().left - GAP - lampStrip.full,
      left = other ?? (lampOn ? x : Infinity);
    lampStrip.roll(lampOn && other === null);
    document.body.classList.toggle('aside', left < brand.getBoundingClientRect().right + 12);
  }
  function layLamp() {
    const space = lampBtn.getBoundingClientRect().left - GAP - EDGE,
      step = BULB_AIR + BULB,
      n = lampRow.items.length,
      all = BULB_AIR + n * step,
      some = Math.floor((space - BULB_AIR - BULB * 0.3) / step);
    lampStrip.width(
      space >= all ? all : Math.min(space, BULB_AIR + some * step + BULB / 2), // half a bulb: more
    );
    lampRow.lay({ cols: n, step, size: BULB, padX: BULB_AIR / 2, padY: (BUTTON - step) / 2 });
    lampStrip.draw();
  }

  // ---- the tray follows one number, its height. Rows swell only as far as there is room, so
  // nothing is ever cut in half
  const tabWords = new Words(tabBar),
    moodWords = new Words(moodBar),
    height = new Spring(FOLDED, draw, 620, 43);
  height.fine = 0.1;
  // the moods or the samples: one of the two, never both half-seen. A switch in time and not in
  // height, so a finger can stop anywhere and nothing stays grey
  const change = new Spring(
    0,
    () => {
      drawWords();
      draw();
    },
    1500,
    74,
  );
  change.fine = 0.004;
  function drawWords() {
    const m = wide ? 1 : clamp(1 - change.x / 0.6),
      S = moodBar.style;
    S.visibility = m ? '' : 'hidden';
    S.opacity = m < 0.5 ? (m / 0.5).toFixed(3) : '';
    S.scale = m < 1 ? (0.96 + 0.04 * m).toFixed(4) : '';
    moodWords.redraw(clamp((m - 0.45) / 0.5));
    tabWords.redraw(wide ? clamp((height.x - 20) / 90) : clamp((change.x - 0.3) / 0.6));
  }
  function draw() {
    const h = height.x,
      cut = (tray.offsetHeight - h).toFixed(2) + 'px';
    tray.style.clipPath = `inset(${cut} 0 0 0 round 32px)`;
    cast.style.height = Math.max(0, h).toFixed(2) + 'px';
    cast.style.visibility = h < 2 ? 'hidden' : '';
    if (wide) tabWords.redraw(clamp((h - 20) / 90));
    else {
      grab.style.transform = `translateY(${(-h).toFixed(2)}px)`;
      grab.firstChild.style.transform = `scaleX(${clamp((h - FOLDED - 30) / 60).toFixed(3)})`;
    }
    // the moods go just when the lowest row can be seen, so the card is never empty
    const P = now(),
      foot = linesOf(P) < 2 ? 0 : 16,
      room = HEAD + P.air + foot + (LEAST + 0.09) * 0.95 * P.rows.at(-1).size,
      to = !wide && h > room ? 1 : 0;
    if (to !== change.to) change.aim(to);
    panes.forEach((P) => drawPane(P, h));
  }
  function drawPane(P, h) {
    const here = P.here.x,
      live = (here > 0.01 || P.here.to) && h > folded() + 6;
    if (live !== P.live) {
      P.live = live;
      P.el.style.visibility = live ? '' : 'hidden';
    }
    if (!live) return;
    const lines = linesOf(P),
      fade = wide ? 1 : clamp((change.x - 0.58) / 0.2);
    let line = 0;
    for (const R of P.rows) {
      drawRow(P, R, { h, here, lines, line, fade });
      line += R.lines;
    }
  }
  function drawRow(P, R, { h, here, lines, line, fade }) {
    // not while things move: it would pull the row with them
    const snap = here > 0.999 && !P.away.x && height.x === height.to;
    if (snap !== R.snap) R.el.classList.toggle('snap', (R.snap = snap));
    let sat = null;
    R.items.forEach((s, i) => {
      const row = (i / R.cols) | 0,
        over = (R.lines - 1 - row) * R.step + R.below, // height of what stands under it
        foot = lines - 1 - line - row || lines < 2 ? 0 : 16,
        space = clamp((h - air() - P.air - over - foot) / (R.size * 0.95)),
        seen = clamp((i % R.cols) - R.first / R.step, 0, R.sight - 1),
        order = P.from > 0 ? seen : R.sight - 1 - seen,
        lag = 0.14 + Math.min(order, 6) * 0.036,
        k = here > 0.999 ? 1 : Math.max(0, (here - lag) / (1 - lag)),
        size = Math.min(space, 0.6 + 0.4 * k),
        clear = Math.min(clamp((space - LEAST) / 0.08), clamp(k / 0.5), fade),
        shown = clear > 0.01,
        rest = size === 1 && clear === 1 && !P.away.x,
        S = s.button.style;
      if (shown !== s.shown) {
        s.shown = shown;
        S.visibility = shown ? '' : 'hidden';
      }
      if (R.on === s.id) sat = s;
      s.k = shown ? size : 0;
      if (!shown || (rest && s.rest)) return;
      s.rest = rest;
      if (rest) {
        S.scale = S.translate = S.opacity = '';
        return;
      }
      // small, it stands on the floor of its place and leans towards the tab it came from
      const lean = (P.tabX - (s.at[0] - R.first + R.size / 2)) * (1 - space) * 0.3,
        x = P.away.x * (0.7 + 0.05 * order) + lean;
      S.scale = size.toFixed(4);
      S.opacity = clear < 1 ? clear.toFixed(3) : '';
      S.translate = `${x.toFixed(2)}px ${(((1 - space) * R.size) / 2).toFixed(2)}px`;
    });
    if (R.seat.at) {
      const at = sat && !sat.rest ? sat.button.style.translate : '';
      if (at !== R.seat.shift) R.seat.el.style.translate = R.seat.shift = at;
      R.seat.grow = sat ? under(sat.k) : 1;
      R.seat.draw();
    }
    if (R.head) {
      const v = clamp(((R.items[0].k || 0) - 0.6) / 0.4);
      R.head.style.opacity = v < 1 ? v.toFixed(3) : '';
      R.head.style.translate = P.away.x ? (P.away.x * 0.7).toFixed(2) + 'px' : '';
    }
  }

  // ---- sizes
  function layRows(P, W, H) {
    const gap = (P.air = P.t.air || 16),
      { cols, slide } = P.t,
      many = cols && (wide && slide && H < 680 ? 8 : cols), // a low window: fewer lines
      line = !wide && H < 620 && P.t.id === 'mat', // a low phone: one line
      grid = cols && (wide || !slide) && !line,
      // about n and a half samples in sight, so that it is seen that there are more
      close = [4, 5, 6, 7, 8]
        .map((n) => (W - gap / 2) / (n + 0.42))
        .reduce((a, b) => (Math.abs(b - 46 - gap) < Math.abs(a - 46 - gap) ? b : a));
    P.el.style.bottom = gap / 2 + 'px';
    for (const R of P.rows) {
      const n = grid ? many : R.items.length,
        all = grid || (wide && !line),
        free = Math.floor((line ? (W - gap / 2) / 4.42 : close) * 2) / 2,
        step = all ? (W - gap) / n : free;
      R.lay({ cols: n, step, size: step - gap, padX: all ? (W - n * step) / 2 : gap / 2 });
      R.sight = Math.min(n, Math.ceil((W - gap / 2) / step));
    }
    P.rows.forEach((R, i) => {
      R.below = P.rows.slice(i + 1).reduce((a, q) => a + q.title + q.lines * q.step, 0);
    });
    P.el.classList.toggle('all', !!grid);
    P.full = air() - 16 + gap + P.rows.reduce((a, R) => a + R.lines * R.step + R.title, 0);
  }
  function layout() {
    const W = innerWidth,
      H = innerHeight,
      was = wide;
    wide = W > 900;
    if (wide !== was) open = still || wide;
    land = !wide && H < 500 && W > H;
    root.classList.toggle('wide', wide);
    root.classList.toggle('land', land);
    const home = wide ? document.body : tray;
    if (moodBar.parentNode !== home) home.append(moodBar);
    moodBar.classList.toggle('alone', wide);
    panes.forEach((P) => layRows(P, wide ? WIDE : tray.offsetWidth, H));
    full = now().full;
    tray.style.height = Math.max(...panes.map((P) => P.full)) + 80 + 'px';
    height.aim(open ? full : folded(), true);
    drawUndo();
    moodWords.place(true);
    layLamp();
    seats(true);
    settle();
    strips();
    drawWords();
    draw();
  }
  function seats(atOnce) {
    for (const P of panes)
      for (const R of P.rows)
        R.mark(state, P.t.air ? LIP + 2 : LIP, atOnce || P.t.id !== tab || !open);
    lampRow.mark(state, LIP - 1, atOnce || !lampOn);
  }
  // what can be reached, and what is said to be chosen
  function settle() {
    for (const P of panes) P.el.inert = P.t.id !== tab || !open;
    moodBar.inert = !wide && open;
    grab.hidden = wide || !open;
    tabWords.was = tab;
    tabWords.mark(open ? tab : '');
    root.classList.toggle('open', open);
  }
  const tabX = (id) => {
    const b = tabWords.button(id);
    return b.offsetLeft + b.offsetWidth / 2;
  };
  function go(id, up, atOnce) {
    const a = tabs.findIndex((t) => t.id === tab),
      b = tabs.findIndex((t) => t.id === id),
      turned = id !== tab,
      fresh = !open,
      jump = atOnce || fresh;
    tab = id;
    open = up;
    settle();
    if (!thrown) height.c = 46; // a tap gives no push, so no bounce; a throw has one
    for (const P of panes) {
      const mine = P.i === b,
        away = SIDE * (Math.sign(P.i - (mine ? a : b)) || 1);
      if (!mine) {
        Object.assign(P.here, { k: 2400, c: 98 });
        Object.assign(P.away, { k: 900, c: 60 });
        P.here.aim(0, jump);
        P.away.aim(away, jump);
        continue;
      }
      const hidden = P.here.x < 0.05;
      Object.assign(P.here, { k: 420, c: 33 });
      Object.assign(P.away, { k: 420, c: 35 });
      if (hidden || jump) {
        P.from = Math.sign(away);
        if (up && state) P.rows.forEach((R) => R.show(true));
        P.away.hold(turned && !jump && !calm.matches ? away : 0);
      }
      P.tabX = tabX(id);
      P.here.aim(1, jump);
      P.away.aim(0, jump);
    }
    full = panes[b].full;
    height.aim(up ? full : folded(), atOnce);
    if (up) {
      tabWords.place(jump);
      if (turned || fresh) wiggle(id);
    }
    seats();
    draw();
    on.move();
  }
  const close = () => {
    if (open && !wide && !still) go(tab, false);
  };
  const wiggle = (id) => hop(id, tabBar.querySelectorAll(`[data-v="${id}"] svg`));

  // ---- one step back: its button makes itself a place beside the dice
  const step = new Spring(0, drawUndo, 420, 34);
  step.fine = 0.002;
  const undoSize = () => (wide ? DOCK : 48); // a phone: smaller, for the words beside it
  function drawUndo() {
    const x = Math.max(0, step.x),
      S = undo.style;
    S.visibility = x > 0.01 ? '' : 'hidden';
    S.width = (undoSize() * x).toFixed(2) + 'px';
    S.marginLeft = (GAP * (x - 1)).toFixed(2) + 'px';
    S.scale = x < 1 ? clamp((x - 0.3) / 0.7).toFixed(3) : '';
    tabWords.place(true);
    tabWords.draw();
    now().tabX = tabX(tab);
  }
  drawUndo();
  undo.onclick = () => !dragged && on.undo();

  // ---- the hand
  const die = makeDie(dice);
  dice.onclick = () => {
    if (dragged) return;
    die.roll();
    on.dice();
  };
  tabBar.onclick = (e) => {
    const b = e.target.closest('button');
    if (b && !dragged) go(b.dataset.v, !(open && b.dataset.v === tab));
  };
  moodBar.onclick = (e) => {
    const b = e.target.closest('button');
    if (b && !dragged) on.mood(b.dataset.v);
  };
  grab.onclick = () => !dragged && close();
  const rows = () => [...panes.flatMap((P) => P.rows), lampRow],
    release = () => rows().forEach((R) => R.release());
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && open && !wide) {
      const inside = root.contains(document.activeElement);
      close();
      if (inside) tabWords.button(tab).focus();
      return;
    }
    const group = e.target.closest?.('[role=group]'),
      way = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 0, ArrowUp: 0 }[e.key];
    if (!group || way === undefined) return;
    const all = [...group.querySelectorAll('button')],
      cols = rows().find((R) => R.el === group)?.cols || 1,
      next = all[all.indexOf(e.target) + (way || (e.key === 'ArrowDown' ? cols : -cols))];
    if (!next) return;
    e.preventDefault();
    next.focus();
  });
  // drag up or down anywhere on the tray; sideways belongs to the row
  const down = (e) => {
    if (wide || drag || still || e.button) return;
    dragged = false;
    const flying = Math.abs(height.v) > 160 ? height.to : null;
    if (flying !== null) height.hold(height.x); // caught in the air
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      h: height.x,
      flying,
      on: false,
      tab: !open && e.target.closest('#tabs button')?.dataset.v,
      trail: [[e.timeStamp, e.clientY]],
    };
  };
  for (const el of [tray, dock, grab]) el.addEventListener('pointerdown', down);
  function lift(e) {
    drag.on = dragged = true;
    drag.y = e.clientY;
    drag.h = height.x;
    release();
    tabWords.release();
    moodWords.release();
    if (!open) {
      if (drag.tab) tab = drag.tab; // pulled up by a tab, it opens that one
      const P = now();
      tabWords.was = tab;
      full = P.full;
      P.tabX = tabX(tab);
      for (const Q of panes) Q.here.hold(Q === P ? 1 : 0);
      P.away.hold(0);
      P.rows.forEach((R) => R.show(true));
      tabWords.place(true);
    }
    try {
      tray.setPointerCapture(e.pointerId);
    } catch {}
  }
  addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return;
    const dy = Math.abs(e.clientY - drag.y),
      dx = Math.abs(e.clientX - drag.x);
    if (!drag.on) {
      if (dy < 8 || dy < dx) return;
      lift(e);
    }
    drag.trail.push([e.timeStamp, e.clientY]);
    if (drag.trail.length > 12) drag.trail.shift();
    // past both ends it gives way less and less
    let h = drag.h - (e.clientY - drag.y);
    if (h > full) h = full + (h - full) / (1 + (h - full) / 46);
    if (h < FOLDED) h = FOLDED - (FOLDED - h) / (3 + (FOLDED - h) / 12);
    height.hold(h);
  });
  const drop = (e) => {
    if (drag?.id !== e.pointerId) return;
    const { trail, flying, on: moved } = drag;
    drag = null;
    if (!moved) {
      if (flying !== null) height.aim(flying);
      return;
    }
    const [t1, y1] = trail.at(-1),
      [t0, y0] = trail.find((q) => t1 - q[0] < 90) || trail[0],
      speed = e.timeStamp - t1 > 80 ? 0 : (-(y1 - y0) / Math.max(8, t1 - t0)) * 1000,
      up = Math.abs(speed) > 220 ? speed > 0 : height.x + speed * 0.14 > (full + FOLDED) / 2;
    height.v = clamp(speed, -2600, 2600);
    height.c = 38;
    height.wake();
    thrown = true;
    go(tab, up);
    thrown = false;
    setTimeout(() => (dragged = false), 60);
  };
  addEventListener('pointerup', drop);
  addEventListener('pointercancel', drop);

  layout();
  go(tab, wide, true);
  return {
    close,
    layout,
    hop: wiggle,
    tumble: die.tumble,
    // the state is another one
    sync(s) {
      const first = !state;
      state = { ...s };
      root.style.setProperty('--c', tone(s.color));
      root.style.setProperty('--f', flat(s.color));
      if (s.lamp !== lampOn) {
        lampOn = s.lamp;
        lampBtn.setAttribute('aria-pressed', lampOn);
        lampSeat(lampOn);
        if (!first) swing(lampBtn.querySelectorAll('svg'));
        strips();
        seats(first);
        if (lampOn) lampRow.show(true);
      } else {
        seats(first);
        if (!first && lampOn) lampRow.show();
      }
      if (!first && open) now().rows.forEach((R) => R.seen || R.show());
      if (moodWords.v !== s.mood) {
        moodWords.mark(s.mood);
        moodWords.place();
      }
    },
    // is there anything to take back?
    undo(yes) {
      undo.inert = !yes;
      dock.classList.toggle('back', yes);
      step.aim(yes ? 1 : 0);
    },
    // the other strip on top is open, with its left edge there, or closed (null)
    share(left) {
      other = left;
      strips();
    },
    heat: (v) => lampBtn.style.setProperty('--heat', v.toFixed(2)),
    // a drop of colour flies out of the sample of that colour, or out of the dice
    drop(color, fromDice, to) {
      const s =
          !fromDice &&
          rows()
            .flatMap((R) => R.items)
            .find((s) => s.id === color),
        box = (s ? s.face : dice).getBoundingClientRect();
      return flyDrop(color, box, s ? box.width : 34, to);
    },
    // how high it stands at this very moment: the camera rides on it
    live: () => (wide || land ? 0 : height.x),
    // what the scene must leave free, for the place the drawer is going to
    room() {
      const lift = open ? full : FOLDED,
        foot = innerHeight - dock.getBoundingClientRect().bottom;
      if (wide)
        return {
          top: open ? 16 : 80,
          bottom: EDGE + DOCK + 16,
          side: open ? WIDE + 2 * EDGE : 0,
          lift: 0,
        };
      if (land) return { top: 16, bottom: 16, side: 392, lift: 0 };
      return {
        top: top.getBoundingClientRect().bottom + GAP,
        bottom: foot + DOCK + GAP + lift + GAP,
        side: 0,
        lift,
      };
    },
    // a body on its way: its picture breathes until the file is here
    wait(id) {
      root.querySelectorAll('.pane[data-t=body] button').forEach((b) => {
        b.classList.toggle('wait', b.dataset.v === id);
        b.toggleAttribute('aria-busy', b.dataset.v === id);
      });
    },
    // no 3D: only the bodies, always open
    still(v) {
      still = v;
      if (v) go('body', true, true);
    },
    // the samples are drawn once, unseen, so that the first opening does not wait for their
    // pictures
    warm() {
      const d = make('<div aria-hidden="true"></div>');
      d.style.cssText =
        'position:fixed;left:0;top:0;width:90px;height:90px;opacity:.01;pointer-events:none;z-index:9;clip-path:inset(0 0 1px 0 round 32px)';
      for (const [opacity, scale] of [
        [1, 1],
        [0.5, 0.82],
      ])
        for (const R of panes.flatMap((P) => P.rows))
          for (const s of R.items) {
            const i = s.face.cloneNode(true);
            i.style.cssText = `position:absolute;display:block;left:4px;top:4px;width:${R.size}px;height:${R.size}px;opacity:${opacity};scale:${scale}`;
            d.append(i);
          }
      document.body.append(d);
      setTimeout(() => d.remove(), 400);
    },
  };
}
