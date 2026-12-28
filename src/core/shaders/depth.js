// Shadows are pictures of depth, drawn from where the light is; one more is drawn from under the
// table, looking up, for what covers the table from above. FLOOR, HIGH: half width and height of
// it.
import { LAMP_FAR } from './lamp.js';
export const FLOOR = 1.9,
  HIGH = 1.3;
// the last line of a vertex shader that has its place in vP
export const toEye = 'gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.);',
  toBelow = `gl_Position =
        vec4(vP.x/${FLOOR}, vP.z/${FLOOR}, max(vP.y, .0004)/${HIGH}*2.-1., 1.);`;
export const DEPTH = /* glsl */ `
  precision highp float;
  out vec4 o;
  void main() {
    o = vec4(isOrthographic ? gl_FragCoord.z : 1./gl_FragCoord.w/${LAMP_FAR}., 0., 0., 1.);
  }
`;
