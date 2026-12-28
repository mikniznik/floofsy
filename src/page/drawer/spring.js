// Springs that keep their speed when the aim changes mid-way. One beat for all of them, and it
// sleeps when nothing moves.
const live = new Set();
let beat = 0,
  last = 0;
export const calm = matchMedia('(prefers-reduced-motion:reduce)');
function step(t) {
  // a frame can carry a time older than the wake-up: never step back
  const dt = Math.min(0.032, Math.max(0.001, (t - last) / 1000)),
    heard = new Set();
  last = t;
  for (const s of live) {
    s.move(dt);
    heard.add(s.f);
  }
  heard.forEach((f) => f());
  beat = live.size ? requestAnimationFrame(step) : 0;
}
export class Spring {
  // k stiffness, c damping (mass 1); f is called once a frame however many springs share it
  constructor(x, f, k = 420, c = 32) {
    Object.assign(this, { x, to: x, v: 0, f, k, c });
  }
  move(dt) {
    for (let i = 0, h = dt / 4; i < 4; i++) {
      this.v += ((this.to - this.x) * this.k - this.v * this.c) * h;
      this.x += this.v * h;
    }
    const e = this.fine || 0.02;
    if (Math.abs(this.v) < e * 12 && Math.abs(this.to - this.x) < e) {
      this.x = this.to;
      this.v = 0;
      live.delete(this);
    }
  }
  wake() {
    live.add(this);
    if (!beat) {
      last = performance.now();
      beat = requestAnimationFrame(step);
    }
  }
  aim(to, now) {
    this.to = to;
    if (now || calm.matches) {
      this.x = to;
      this.v = 0;
      live.delete(this);
      this.f();
    } else if (this.x !== to || this.v) this.wake();
    return this;
  }
  kick(v) {
    if (calm.matches) return;
    this.v += v;
    this.wake();
  }
  hold(x) {
    this.x = this.to = x;
    this.v = 0;
    live.delete(this);
    this.f();
  }
}
