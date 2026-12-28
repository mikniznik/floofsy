// A row of samples: where they lie, which one is chosen, and how they answer the finger.
//   { kind, name, head?, items: [{ id, name, html }], chosen(state) }
import { tr, label } from '../i18n.js';
import { Spring, calm } from './spring.js';
import { Seat } from './seat.js';
import { clamp, dress, make } from './dom.js';

// a sample gives way under the finger, springs back, and pushes its neighbours a little
function makeSample(item) {
  const button = make('<button><i></i></button>'),
    face = button.firstChild,
    s = { id: item.id, html: item.html, button, face },
    draw = () => {
      const tall = 1 + s.squash.x,
        wide = 1 - s.squash.x * 0.45;
      face.style.transform =
        s.squash.x || s.x.x
          ? `translate(${s.x.x.toFixed(2)}px,${s.y.x.toFixed(2)}px) scale(${wide.toFixed(4)},${tall.toFixed(4)})`
          : '';
    };
  button.dataset.v = item.id;
  label(button, item.name, true);
  face.innerHTML = item.html;
  dress(face);
  s.squash = new Spring(0, draw, 560, 17);
  s.squash.fine = 0.001;
  s.x = new Spring(0, draw, 420, 20);
  s.y = new Spring(0, draw, 420, 20);
  s.press = (v) => s.squash.aim(v ? -0.13 : 0);
  return s;
}

export class Row {
  // pick(kind, id): a sample was taken · held(): the finger is dragging, it is no tap
  constructor(def, home, { pick, held }) {
    this.def = def;
    this.el = make(
      `<div class="row" role="group" data-name="${def.name}"><div class="lane"><div class="seat"></div></div></div>`,
    );
    this.lane = this.el.firstChild;
    this.seat = new Seat(this.lane.firstChild);
    this.head = def.head
      ? make(`<h3 aria-hidden="true" data-say="${def.head}">${tr(def.head)}</h3>`)
      : null;
    this.title = 0; // height of the heading
    this.below = 0; // of all that stands below this row
    this.first = 0; // how far it is scrolled
    this.on = undefined; // what is chosen
    this.items = def.items.map(makeSample);
    this.items.forEach((s) => this.lane.append(s.button));
    if (this.head) home.append(this.head);
    home.append(this.el);
    this.el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || held()) return;
      this.bump(b);
      pick(def.kind, b.dataset.v);
    });
    this.el.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('button');
      this.items.find((s) => s.button === b)?.press(true);
    });
  }
  get chosen() {
    return this.items.find((s) => s.id === this.on);
  }
  bump(button) {
    const n = this.cols,
      i = this.items.findIndex((s) => s.button === button);
    this.items[i].squash.kick(3.4);
    this.items.forEach((o, j) => {
      const dx = (j % n) - (i % n),
        dy = ((j / n) | 0) - ((i / n) | 0),
        d = Math.hypot(dx, dy);
      if (!d || d >= 1.5) return;
      o.x.kick((dx / d) * 95);
      o.y.kick((dy / d) * 95);
    });
  }
  release() {
    this.items.forEach((s) => s.squash.to && s.press(false));
  }
  // step: from middle to middle, size: of the ink box, padX and padY: from the edge of the lane
  lay({ cols, step, size, padX, padY = 0 }) {
    this.cols = cols;
    this.size = size;
    this.step = step;
    this.lines = Math.ceil(this.items.length / cols);
    const gap = (step - size) / 2;
    this.lane.style.cssText = `--p:${step}px;--s:${size}px;--m:${padX}px;grid-template-columns:repeat(${cols},${step}px);padding:${padY}px ${padX}px`;
    this.seat.size(cols * step + 2 * padX, this.lines * step + 2 * padY);
    this.items.forEach((s, i) => {
      s.at = [padX + (i % cols) * step + gap, padY + ((i / cols) | 0) * step + gap];
    });
  }
  // the seat goes under what the state says. lip: how far it stands out, hidden: at once
  mark(state, lip, hidden) {
    const v = state ? String(this.def.chosen(state)) : '',
      s = this.items.find((q) => String(q.id) === v);
    this.on = s?.id;
    this.items.forEach((o, i) => {
      o.button.setAttribute('aria-pressed', o === s);
      o.button.tabIndex = o === s || (!s && !i) ? 0 : -1;
    });
    if (!s) return this.seat.to(null, hidden);
    const [x, y] = s.at,
      z = this.size + lip;
    this.seat.to([x - lip, y - lip, x + z, y + z], hidden);
  }
  // the chosen sample is brought to the middle, in whole steps, so that the first one stands at its
  // place
  show(now) {
    const s = this.chosen;
    if (!s) return;
    const { step, el } = this,
      left = clamp(
        Math.round((s.at[0] + this.size / 2 - el.clientWidth / 2) / step) * step,
        0,
        Math.max(0, el.scrollWidth - el.clientWidth),
      );
    if (now) this.first = left;
    el.scrollTo({ left, behavior: now || calm.matches ? 'instant' : 'smooth' });
  }
  // is the chosen one in sight?
  get seen() {
    const r = this.chosen?.button.getBoundingClientRect(),
      t = this.el.getBoundingClientRect();
    return !r || (r.left >= t.left && r.right <= t.right);
  }
}
