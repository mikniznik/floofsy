// Fewer hairs and pixels when the device cannot keep up, and the good coat back when it can.
const TIERS = [
  { hairs: 30000, seg: 3, dpr: 1.5, every: 2, share: 0.3, lamp: 512 },
  { hairs: 42000, seg: 4, dpr: 1.8, every: 2, share: 0.4, lamp: 512 },
  { hairs: 72000, seg: 4, dpr: 2.2, every: 1, share: 0.55, lamp: 768 },
  { hairs: 100000, seg: 5, dpr: 2.4, every: 1, share: 0.8, lamp: 1024 },
  { hairs: 150000, seg: 7, dpr: 2.6, every: 1, share: 1, lamp: 1024 },
];
// close up the canvas gets a pixel for every pixel of the screen while the phone keeps up
const SHARP = [0, 2.5, 3];
const LATE = 19.5, // ms for a frame: more than a screen of 60 needs
  FINE = 17.8;

export class Quality {
  constructor() {
    this.phone = matchMedia('(pointer:coarse)').matches;
    this.best = this.tier = this.phone ? 2 : 4;
    this.sharp = 2;
    this.mean = 16.7;
    this.slow = this.quick = 0;
    this.trial = null;
    this.capped = false; // the device limits frames on purpose
    this.known = false; // it is known that a lighter coat helps
    this.climbed = -1e9;
    this.wait = 8; // seconds of good frames before the next step up
  }
  get now() {
    return TIERS[this.tier];
  }
  // a phone never draws more than it starts with
  get most() {
    return this.phone ? TIERS[this.best].hairs * 1.1 : TIERS[4].hairs;
  }
  // pixels of the canvas for one of the page
  ratio(near) {
    const { dpr } = this.now,
      want = near ? (this.phone ? Math.max(dpr, SHARP[this.sharp]) : 3) : dpr;
    return Math.min(want, Math.max(devicePixelRatio, this.phone ? 1 : 1.5));
  }
  // ms: how long the last frame took, n: its number. True when the canvas has to be made anew
  measure(ms, n, near) {
    if (ms > 250 || document.visibilityState !== 'visible' || n < 50) return false;
    this.mean += (Math.min(ms, 100) - this.mean) * 0.05;
    // Screens show whole frames only, so one small step can look useless. The test goes straight to
    // the lightest coat: faster there means the device is busy, so settle one step lower; no faster
    // means it limits frames on purpose, so keep the good coat
    if (this.trial) {
      if (++this.trial.n < 80) return false;
      const busy = this.mean < this.trial.was * 0.9;
      this.tier = busy ? this.trial.from - 1 : this.trial.from;
      this.capped = !busy;
      this.known = busy;
      this.trial = null;
      this.slow = -60;
      if (this.capped) this.sharp = 2;
      return true;
    }
    const late = this.mean > LATE && !this.capped;
    // close up pixels go first, hair stays
    if (late && near && this.phone && this.sharp) {
      if (++this.slow <= 40) return false;
      this.sharp--;
      this.slow = -30;
      return true;
    }
    // a device that was only busy for a moment gets its coat back
    if (this.mean < FINE && this.tier < this.best && !this.capped && !near) {
      if (++this.quick > this.wait * 60) {
        this.quick = this.slow = 0;
        this.climbed = n;
        this.tier++;
        this.known = true;
        return true;
      }
    } else this.quick = 0;
    if (late && this.tier > 0) {
      if (++this.slow <= 70) return false;
      this.slow = 0;
      if (this.known) {
        this.tier--;
        if (n - this.climbed < 600) this.wait = Math.min(240, this.wait * 2.5);
        this.slow = -60;
      } else {
        this.trial = { from: this.tier, was: this.mean, n: 0 };
        this.tier = 0;
      }
      return true;
    }
    if (this.slow > 0) this.slow = 0;
    return false;
  }
}
