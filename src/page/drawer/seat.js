// The one look of a chosen thing: a solid ink seat, fully round, under it. The same for tabs,
// moods, samples, eyes, bulbs and the round buttons.
// The seat is a layer of ink seen through a moving hole (clip-path), so it never fades: there is no
// grey in between, only ink on its way. Under a round sample it travels as a drop: the head
// hurries, a thinner tail follows underneath the others. Under words it is a pill whose front edge
// hurries.
import { Spring } from './spring.js';
const F = (v) => v.toFixed(2),
  P = (v) => F(v) + 'px',
  HEAD = [760, 48],
  TAIL = [430, 38];
export class Seat {
  constructor(layer) {
    this.el = layer;
    this.at = null;
    this.grow = 1;
    // it comes in at this size at once: smaller, it would be a dark dot inside the sample
    this.least = 0.7;
    const f = () => this.draw();
    // pill: left, top, right, bottom · drop: head x, y, tail x, y
    this.e = [0, 0, 0, 0].map(() => new Spring(0, f));
    this.s = new Spring(0, f, 520, 34);
    this.s.fine = 0.002;
  }
  // q: left, top, right, bottom of what is chosen. Null: nothing is
  to(q, now) {
    if (!q) {
      this.s.aim(0, now);
      return;
    }
    now ||= !this.at || (this.s.x < 0.02 && !this.s.to);
    const E = this.e;
    this.round = Math.abs(q[2] - q[0] - q[3] + q[1]) < 0.5;
    let aim = q;
    if (this.round) {
      const x = (q[0] + q[2]) / 2,
        y = (q[1] + q[3]) / 2;
      aim = [x, y, x, y];
      this.r = (q[2] - q[0]) / 2;
      E.forEach((s, i) => ([s.k, s.c] = i < 2 ? HEAD : TAIL));
    } else if (this.at)
      for (const i of [0, 1]) {
        const on = aim[i] > this.at[i];
        [E[i].k, E[i].c] = on ? TAIL : HEAD;
        [E[i + 2].k, E[i + 2].c] = on ? HEAD : TAIL;
      }
    this.at = aim;
    E.forEach((s, i) => s.aim(aim[i], now));
    this.s.aim(1);
  }
  draw() {
    const on = Math.max(0, this.s.x * this.grow),
      g = on < 0.02 ? 0 : this.least + (1 - this.least) * on,
      [a, b, c, d] = this.e.map((s) => s.x),
      W = this.W,
      H = this.H;
    let cut = 'inset(50%)';
    if (g >= 0.01 && !this.round) {
      const x = (a + c) / 2,
        y = (b + d) / 2,
        w = ((c - a) / 2) * g,
        h = ((d - b) / 2) * g;
      cut = `inset(${P(y - h)} ${P(W - x - w)} ${P(H - y - h)} ${P(x - w)} round 999px)`;
    } else if (g >= 0.01) {
      const far = Math.hypot(a - c, b - d),
        k = Math.min(1, far / (3 * this.r)),
        R = this.r * g * (1 - 0.3 * k),
        r = this.r * g * (1 - 0.72 * k);
      if (far < R - r + 0.6) cut = `circle(${P(R)} at ${P(a)} ${P(b)})`;
      else {
        const f = Math.atan2(b - d, a - c),
          t = Math.acos((r - R) / far),
          at = (x, y, r, z) => F(x + Math.cos(z) * r) + ' ' + F(y + Math.sin(z) * r);
        cut = `path("M${at(a, b, R, f - t)}A${F(R)} ${F(R)} 0 1 1 ${at(a, b, R, f + t)}L${at(c, d, r, f + t)}A${F(r)} ${F(r)} 0 0 1 ${at(c, d, r, f - t)}Z")`;
      }
    }
    if (cut !== this.cut) this.el.style.clipPath = this.cut = cut;
  }
  size(w, h) {
    this.W = w;
    this.H = h;
  }
}
