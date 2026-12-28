// Words in a round bar, tabs and moods, each with its twin in ink. The seat is a pill.
import { Seat } from './seat.js';

export class Words extends Seat {
  constructor(bar) {
    super(bar.querySelector('.ink'));
    this.bar = bar;
    this.v = this.was = ''; // the chosen word, and the one whose place is kept when there is none
    // a word gives way together with its twin
    bar.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('button');
      if (b) this.both(b.dataset.v).forEach((q) => q.classList.add('press'));
    });
    for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => this.release());
  }
  both(v) {
    return this.bar.querySelectorAll(`[data-v="${v}"]`);
  }
  button(v) {
    return this.bar.querySelector(`button[data-v="${v}"]`);
  }
  release() {
    this.bar.querySelectorAll('.press').forEach((q) => q.classList.remove('press'));
  }
  mark(v) {
    this.v = v;
    this.bar.querySelectorAll('button').forEach((b) => {
      const on = b.dataset.v === v;
      b.setAttribute('aria-pressed', on);
      b.tabIndex = on || (!v && !b.previousElementSibling) ? 0 : -1;
    });
  }
  place(now) {
    const b = this.button(this.v || this.was);
    this.size(this.bar.clientWidth, this.bar.clientHeight);
    if (!b) return;
    const { offsetLeft: x, offsetTop: y, offsetWidth: w, offsetHeight: h } = b;
    this.to([x, y, x + w, y + h], now);
  }
  redraw(grow) {
    this.grow = grow;
    if (this.at) this.draw();
  }
}
