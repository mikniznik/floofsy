// Behaviour: every value is a spring, so moods lean into each other. The filling has weight: feet
// are stiff, ends arrive late. There is no mouth: the whole body laughs, listens and thinks.
export const MOODS = ['resting', 'listening', 'thinking', 'laughing'];
// the poses of a limb in parts/bodies, by mood
const POSE = { resting: 'rest', listening: 'listen', thinking: 'think', laughing: 'laugh' };

class Spring {
  constructor(x, f = 2.2, z = 0.75) {
    this.x = this.t = x;
    this.v = 0;
    this.f = f;
    this.z = z;
  }
  step(dt) {
    const w = this.f * 6.2832,
      n = Math.max(1, Math.ceil((dt * w) / 0.35));
    dt /= n;
    for (let i = 0; i < n; i++) {
      this.v += (w * w * (this.t - this.x) - 2 * this.z * w * this.v) * dt;
      this.x += this.v * dt;
    }
    return this.x;
  }
}
const cl = (x, a, b) => Math.min(b, Math.max(a, x)),
  R = (a, b) => a + Math.random() * (b - a),
  S = Math.sin,
  TAU = 6.28319,
  WHIRL = 14; // radians a second
const BASE = {
  resting: {
    pitch: 0.01,
    roll: 0.012,
    stretch: 0.992,
    lid: 0.06,
    size: 1,
    breath: 0.011,
    rate: 0.23,
  },
  listening: {
    pitch: 0.13,
    roll: -0.1,
    stretch: 1.02,
    lid: 0,
    size: 1.09,
    breath: 0.004,
    rate: 0.2,
  },
  thinking: {
    pitch: -0.05,
    roll: 0.03,
    stretch: 1,
    lid: 0.24,
    size: 0.98,
    breath: 0.009,
    rate: 0.2,
  },
  laughing: { pitch: -0.02, roll: 0, stretch: 1, lid: 0, size: 1.04, breath: 0.004, rate: 0.5 },
};
// how much a body does of what when it laughs, 1 = as written below: back (leans away), shake (side
// to side), press (up and down), hop. A body says where it differs (laugh)
const LAUGH = { back: 1, shake: 1, press: 1, hop: 1 };
// the springs that follow a target worked out in every update
const LED = ['pitch', 'roll', 'yaw', 'stretch', 'arc', 'size', 'lid', 'breath'];

export class Motion {
  constructor() {
    const N = (x, f, z) => new Spring(x, f, z);
    this.state = 'resting';
    this.since = 0;
    this.s = {
      pitch: N(0, 1.5, 0.6),
      roll: N(0, 1.35, 0.6),
      yaw: N(0, 1.25, 0.7),
      stretch: N(1, 2.7, 0.42),
      arc: N(0, 3.4, 0.8),
      size: N(1, 2.6, 0.6),
      lid: N(0, 3.2, 0.9),
      gx: N(0, 7, 0.95),
      gy: N(0, 7, 0.95),
      breath: N(0.01, 1, 1),
      shiver: N(0, 1.5, 1),
    };
    this.t = 0;
    this.phase = 0;
    this.rate = 0.24;
    this.blinkT = 1.5;
    this.blink = 0;
    this.look = [0, 0];
    this.lookT = 0;
    this.pointer = null; // { x, y, t }: where the finger or the mouse is
    this.pet = 0; // being stroked, 0..1; petX: from which side
    this.calm = 1; // 0: the person asked for less motion
    this.burst = null;
    this.angle = this.angleV = this.whirlT = 0; // the whirl, in radians
    this.whirling = false;
  }
  body(body) {
    this.g = body;
    this.way = { ...LAUGH, ...body.laugh };
    this.gap = body.eye[2];
    this.pts = body.branches.map((b) =>
      b.rest.map((p, i) => {
        const u = i / (b.rest.length - 1);
        return p.map((x) => new Spring(x, 3.6 - 1.5 * u, 0.62 - 0.14 * u));
      }),
    );
  }
  set(state) {
    if (state === this.state) return;
    this.state = state;
    this.since = this.t;
    this.lookT = 0;
    this.burst = null;
    this.s.stretch.v += state === 'listening' ? 0.35 : state === 'laughing' ? 0.5 : 0.15;
    this.blinkT = Math.min(this.blinkT, 0.06);
  }
  poke(k) {
    this.s.stretch.v -= 0.45 * k;
    this.blinkT = Math.min(this.blinkT, 0.02);
  }
  // on its way to being someone else: it winds up a little, then whirls on the spot. When it is let
  // go it runs out: at least three quarters of a turn, a little too far, and back to its front
  whirl(on) {
    if (on === !!this.whirling || !this.calm) return;
    this.whirling = on;
    this.whirlT = 0;
    if (on) {
      this.s.stretch.v -= 0.5;
      this.blinkT = Math.min(this.blinkT, 0.05);
      return;
    }
    const turn = Math.max(1, Math.ceil(this.angle / TAU + 0.75));
    this.angle -= turn * TAU;
    this.s.stretch.v += 0.3;
  }
  // still far enough from its front to be seen in a picture
  get whirls() {
    return Math.abs(this.angle) + Math.abs(this.angleV) > 0.03;
  }
  turning(dt) {
    this.whirlT += dt;
    if (this.whirling) {
      const wind = this.whirlT < 0.13 && this.angle < 0.05 && this.angle > -0.4,
        to = wind ? -2.6 : WHIRL;
      this.angleV += (to - this.angleV) * (1 - Math.exp(-dt * (wind ? 22 : 9)));
      this.angle += this.angleV * dt;
      return;
    }
    for (let i = 0; i < 4; i++) {
      this.angleV += (-43 * this.angle - 9.2 * this.angleV) * (dt / 4);
      this.angle += this.angleV * (dt / 4);
    }
    if (Math.abs(this.angle) + Math.abs(this.angleV) < 0.002) this.angle = this.angleV = 0;
  }
  // where to look: the finger first, then the mind of the mood
  gaze(dt) {
    const st = this.state,
      live = this.pointer && this.t - this.pointer.t < 2.6;
    if ((this.lookT -= dt) < 0) {
      if (st === 'thinking') {
        this.look = [R(0.25, 0.5) * (Math.random() < 0.7 ? 1 : -1), R(0.3, 0.48)];
        this.lookT = R(1.8, 3.6);
      } else if (st === 'resting') {
        this.look =
          Math.random() < 0.5 ? [R(-0.05, 0.05), R(-0.03, 0.05)] : [R(-0.36, 0.36), R(-0.18, 0.2)];
        this.lookT = R(1.3, 3.6);
      } else {
        this.look = [R(-0.04, 0.04), R(-0.02, 0.04)];
        this.lookT = R(0.6, 1.6);
      }
      if (Math.abs(this.look[0]) > 0.22 && Math.random() < 0.4) this.blinkT = 0;
    }
    return live ? [cl(this.pointer.x, -0.55, 0.55), cl(this.pointer.y, -0.4, 0.45)] : this.look;
  }
  // bursts of ha-ha-ha, each of its own length and strength, with a breath between. Changes the
  // targets q; returns the shaking itself, its strength e and its time (4 shakes a second)
  laugh(q) {
    const t = this.t,
      W = this.way;
    let b = this.burst;
    if (!b || t > b.end) {
      b = this.burst = {
        at: t,
        n: b ? Math.floor(R(3, 7)) : 6,
        f: R(4.2, 4.8),
        k: b ? R(0.65, 1) : 1,
        side: b ? -b.side : 1,
        base: b ? b.base + b.n : 0,
        // mostly a short gasp with the eyes still smiling, now and then a longer one that looks at
        // you
        open: !!b && !b.open && Math.random() < 0.5,
      };
      b.len = b.n / b.f;
      b.end = t + b.len + (b.open ? R(0.6, 0.85) : R(0.26, 0.46));
    }
    const u = t - b.at,
      on = u < b.len,
      ph = b.base + Math.min(b.n, u * b.f),
      swell = b.k * cl(u / 0.07, 0, 1) * cl((b.len - u) / 0.12, 0, 1),
      e = on ? swell * (1 - (0.45 * u) / b.len) : 0,
      h = Math.max(0, S(ph * TAU)),
      c = this.calm ? 1 : 0.3;
    q.arc = on || !b.open ? 1 : 0.06;
    q.pitch += on ? -(0.13 + 0.05 * b.k) * W.back : 0.05;
    q.roll += on ? b.side * 0.07 * W.shake : 0;
    q.stretch += on ? -0.03 * W.press : 0.03;
    return {
      e,
      time: ph / 4,
      stretch: 0.034 * S(ph * TAU) * e * W.press * c,
      roll: 0.03 * S(ph * Math.PI) * e * W.shake * c,
      pitch: 0.022 * S(ph * TAU + 1) * e * c,
      hop: 0.012 * h * e * W.hop * c,
    };
  }
  blinking(dt) {
    this.blinkT -= dt;
    if (this.blinkT < 0) {
      this.closing = 0.0001;
      this.blinkT =
        Math.random() < 0.14 ? 0.26 : R(1.8, 5.2) * (this.state === 'listening' ? 1.4 : 1);
    }
    if (!this.closing) return;
    const k = (this.closing += dt);
    this.blink = k < 0.07 ? k / 0.07 : k < 0.1 ? 1 : Math.max(0, 1 - (k - 0.1) / 0.15);
    if (k > 0.26) this.closing = this.blink = 0;
  }
  // p0: pitch, roll, yaw, stretch · p1: breath, hop · points: every limb · face: for the eyes
  update(dt) {
    const s = this.s,
      st = this.state,
      b = BASE[st],
      calm = this.calm;
    this.t += dt;
    const t = this.t,
      T = t - this.since,
      q = { ...b, arc: 0 };
    this.phase += dt * (this.rate += (b.rate - this.rate) * Math.min(1, dt * 2));
    const breathe = S(this.phase * TAU) + 0.25 * S(this.phase * 2 * TAU - 0.6),
      [gx, gy] = this.gaze(dt);
    q.yaw = gx * (st === 'thinking' ? 0.8 : 0.42);
    q.pitch -= gy * 0.16;
    q.roll += gx * 0.05 + 0.012 * S(t * 0.63) * calm;
    q.yaw += 0.02 * S(t * 0.41 + 1) * calm;
    if (st === 'listening') {
      this.nod = (this.nod ?? 1.2) - dt;
      if (this.nod < 0) {
        this.nod = R(2.6, 5.5);
        s.pitch.v += 0.6;
      }
    }
    const ha =
      st === 'laughing' ? this.laugh(q) : { e: 0, time: T, stretch: 0, roll: 0, pitch: 0, hop: 0 };
    // sways, as one does while searching for a word
    if (st === 'thinking') {
      q.roll += 0.06 * S(T * 1.25) * calm;
      q.stretch += 0.008 * S(T * 1.25 + 1) * calm;
    }
    // being stroked: eyes close, the body leans into the hand
    if (this.pet > 0.02) {
      const k = Math.min(1, this.pet);
      q.lid = Math.max(q.lid, 0.62 * k);
      q.arc = Math.max(q.arc, 0.85 * k);
      q.stretch -= 0.012 * k;
      q.roll += 0.05 * k * (this.petX || 0);
    }
    this.blinking(dt);
    // whirling pulls it up and makes it lean into the turn
    this.turning(dt);
    const fast = cl(Math.abs(this.angleV) / WHIRL, 0, 1);
    q.stretch += 0.05 * fast;
    q.roll += 0.05 * fast;
    q.yaw *= 1 - fast;
    q.stretch += breathe * 0.0028;
    for (const k of LED) {
      s[k].t = q[k];
      s[k].step(dt);
    }
    s.gx.t = cl(gx * this.gap * 0.5, -0.034, 0.034);
    s.gy.t = cl(gy * 0.055, -0.02, 0.024);
    s.gx.step(dt);
    s.gy.step(dt);
    s.shiver.t = st === 'thinking' ? 0.35 * calm : 0;
    s.shiver.step(dt);
    // limbs: the pose of the mood, and what only this body does in it (moves)
    const P = this.g.branches.map((q) => q[POSE[st]].map((p) => [...p]));
    // listening settles and grows still
    this.g.moves?.[st]?.(P, st === 'listening' ? 1.4 - 1.4 * Math.exp(-T / 1.4) : ha.time, ha.e);
    const points = this.pts.map((limb, i) =>
      limb.map((p, j) =>
        p.map((spring, k) => {
          spring.t = P[i][j][k];
          return spring.step(dt);
        }),
      ),
    );
    const arc = cl(s.arc.x, 0, 1);
    return {
      p0: [s.pitch.x + ha.pitch, s.roll.x + ha.roll, s.yaw.x, s.stretch.x + ha.stretch],
      p1: [s.breath.x * breathe, Math.max(0, ha.hop)],
      shiver: s.shiver.x,
      whirl: this.angle,
      points,
      face: {
        st,
        T: ha.time,
        arc,
        size: s.size.x,
        lid: cl(s.lid.x, 0, 1) * (1 - arc),
        blink: this.blink * (1 - arc * 0.8),
        look: [s.gx.x / (this.gap * 0.5 || 1), s.gy.x / 0.055],
        calm,
      },
    };
  }
}
