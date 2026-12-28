// The camera: what is in the picture and how large. The picture is a stage that never changes: a spot
// for the creature and the lamp beside it, always in the same place and of the same size. Every body
// is measured against the spot (k), and the whole stage, with its lamp, is made to that measure: so
// a small body and a wide one both fill the spot and nothing round them moves. How high the
// controls stand is taken as it is this moment, so camera and controls move as one.
import * as THREE from 'three';

const LOW = 0.135, // how much the camera looks down
  NEAREST = 0.55, // the closest view, in units of the body's height
  // the spot: its width on a wide screen and on a phone, and its height
  SPOT = [1.14, 1.02],
  HIGH = 1.03;
const cl = (x, a, b) => Math.min(b, Math.max(a, x)),
  mix = (a, b, k) => a + (b - a) * k,
  tmp = new THREE.Vector3(),
  ndc = new THREE.Vector2();

export class View {
  // free(): what the controls cover { top, bottom, side } in pixels; lift: the part of bottom that
  // moves, and live(): how much of it is there now
  constructor({ creature, lamp, free, live }) {
    Object.assign(this, { creature, lamp, free, live });
    this.cam = new THREE.PerspectiveCamera(15.6, 1, 0.5, 40);
    this.ray = new THREE.Raycaster();
    this.w = this.h = 0;
    this.home = 0; // the turn a body is shown at; orbit: what the hand adds to it
    this.orbit = 0;
    this.spin = 0;
    this.zoom = 1;
    this.pan = { x: 0, y: 0 };
    this.near = false; // close up
    this.span = { x0: -1, x1: 1, y1: 1 };
    this.now = { x: 0, y: 0.5, h: 1.6, off: 0, side: 0 }; // what the camera shows
    this.box = { x0: -0.5, x1: 0.5, y1: 1, tall: 1, k: 1, x: 0, side: 0, top: 0, foot: 0 };
    this.to = { ...this.box };
    this.lift = 0;
    this.slope = 2 * Math.tan((this.cam.fov * Math.PI) / 360);
  }
  get turn() {
    return this.home + this.orbit;
  }
  size(w, h) {
    this.w = w;
    this.h = h;
    this.cam.aspect = w / h;
  }
  // a new body is seen from its own front
  greet(home) {
    this.home = home;
    this.orbit = this.spin = 0;
    this.zoom = 1;
    this.pan.x = this.pan.y = 0;
  }
  frameBox(B, lift) {
    const { w, h, now } = this,
      bottom = B.foot + lift,
      fw = w - B.side,
      fh = Math.max(80, h - B.top - bottom);
    now.h = Math.max(
      ((B.y1 * 1.17 + 0.07 * B.k) * h) / (fh * 0.94),
      (((B.x1 - B.x0) * 1.1) / (fw * 0.955)) * h,
      ((B.tall * 1.09 + 0.1 * B.k) * h) / (fh * 0.94),
    );
    now.x = (B.x0 + B.x1) / 2;
    now.y = Math.max(B.y1, B.tall) * 0.5;
    now.off = (bottom - B.top) / 2;
    now.side = B.side / 2;
  }
  // bulk: how far the coat stands out · now: at once · picture: for a picture, without controls ·
  // alone: without the lamp
  fit(bulk, { now, picture, alone } = {}) {
    const m = this.creature;
    if (!m.coat) return;
    const R = picture ? { top: 0, bottom: 0, side: 0, lift: 0 } : this.free(),
      c = Math.cos(this.home),
      s = Math.sin(this.home);
    let x0 = 9,
      x1 = -9,
      y1 = 0;
    m.points.forEach(({ p }) => {
      const x = p.x * c - p.z * s,
        near = 1 + (p.x * s + p.z * c) / 7;
      x0 = Math.min(x0, (x - bulk) * near);
      x1 = Math.max(x1, (x + bulk) * near);
      y1 = Math.max(y1, (p.y + bulk) * near);
    });
    this.span = { x0, x1, y1 };
    const [left, right] = m.body.room || [0, 0],
      tall = tallest(m.body);
    x0 -= left;
    x1 += right;
    const own = { x0, x1, y1, tall, k: 1, x: 0 };
    if (!alone) {
      if (!picture) {
        const wide = (this.w - R.side) / (this.h - R.top - R.bottom);
        this.narrow = cl((1.15 - wide) / 0.35, 0, 1);
        this.lamp.place(this.narrow, now);
      }
      const w = mix(...SPOT, this.narrow),
        k = Math.max((x1 - x0) / w, (y1 + (m.body.hang || 0)) / HIGH, tall / 1.3),
        x = (x0 + x1) / 2,
        S = { x0: -w / 2, x1: w / 2, y1: HIGH };
      this.lamp.reach((p, r) => {
        const near = 1 + p.z / 7;
        S.x0 = Math.min(S.x0, (p.x - r) * near);
        S.x1 = Math.max(S.x1, (p.x + r) * near);
        S.y1 = Math.max(S.y1, (p.y + r) * near);
      });
      Object.assign(own, { x0: x + S.x0 * k, x1: x + S.x1 * k, y1: S.y1 * k, tall: 0, k, x });
    }
    this.to = { ...own, side: R.side, top: R.top, foot: R.bottom - R.lift };
    if (now) {
      this.box = { ...this.to };
      this.lift = R.lift;
    }
    if (now || picture) this.frameBox(this.to, R.lift);
  }
  // one step of the glide (dt 0: only the camera). calm: the controls are followed without it
  step(dt, calm) {
    if (dt) {
      const k = 1 - Math.exp(-dt * 9),
        up = this.live();
      for (const q in this.box) this.box[q] += (this.to[q] - this.box[q]) * k;
      this.lift = calm ? up : this.lift + (up - this.lift) * k;
      this.frameBox(this.box, this.lift);
    }
    const { cam, now, zoom, pan, turn: a, w, h } = this,
      { mid } = this.creature,
      D = now.h / zoom / this.slope,
      f = cl(zoom - 1, 0, 1);
    if (zoom < 1.02) pan.x = pan.y = 0;
    const x = now.x * (1 - f) + (mid.x + pan.x) * f,
      y = now.y + (mid.y + pan.y - now.y) * f;
    tmp.set(x * Math.cos(a), y, -x * Math.sin(a));
    cam.position.set(
      tmp.x + Math.sin(a) * Math.cos(LOW) * D,
      y + Math.sin(LOW) * D,
      tmp.z + Math.cos(a) * Math.cos(LOW) * D,
    );
    cam.lookAt(tmp);
    cam.setViewOffset(w, h, now.side, now.off * (1 - f * 0.4), w, h);
    cam.updateMatrixWorld();
    this.lamp.pose(dt, this.box.k, this.box.x, this.home);
  }
  // has the camera come close, or gone back? The two limits keep it from flickering
  crossed() {
    if (this.near === this.zoom > (this.near ? 1.25 : 1.4)) return false;
    this.near = !this.near;
    return true;
  }
  // the hand lets go: it runs on, then comes home
  drift(dt, held) {
    this.spin *= Math.exp(-dt * 4);
    this.orbit += this.spin * dt * 30;
    if (!held)
      this.orbit -= this.orbit * (1 - Math.exp(-dt * (Math.abs(this.orbit) > 0.02 ? 0.55 : 2)));
  }
  zoomTo(z) {
    this.zoom = Math.min(Math.max(1.5, this.now.h / NEAREST), Math.max(0.85, z));
  }
  // two fingers also carry the picture, so that a foot can be brought to the middle
  carry(dx, dy) {
    const { pan, span } = this,
      { mid } = this.creature,
      k = this.pixel / cl(this.zoom - 1, 0.35, 1);
    pan.x = cl(pan.x - dx * k, span.x0 - mid.x, span.x1 - mid.x);
    pan.y = cl(pan.y + dy * k, 0.04 - mid.y, span.y1 - mid.y);
  }
  // one pixel of the page, in units of the scene
  get pixel() {
    return this.now.h / this.zoom / this.h;
  }
  // from the page into the scene, and back
  cast(x, y) {
    this.ray.setFromCamera(ndc.set((x / this.w) * 2 - 1, 1 - (y / this.h) * 2), this.cam);
    return this.ray.ray;
  }
  spot(p) {
    tmp.copy(p).project(this.cam);
    return { x: ((tmp.x + 1) / 2) * this.w, y: ((1 - tmp.y) / 2) * this.h };
  }
}
// the highest point of a body in any of its poses. A body that jumps higher says so (tall)
const tallest = (body) => {
  let y = body.tall || 0;
  for (const b of body.branches)
    for (const pose of ['rest', 'listen', 'think', 'laugh'])
      for (const p of b[pose]) y = Math.max(y, p[1] + p[3]);
  return y;
};
