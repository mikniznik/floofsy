// A new colour comes as a drop: it lands on the front of the body and spreads over the coat from
// there. Without a drop the whole coat takes the colour at once.
import * as THREE from 'three';

const TIME = 0.42, // seconds
  FROM = 0.15,
  REACH = 2.4;
// where to look for a place to land, in pixels from the middle of the face: low on the front first
const PLACES = [
  [0, 46],
  [0, 24],
  [-55, 34],
  [55, 34],
  [0, -26],
  [0, 0],
];

export class Spread {
  constructor({ shared, creature, view, hand }) {
    Object.assign(this, { u: shared, creature, view, hand });
    this.to = new THREE.Color(1, 0, 0);
    this.t = 9;
    this.spot = null; // looked for once a body, then only carried along with it
  }
  // the colour to come. now: it is there already
  aim(color, now) {
    this.to.set(color);
    if (!now) return;
    this.u.uFlow.value.w = 0;
    this.u.uC.value.copy(this.to);
  }
  land(p) {
    if (this.t < TIME) return; // one is on its way: it takes the new hue
    this.u.uC0.value.copy(this.u.uC.value);
    this.u.uC1.value.copy(this.to);
    this.u.uFlow.value.set(p.x, p.y, p.z, FROM);
    this.t = 0;
  }
  step(dt, k) {
    const { uC, uC0, uC1, uFlow } = this.u,
      F = uFlow.value;
    if (F.w <= 0) {
      uC.value.lerp(this.to, k);
      this.t = 9;
      return;
    }
    this.t += dt;
    const t = Math.min(1, this.t / TIME);
    uC1.value.lerp(this.to, 1 - Math.exp(-dt * 16));
    F.w = FROM + (REACH - FROM) * (1 - (1 - t) ** 1.6);
    uC.value.lerpColors(uC0.value, uC1.value, t * t * (3 - 2 * t));
    if (t === 1) {
      uC.value.copy(uC1.value);
      F.w = 0;
    }
  }
  // the place where a drop lands, in the scene and on the page
  target() {
    const { creature, view } = this;
    if (this.spot?.id !== creature.id) this.spot = { id: creature.id, ...this.search() };
    const { spot } = this;
    if (spot.w) spot.p = creature.posed(spot.rest.clone(), creature.blend(spot.w));
    return { ...spot, ...view.spot(spot.p) };
  }
  search() {
    const { hand, view, creature } = this,
      { x, y } = view.spot(creature.mid);
    for (const [a, b] of PLACES) {
      const h = hand.hit(x + a, y + b);
      if (h && hand.hit(x + a - 13, y + b) && hand.hit(x + a + 13, y + b + 8)) return h;
    }
    const mid = creature.mid.clone();
    return { p: mid, rest: mid, n: new THREE.Vector3(0, 0, 1) };
  }
}
