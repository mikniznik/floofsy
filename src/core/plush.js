// The creature as one thing: a canvas, a state, and what can be done with it. It knows nothing of
// the page. Whoever shows it is told through `on`, and says through on.free and on.live what part
// of the canvas is covered.
//
//   const plush = createPlush(canvas, { shape: 'cat' }, { change() {} });
//   await plush.start();
//   plush.set({ material: 'cord', color: '#1fae74' });
//   const blob = await plush.exportPNG({ background: false });
import * as THREE from 'three';
import { BODIES } from '../parts/bodies/index.js';
import { wallFor } from '../parts/colors.js';
import { LENGTHS, MATERIALS } from '../parts/materials.js';
import { Creature } from './creature.js';
import { Hand } from './hand.js';
import { Lamp } from './lamp.js';
import { Motion } from './motion.js';
import { Quality } from './quality.js';
import { Spread } from './spread.js';
import { View } from './view.js';
import { bytesOf, fetchBody, pause } from './files.js';
import { hand as busyHand } from './idle.js';
import { makePaper } from './paper.js';
import { makeRenderer } from './renderer.js';
import { makeShared } from './light.js';
import { OPENING } from './state.js';
import { takePicture } from './picture.js';

const nothing = () => {};
const LOOK = ['shape', 'material', 'length', 'color', 'eyes', 'eyeColor'];
const lookOf = (s) => Object.fromEntries(LOOK.filter((k) => k in s).map((k) => [k, s[k]]));

export function createPlush(canvas, state = {}, on = {}) {
  on = {
    free: () => ({ top: 0, bottom: 0, side: 0, lift: 0 }), // covered: see View
    live: () => 0,
    change: nothing, // the state is another one
    busy: nothing, // (yes) the canvas stands still while a body is put on
    waiting: nothing, // (shape or null) its file is on the way
    failed: nothing, // (shape) its file did not come
    lost: nothing, // (retry) no 3D: 'taken' it may come back, 'none' it will not
    back: nothing, // 3D is here again
    heat: nothing, // (0..1) of the lamp
    drawn: nothing, // (n) the n-th picture is on the canvas
    tapLamp: nothing,
    tapWall: nothing,
    ...on,
  };
  const opening = { ...OPENING, ...state },
    shared = makeShared(),
    scene = new THREE.Scene(),
    quality = new Quality(),
    motion = new Motion(),
    creature = new Creature(shared, scene, quality.most),
    lamp = (creature.lamp = new Lamp(shared, scene)),
    view = new View({ creature, lamp, free: () => on.free(), live: () => on.live() }),
    paper = makePaper(shared, view.cam, lamp.paper),
    wall = new THREE.Color(1, 1, 1),
    wallTo = new THREE.Color(1, 1, 1);
  scene.add(paper.mesh);
  motion.calm = lamp.calm = matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 1;
  motion.set(opening.mood);
  lamp.set(opening.lamp, opening.lampColor);

  let renderer = null,
    alive = false, // there is 3D
    started = false,
    busy = false, // a body is being put on: nothing is drawn and the last picture stays
    late = false, // the page changed its size meanwhile
    look = lookOf(opening), // what is on the stage, or on its way there
    want = null, // a body whose file is not here yet, and what comes with it
    turn = 0, // counts the bodies asked for: only the last one matters
    queue = Promise.resolve(),
    frames = 0,
    last = performance.now(),
    drops = 0,
    flying = 0,
    heat = -1;

  const hand = new Hand({
      shared,
      creature,
      motion,
      view,
      lamp,
      // before the first picture nothing has its place yet, not even the camera
      ready: () => alive && !!creature.coat && !busy && frames > 0,
      onLamp: () => on.tapLamp(),
      onWall: () => on.tapWall(),
    }),
    spread = new Spread({ shared, creature, view, hand });

  // ---- sizes
  const lengthOf = (material, length) => MATERIALS[material].len || LENGTHS[length].len,
    worn = () => creature.coat?.id || 'fur',
    pile = () => lengthOf(worn(), look.length),
    bulk = () => {
      const d = MATERIALS[look.material];
      return (d.shell ? d.puff : 0) + lengthOf(look.material, look.length) * 0.5;
    },
    fit = (how) => view.fit(bulk(), how);
  function hairs() {
    const { hairs, seg, share } = quality.now;
    creature.coat?.amount(share, Math.round(hairs * (look.length === 'short' ? 1.1 : 1)), seg);
  }
  function resize() {
    if (busy && started) {
      late = true;
      return;
    }
    late = false;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(quality.ratio(view.near));
    renderer.setSize(w, h, false);
    creature.glass.size(canvas.width, canvas.height, quality.tier, w);
    view.size(w, h);
    if (lamp.rt?.width !== quality.now.lamp) lamp.target(quality.now.lamp);
    hairs();
    fit();
  }

  // ---- the state
  const stateNow = () => ({
    ...look,
    ...want?.look,
    shape: want?.shape || look.shape,
    lamp: lamp.on,
    lampColor: lamp.color,
    mood: motion.state,
  });
  const onStage = () => alive && creature.coat && creature.id === look.shape;
  function wear(now) {
    if (now || !flying) {
      spread.aim(look.color, now);
      wallTo.set(wallFor(look.color));
    }
    if (now) {
      flying = 0;
      wall.copy(wallTo);
    }
    creature.eyes.tint(look.eyeColor);
    creature.eyes.set(look.eyes);
    hairs();
    fit();
    if (worn() !== look.material) redress();
  }
  async function redress() {
    await creature.ready(look.material, renderer, view.cam);
    if (!(await creature.dress(look.material))) return;
    shared.uLen.value = pile();
    hairs();
    fit();
    motion.s.stretch.v += 0.35;
  }
  function setLook(part) {
    if ('color' in part) flying = 0; // a drop still in the air lands on nothing
    look = { ...look, ...part };
    // the hand's choice beats what came with a body that is still on its way
    if (want) for (const k in part) delete want.look[k];
    if (onStage()) {
      wear();
      motion.s.stretch.v += 0.35;
    }
    on.change();
  }
  // Until the file of a body is here the old one stays, whole, and still takes colours and strokes.
  // False: it did not come, or another was asked for meanwhile
  async function show(shape, part = {}) {
    const mine = ++turn;
    let felt = false;
    if (started && alive && creature.coat) motion.whirl(true); // until the new body is here
    want = null;
    on.waiting(null);
    if (alive && !bytesOf(shape)) {
      want = { shape, look: { ...part } };
      const mineToo = want;
      on.change();
      if (motion.calm && creature.coat) motion.poke(0.7);
      felt = true;
      const slow = setTimeout(() => mine === turn && on.waiting(shape), 250);
      try {
        await fetchBody(shape);
      } catch (e) {
        if (mine !== turn) return false;
        motion.whirl(false);
        want = null;
        if (!creature.coat) throw e;
        on.change();
        on.failed(shape);
        return false;
      } finally {
        clearTimeout(slow);
        if (mine === turn) on.waiting(null);
      }
      if (mine !== turn) return false;
      want = null;
      part = mineToo.look;
    }
    look = { ...look, ...part, shape };
    on.change();
    if (!alive) return false;
    // the old body stays, and has felt it, until the new one is ready
    if (started) {
      flying = 0;
      if (motion.calm && !felt) motion.poke(0.7);
      await Promise.all([
        creature.prepare(shape, bytesOf(shape), look.material),
        creature.ready(look.material, renderer, view.cam),
      ]);
      if (mine !== turn) return false;
    }
    busy = true;
    on.busy(true);
    try {
      queue = queue.catch(nothing).then(async () => {
        if (mine !== turn) return;
        await creature.load(shape, bytesOf(shape));
        lamp.join(creature);
        motion.body(BODIES[shape]);
      });
      await queue;
      if (mine !== turn) return false;
      await creature.dress(look.material);
      if (mine !== turn) return false;
      view.greet((BODIES[shape].turn * Math.PI) / 180);
      motion.s.stretch.v += 0.5;
      shared.uLen.value = pile();
      wear(true);
      fit({ now: true });
      frames = 0;
      return true;
    } finally {
      if (mine === turn) {
        motion.whirl(false);
        busy = false;
        on.busy(false);
        if (late) resize();
      }
    }
  }
  // any part of the state. Only what is named changes. Resolves when a new body stands there
  async function set(part) {
    if ('mood' in part) motion.set(part.mood);
    if ('lamp' in part || 'lampColor' in part) {
      const was = lamp.on;
      lamp.set(part.lamp ?? lamp.on, part.lampColor ?? lamp.color);
      if (started && lamp.on !== was) lamp.click(lamp.on);
      on.change();
    }
    const { shape, ...rest } = lookOf(part);
    if (shape && shape !== (want?.shape || look.shape)) {
      if (!want || shape !== look.shape) return show(shape, rest);
      // back to the one on the stage
      turn++;
      want = null;
      motion.whirl(false);
      on.waiting(null);
      on.change();
    }
    if (Object.keys(rest).length) setLook(rest);
    if (started && ('eyes' in rest || 'eyeColor' in rest)) motion.blinkT = 0.25;
    return true;
  }
  // A colour that comes as a drop: fly(to) brings it to to.x, to.y on the canvas and resolves when
  // it is there. The body gives way under it, and from there it spreads over the coat
  async function drop(color, fly) {
    if (!onStage() || !motion.calm || busy) return setLook({ color });
    const to = spread.target(),
      mine = (flying = ++drops);
    look = { ...look, color };
    if (want) delete want.look.color;
    on.change();
    await fly(to);
    if (!flying) return; // another body came meanwhile, already in this colour
    // under a quick hand every drop lands, the last one stays
    if (mine === flying) flying = 0;
    spread.aim(color);
    wallTo.set(wallFor(color));
    spread.land(to.p);
    motion.poke(0.8);
    hand.dent(to.rest, to.n, 0.8);
  }

  // ---- one picture
  // how near the camera is: finer hair, rounder thread. px: height of the canvas
  function comeNear(px) {
    const far = view.cam.position.distanceTo(creature.mid);
    creature.coat.look(view.slope * far, px, far, view.cam);
  }
  function step(dt) {
    shared.uTime.value = (shared.uTime.value + dt) % 1000;
    shared.uDt.value = dt;
    if (hand.mode !== 'turn') view.drift(dt, hand.fingers.size);
    motion.pet *= Math.exp(-dt * 1.1);
    const o = motion.update(dt),
      k = 1 - Math.exp(-dt * 9);
    shared.uP0.value.set(...o.p0);
    shared.uP1.value.set(...o.p1, ...creature.glass.gel(dt, o, motion.calm));
    shared.uShiver.value = o.shiver;
    shared.uWhirl.value = o.whirl;
    spread.step(dt, k);
    wall.lerp(wallTo, k);
    const len = (shared.uLen.value += (pile() - shared.uLen.value) * k);
    shared.uLay.value = 0.62 + len * 2.2;
    lamp.step(dt, wall);
    if (frames === 40) spread.target(); // looked for in a quiet moment
    if (heat !== lamp.heat) on.heat((heat = lamp.heat));
    hand.step(dt);
    creature.setJoints(o.points);
    creature.eyes.update(o.face, dt);
    if (!hand.fingers.size && view.crossed()) resize();
    view.step(dt, !motion.calm);
    paper.follow(view.turn);
    shared.uTouchV.value.multiplyScalar(Math.exp(-dt * 13));
    comeNear(canvas.height);
    renderer.info.reset();
    creature.step(renderer, frames % quality.now.every === 0 || frames < 4);
    draw(dt);
  }
  function draw(dt) {
    creature.glass.render(renderer, scene, view.cam, creature.eyes, dt);
    renderer.setRenderTarget(null);
    renderer.setClearColor(0, 1);
    renderer.render(scene, view.cam);
  }
  function tick(now) {
    const ms = now - last;
    last = now;
    frames++;
    if (quality.measure(ms, frames, view.near)) resize();
    step(Math.min(0.05, Math.max(0.001, ms / 1000)));
    on.drawn(frames);
  }
  const beat = (now) => {
    requestAnimationFrame(beat);
    if (!alive || busy || !creature.coat) return;
    try {
      tick(now);
    } catch {
      alive = false;
      on.lost('none');
    }
  };

  // ---- the machine
  function machine() {
    const old = canvas;
    canvas = old.cloneNode(true);
    old.replaceWith(canvas);
    renderer?.dispose();
    renderer = makeRenderer(canvas);
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      alive = false;
      on.lost('taken');
    });
    canvas.addEventListener('webglcontextrestored', () => canvas.isConnected && revive());
    hand.listen(canvas);
    alive = true;
  }
  // a new renderer: what was drawn once per renderer went with the old one
  async function revive() {
    try {
      machine();
    } catch {
      return false;
    }
    on.back();
    try {
      resize();
      await show(look.shape);
      resize();
    } catch {}
    return true;
  }
  // false: there is no 3D here
  async function start() {
    try {
      machine();
      resize();
      await show(look.shape);
      resize();
      fit({ now: true });
      requestAnimationFrame(beat);
    } catch {
      alive = false;
    }
    started = true;
    if (alive) settleIn();
    return alive;
  }
  // everything that is needed later is made ready in quiet moments
  async function settleIn() {
    await pause(700);
    if (alive) lamp.warm(renderer, scene, view.cam, creature);
    await pause(800);
    if (alive) await creature.eyes.warm(renderer, view.cam);
    for (const id in MATERIALS) {
      if (!alive) return;
      await creature.ready(id, renderer, view.cam);
      await pause(200);
    }
  }

  // ---- the picture to keep
  // a body or a material that is chosen but not on the stage yet
  const coming = () =>
    want || busy || creature.id !== look.shape || worn() !== look.material || flying;
  // everything chosen is there, has its front to us after the whirl, and the eyes are open. False: it takes too long
  async function settled() {
    for (let i = 0; (i < 80 || want) && coming(); i++) await pause(50);
    if (coming()) return false;
    for (let i = 0; i < 60 && motion.whirls; i++) await pause(50);
    motion.blinkT = Math.max(motion.blinkT, 0.6);
    for (let i = 0; i < 16 && motion.closing; i++) await pause(25);
    // what the page shows meanwhile is seen before the long work starts
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 90)));
    return !coming();
  }
  // background: false leaves only the creature and its soft shadow. Null: nothing to take. All is
  // drawn before the page gets another turn, so no frame comes in between
  async function exportPNG({ background = true } = {}) {
    if (!alive || !creature.coat || !(await settled())) return null;
    const { w, h, cam } = view,
      scale = (quality.phone ? 2048 : 2880) / Math.max(w, h),
      width = Math.round((w * scale) / 2) * 2,
      height = Math.round((h * scale) / 2) * 2,
      was = view.to;
    let file;
    try {
      if (!background) lamp.leave(true);
      if (view.zoom < 1.05) fit({ picture: true, alone: !background }); // a close-up stays as it is
      renderer.setPixelRatio(1);
      renderer.setSize(width, height, false);
      creature.glass.size(width, height, quality.tier, width);
      shared.uLine.value *= (2 * width) / w; // each quarter is drawn at twice its size
      view.step(0);
      creature.coat.seen = null; // the hairs of this view, not of the screen's
      comeNear(height);
      if (!background) creature.shade(renderer);
      const x0 = cam.view.offsetX,
        y0 = cam.view.offsetY,
        whole = () => {
          cam.setViewOffset(w, h, x0, y0, w, h);
          paper.follow(view.turn);
          creature.glass.render(renderer, scene, cam, creature.eyes, 0);
        };
      whole();
      file = takePicture({
        width,
        height,
        draw(x, y) {
          cam.setViewOffset(w, h, x0 + (x * w) / 2, y0 + (y * h) / 2, w / 2, h / 2);
          paper.part(x, y);
          paper.follow(view.turn);
          renderer.setRenderTarget(null);
          renderer.setClearColor(0, 1);
          renderer.render(scene, cam);
          return canvas;
        },
        ground: background
          ? null
          : (v) => {
              paper.cut(v);
              if (creature.glass.K) whole();
            },
      });
    } finally {
      paper.cut(-1);
      lamp.leave(false);
      view.to = was;
      creature.coat.seen = null;
      frames = Math.min(frames, 1); // the shadows are drawn again
      resize();
      tick(performance.now());
    }
    return file;
  }

  return {
    get state() {
      return stateNow();
    },
    get canvas() {
      return canvas;
    },
    get alive() {
      return alive;
    },
    calm: !motion.calm,
    start,
    revive,
    set,
    drop,
    exportPNG,
    resize: () => alive && resize(),
    // what the controls cover has changed
    fit: (now) => alive && fit({ now }),
    blink: () => (motion.blinkT = 0),
    // nobody waits for the work that is done while the hand is on the page
    rest: (ms) => (busyHand.until = performance.now() + ms),
    // the creature feels that something is coming
    poke: () => motion.calm && creature.coat && motion.poke(1),
    // a body that may be chosen next is made ready. fetches: also when its file is not here yet;
    // still(): is it still the one?
    async foresee(shape, material, { fetches, still }) {
      if (!alive || (!bytesOf(shape) && !fetches)) return;
      try {
        await fetchBody(shape);
        if (still()) await creature.prepare(shape, bytesOf(shape), material, true);
      } catch {}
    },
    // where the eyes are on the canvas and how large, when the camera is near
    eyes: () =>
      alive && creature.coat && view.zoom > 1.05
        ? creature.eyes.slots.flatMap((s, i) =>
            shared.uEyeB.value[i].w
              ? [
                  {
                    ...view.spot(new THREE.Vector3().setFromMatrixPosition(s.at)),
                    r: 0.09 / view.pixel,
                  },
                ]
              : [],
          )
        : [],
    // the colours of one line of the picture, only within on.drawn: x, y, width in pixels of the
    // page
    line(x, y, width, out) {
      const gl = renderer.getContext(),
        k = canvas.width / view.w,
        n = Math.min(canvas.width, Math.max(1, Math.round(width * k)));
      if (out.length < n * 4) out = new Uint8Array(n * 4);
      gl.readPixels(
        Math.round(x * k),
        Math.round(canvas.height - y * k),
        n,
        1,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        out,
      );
      return { n, out };
    },
  };
}
