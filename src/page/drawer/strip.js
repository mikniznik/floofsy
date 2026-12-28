// A strip that unrolls to the left out of a round button on top and rolls back into it. Two buttons
// have one: the lamp its colours, the picture its two kinds. Never both at once.
import { Spring } from './spring.js';
import { Seat } from './seat.js';
import { BUTTON, GAP, LEAST, clamp } from './dom.js';

export class Strip {
  // things(): [{ el, left, width, k }] what lies on it, left from the edge of the open strip
  constructor(el, things, drawn = () => {}) {
    Object.assign(this, { el, things, drawn });
    this.full = 0; // how wide it is when open
    this.open = false;
    this.spring = new Spring(0, () => this.draw(), 340, 27);
    this.spring.fine = 0.002;
    el.inert = true;
  }
  width(px) {
    this.full = px;
    this.el.firstChild.style.width = px + 'px';
  }
  roll(open, now) {
    this.open = open;
    this.el.inert = !open;
    this.spring.aim(open ? 1 : 0, now);
  }
  draw() {
    const x = Math.max(0, this.spring.x),
      w = BUTTON + x * (this.full - BUTTON), // never narrower than round
      S = this.el.style;
    S.visibility = x > 0.01 ? '' : 'hidden';
    S.width = w.toFixed(2) + 'px';
    // it slides out from under the button
    S.translate = `${((1 - Math.min(1, x)) * (BUTTON + GAP)).toFixed(2)}px`;
    // a thing is seen only once the strip is wide enough to hold it whole
    for (const t of this.things()) {
      const whole = x > 0.999 && this.open,
        k = whole ? 1 : clamp((w - (this.full - t.left) - 8) / t.width + 1),
        on = k >= LEAST;
      t.seen?.(on ? k : 0);
      t.el.style.visibility = on ? '' : 'hidden';
      t.el.style.opacity = k < 0.8 ? clamp((k - LEAST) / 0.25).toFixed(3) : '';
      t.el.style.scale = on && k < 1 ? k.toFixed(4) : '';
    }
    this.drawn();
  }
}
// the seat of a round button: its twin in ink, seen or not
export function buttonSeat(button) {
  const s = new Seat(button.querySelector('.ink')),
    all = [0, 0, BUTTON, BUTTON];
  s.least = 0;
  s.size(BUTTON, BUTTON);
  s.to(all, true);
  s.to(null, true);
  return (on) => s.to(on ? all : null);
}
