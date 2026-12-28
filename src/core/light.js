// What every shader shares: the light of the room, the colours, and what the hand does.
import * as THREE from 'three';
import { lampUniforms } from './lamp.js';

const U = (value) => ({ value }),
  color = (r, g, b) => new THREE.Color(r, g, b),
  way = (x, y, z) => new THREE.Vector3(x, y, z).normalize(),
  v3 = () => new THREE.Vector3(),
  v4 = (...a) => new THREE.Vector4(...a);

export const makeShared = () => ({
  // the pose: pitch, roll, yaw, stretch · breath, hop, sway, bulge
  uP0: U(v4(0, 0, 0, 1)),
  uP1: U(v4(0, 0, 0, 0)),
  uWhirl: U(0), // the whole body turned on the spot, in radians
  uShiver: U(0),
  // the dent in the filling: resting point, depth · its way in
  uPoke: U(v4(0, 9, 0, 0)),
  uPokeDir: U(v3()),
  // the stroke: where the hand is, how wide · where it goes
  uTouch: U(v4(0, 9, 0, 0.1)),
  uTouchV: U(v3()),
  // pictures of depth: from the key light, from under the table, and what the table makes of them
  uShadow: U(null),
  uShadowM: U(new THREE.Matrix4()),
  uBelow: U(null),
  uFloor: U(null),
  // key light, light from behind, light from the side, and what comes from everywhere
  uKeyDir: U(way(-2.1, 2.85, 2.3)),
  uKeyCol: U(color(0.95, 0.915, 0.87)),
  uRimDir: U(way(1.7, 1.9, -2.4)),
  uRimCol: U(color(0.6, 0.59, 0.57)),
  uFillDir: U(way(3.2, 1.0, 2.4)),
  uFillCol: U(color(0.15, 0.155, 0.163)),
  uSky: U(color(0.62, 0.62, 0.62)),
  uGround: U(color(0.5, 0.5, 0.5)),
  uExposure: U(1.087),
  uTime: U(0),
  uDt: U(1 / 60),
  // the coat: length, how flat it lies, width of a hair · filling under a skin, dent and seat of
  // eyes
  uLen: U(0.0165),
  uLay: U(0.55),
  uWide: U(0.0026),
  uPuff: U(0),
  uDent: U(0),
  uSeat: U(0),
  uHigh: U(0.34),
  uFuzzL: U(0),
  uFuzzUp: U(0),
  // the colour, and one that spreads over another: from, to, the place and how far it has come
  uC: U(color(1, 0, 0)),
  uC0: U(color(1, 0, 0)),
  uC1: U(color(1, 0, 0)),
  uFlow: U(v4(0, 0, 0, 0)),
  ...lampUniforms(),
});
