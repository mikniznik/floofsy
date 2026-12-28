// The hand on the canvas: strokes are felt in space, a press dents the filling, a drag beside the
// creature turns it, two fingers or the wheel come closer.
import * as THREE from 'three';

const tmp = new THREE.Vector3(),
  tmp2 = new THREE.Vector3(),
  M = new THREE.Matrix4();
const TAP = 10; // pixels a finger may slip in a tap

export class Hand {
  // ready(): is there a creature to touch · onLamp, onWall: a tap on the lamp, on the empty room
  constructor({ shared, creature, motion, view, lamp, ready, onLamp, onWall }) {
    Object.assign(this, { shared, creature, motion, view, lamp, ready, onLamp, onWall });
    this.fingers = new Map();
    this.mode = null; // pet, turn
    this.last = null;
    this.tap = null; // { e, what }
    this.pinch = null; // { d, x, y }
    this.touch = { on: false, amount: 0, rest: null };
  }
  place(e) {
    return [e.clientX - this.left, e.clientY - this.top];
  }
  // what part of the skin is there: { rest, p, n, w }, or null
  hit(x, y) {
    const { creature, view } = this,
      ray = view.cast(x, y);
    let best = 1e9,
      out = null;
    for (const s of creature.points) {
      const p = creature.posed(tmp.copy(s.p), creature.blend(s.w, M)),
        t = tmp2.copy(p).sub(ray.origin).dot(ray.direction),
        d = ray.distanceSqToPoint(p),
        q = t + d * 45;
      if (d >= 0.0022 || q >= best) continue;
      best = q;
      out = { rest: s.p, p: p.clone(), n: s.n, w: s.w };
    }
    return out;
  }
  overLamp(e) {
    const wide = e.pointerType === 'mouse' ? 8 : 30;
    return this.lamp.hit(this.view.cast(...this.place(e)), this.view.pixel * wide);
  }
  // the creature looks at the finger
  gaze(e) {
    const { creature, view, motion } = this;
    if (!creature.eyes.places) return;
    const [x, y] = this.place(e);
    creature.eyes.centre(tmp).project(view.cam);
    const to = {
      x: Math.atan(((x / view.w) * 2 - 1 - tmp.x) * view.cam.aspect * 1.1),
      y: Math.atan((1 - (y / view.h) * 2 - tmp.y) * 0.9),
      t: motion.t,
    };
    // one look at nowhere would stay in the springs for good, and the creature would be gone
    if (Number.isFinite(to.x + to.y)) motion.pointer = to;
  }
  press(h) {
    this.shared.uTouch.value.set(h.p.x, h.p.y, h.p.z, 0.085);
    this.touch.rest = h.rest;
  }
  // something lands on the skin there: it gives way
  dent(rest, n, amount) {
    this.touch.rest = rest;
    this.touch.amount = amount;
    this.shared.uPokeDir.value.copy(n).negate();
  }
  step(dt) {
    const { touch } = this;
    touch.amount += ((touch.on ? 1 : 0) - touch.amount) * (1 - Math.exp(-dt * (touch.on ? 14 : 5)));
    if (touch.rest)
      this.shared.uPoke.value.set(touch.rest.x, touch.rest.y, touch.rest.z, touch.amount * 0.03);
  }
  listen(canvas) {
    const on = (type, f, more) => canvas.addEventListener(type, (e) => this.ready() && f(e), more);
    on('pointerdown', (e) => this.down(canvas, e));
    on('pointermove', (e) => this.move(canvas, e));
    for (const type of ['pointerup', 'pointercancel'])
      canvas.addEventListener(type, (e) => this.up(e));
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.view.zoomTo(this.view.zoom * Math.exp(-e.deltaY * 0.0012));
      },
      { passive: false },
    );
    const r = canvas.getBoundingClientRect();
    this.left = r.left;
    this.top = r.top;
  }
  down(canvas, e) {
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {}
    this.fingers.set(e.pointerId, e);
    const h = this.hit(...this.place(e)),
      way = this.view.ray.ray.direction.clone(),
      alone = this.fingers.size === 1;
    this.tap = !h && alone ? { e, lamp: this.overLamp(e) } : null;
    this.mode = h ? 'pet' : 'turn';
    this.last = e;
    if (h) {
      this.touch.on = true;
      this.press(h);
      this.shared.uPokeDir.value.copy(h.n).negate().addScaledVector(way, 0.6).normalize();
      this.motion.poke(0.7);
    }
    this.gaze(e);
  }
  move(canvas, e) {
    const { fingers, view } = this;
    this.gaze(e);
    if (e.pointerType === 'mouse' && !fingers.size) {
      const c = this.overLamp(e) ? 'pointer' : '';
      if (canvas.style.cursor !== c) canvas.style.cursor = c;
    }
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, e);
    if (fingers.size === 2) return this.spread();
    if (!this.last) return;
    const dx = e.clientX - this.last.clientX,
      dy = e.clientY - this.last.clientY;
    if (this.mode === 'turn') {
      view.spin = -dx * 0.007;
      view.orbit += view.spin;
    }
    if (this.mode === 'pet') this.stroke(e, dx, dy);
    this.last = e;
  }
  spread() {
    const [a, b] = [...this.fingers.values()],
      now = {
        d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
        x: (a.clientX + b.clientX) / 2,
        y: (a.clientY + b.clientY) / 2,
      },
      was = this.pinch;
    if (was) {
      this.view.zoomTo((this.view.zoom * now.d) / was.d);
      this.view.carry(now.x - was.x, now.y - was.y);
    }
    this.pinch = now;
  }
  stroke(e, dx, dy) {
    const h = this.hit(...this.place(e)),
      k = 1.3 / Math.max(8, e.timeStamp - this.last.timeStamp),
      m = this.view.cam.matrixWorld.elements,
      { motion, creature } = this;
    if (!h) return;
    this.shared.uTouchV.value
      .addScaledVector(tmp.set(m[0], m[1], m[2]), dx * k)
      .addScaledVector(tmp.set(m[4], m[5], m[6]), -dy * k)
      .clampLength(0, 2.4);
    this.press(h);
    motion.pet = Math.min(1.2, motion.pet + Math.hypot(dx, dy) * 0.006);
    motion.petX = Math.sign(h.rest.x - creature.mid.x) || 0;
  }
  up(e) {
    const { tap } = this;
    if (tap && tap.e.pointerId === e.pointerId && e.type === 'pointerup') {
      const far = Math.hypot(e.clientX - tap.e.clientX, e.clientY - tap.e.clientY);
      if (tap.lamp && far < TAP) this.onLamp();
      if (!tap.lamp && far < TAP - 2 && e.timeStamp - tap.e.timeStamp < 280) this.onWall();
    }
    this.tap = this.pinch = this.mode = null;
    this.fingers.delete(e.pointerId);
    this.touch.on = false;
  }
}
