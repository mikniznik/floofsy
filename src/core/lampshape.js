import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SHADOW, STUDIO, TONE, NOISE } from './shaders/common.js';
import { LAMP_SHADOW } from './shaders/lamp.js';

// The desk lamp itself: a weighted foot, a balanced arm of twin rods, a bell shade with a bare
// globe in it. kind of surface: 0 enamel, 1 metal, 2 white inside, 3 globe, 4 braided cord, 5 dark
// rubber
export const tag = (g, k) => {
  g = g.index ? g.toNonIndexed() : g;
  const n = g.attributes.position.count;
  g.setAttribute('kind', new THREE.BufferAttribute(new Float32Array(n).fill(k), 1));
  for (const a in g.attributes)
    if (!['position', 'normal', 'kind', 'uv'].includes(a)) g.deleteAttribute(a);
  return g;
};
const lathe = (p, k, n = 72) =>
    tag(
      new THREE.LatheGeometry(
        p.map((q) => new THREE.Vector2(...q)),
        n,
      ),
      k,
    ),
  soft = (p, n = 40) =>
    new THREE.SplineCurve(p.map((q) => new THREE.Vector2(...q)))
      .getPoints(n)
      .map((v) => [Math.max(0, v.x), v.y]);
// its axis is z
const disc = (r, w, k, n = 40) => {
  const e = Math.min(0.004, w * 0.3),
    g = lathe(
      [
        [0, w / 2],
        [r - e, w / 2],
        [r - e * 0.3, w / 2 - e * 0.3],
        [r, w / 2 - e],
        [r, -w / 2 + e],
        [r - e * 0.3, -w / 2 + e * 0.3],
        [r - e, -w / 2],
        [0, -w / 2],
      ].reverse(),
      k,
      n,
    );
  return g.rotateX(Math.PI / 2);
};
export const lampParts = () => {
  const shade = [
      [0.04, -0.034],
      [0.056, -0.04],
      [0.09, -0.058],
      [0.119, -0.094],
      [0.135, -0.14],
      [0.145, -0.184],
      [0.163, -0.214],
    ],
    outer = soft(shade),
    inner = soft(
      shade.map(([r, y]) => [Math.max(0.01, r - 0.0065), y - 0.006 * (y > -0.1 ? 1 : 0.2)]),
    ).reverse();
  const rod = (x) =>
    tag(
      new THREE.CylinderGeometry(0.0082, 0.0082, 1, 20, 1)
        .translate(x, 0.5, 0)
        .rotateY(-Math.PI / 2),
      1,
    );
  return {
    foot: mergeGeometries([
      lathe(
        soft(
          [
            [0.001, 0.046],
            [0.07, 0.0455],
            [0.128, 0.043],
            [0.15, 0.034],
            [0.155, 0.02],
            [0.153, 0.008],
          ],
          40,
        ).reverse(),
        0,
        96,
      ),
      lathe(
        [
          [0.15, 0.001],
          [0.153, 0.008],
        ],
        5,
        96,
      ),
      lathe(
        [
          [0.034, 0.045],
          [0.034, 0.058],
          [0.03, 0.062],
          [0.0, 0.062],
        ],
        1,
      ),
      lathe(
        [
          [0.013, 0.06],
          [0.013, 0.1],
          [0, 0.1],
        ],
        1,
      ),
      lathe(
        [
          [0.0135, 0.0445],
          [0.0135, 0.06],
          [0.0115, 0.063],
          [0, 0.0635],
        ],
        1,
        28,
      ).translate(0.088, 0, 0.052),
    ]),
    rods: mergeGeometries([rod(-0.021), rod(0.021)]),
    knee: mergeGeometries([disc(0.03, 0.062, 0), disc(0.019, 0.08, 1), disc(0.01, 0.092, 5)]),
    tail: mergeGeometries([
      tag(new THREE.CylinderGeometry(0.0065, 0.0065, 0.165, 18).translate(0, -0.0825, 0), 1),
      lathe(
        soft(
          [
            [0.001, -0.225],
            [0.03, -0.2235],
            [0.0425, -0.215],
            [0.046, -0.196],
            [0.046, -0.166],
            [0.0425, -0.148],
            [0.03, -0.1395],
            [0.0065, -0.138],
          ],
          44,
        ),
        0,
      ),
      lathe(
        [
          [0.0467, -0.184],
          [0.0467, -0.178],
        ],
        1,
      ),
    ]),
    head: mergeGeometries([
      disc(0.021, 0.058, 0),
      disc(0.012, 0.072, 1),
      lathe(
        [
          [0.012, -0.006],
          [0.012, -0.026],
          [0.034, -0.03],
          [0.04, -0.036],
        ].reverse(),
        1,
      ),
      lathe([...outer].reverse(), 0, 96),
      lathe([...inner].reverse(), 2, 96),
      tag(
        new THREE.TorusGeometry(0.1605, 0.0042, 12, 96)
          .rotateX(Math.PI / 2)
          .translate(0, -0.2145, 0),
        1,
      ),
      lathe(
        [
          [0.0, -0.108],
          [0.026, -0.108],
          [0.026, -0.06],
          [0.022, -0.052],
        ],
        1,
      ),
      tag(new THREE.SphereGeometry(0.054, 48, 32).translate(0, -0.16, 0), 3),
    ]),
  };
};
export const PARTS = ['foot', 'low', 'knee', 'high', 'tail', 'head'];
// marks a piece with the number of the matrix that moves it
export const part = (g, i) => {
  g = g.clone();
  g.setAttribute(
    'part',
    new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(i), 1),
  );
  return g;
};
export const lampVert = (tail) => /* glsl */ `
  in float kind, part;
  uniform mat4 uAt[${PARTS.length}];
  out vec3 vP, vN, vL;
  out float vK;
  out vec2 vU;
  void main() {
    mat4 A = uAt[int(part+.5)];
    vP = (A*vec4(position, 1.)).xyz;
    vN = mat3(A)*normal;
    vL = position;
    vK = kind;
    vU = uv;
    ${tail}
  }
`;
export const lampFrag = /* glsl */ `
  precision highp float;
  in vec3 vP, vN, vL;
  in float vK;
  in vec2 vU;
  out vec4 o;
  uniform vec3 uPaint, uBrass;
  uniform float uGlow;
  ${SHADOW}
  ${STUDIO}
  ${LAMP_SHADOW}
  ${NOISE}
  ${TONE}
  void main() {
    vec3 N = normalize(vN), V = normalize(cameraPosition-vP);
    int k = int(vK+.5);
    if (dot(N, V) < 0.) N = k == 0 || k == 2 ? -N : N-V*dot(N, V)*1.02;
    vec3 R = reflect(-V, N), c;
    float nv = clamp(dot(N, V), 0., 1.), F = .04+.96*pow(1.-nv, 5.);
    float sh = softShadow(vP+N*.010, .022, h12(gl_FragCoord.xy)*6.28, 6, 8), ao =
        mix(.55, 1., smoothstep(-.7, .4, N.y+vP.y*2.));
    if (k == 2) sh = .35;
    vec3 day = uKeyCol*clamp((dot(N, uKeyDir)+.10)/1.10, 0., 1.)*mix(.10, 1., sh)+uFillCol*
        clamp(dot(N, uFillDir), 0., 1.)+uRimCol*clamp(dot(N, uRimDir), 0., 1.)*.7+ambient(N)*
        ao, own = lampAt(vP, N, .05);
    // opal glass; lit: hottest in the middle, its colour gathers at the rim
    if (k == 3) {
      vec3 off = vec3(.86, .84, .80)*day*.8+studio(R, .06)*F;
      vec3 hue = uLampC/max(1e-4, max(uLampC.r, max(uLampC.g, uLampC.b)));
      c = off*mix(1., .25, uGlow)+uGlow*
          mix(hue*1.35, mix(hue, vec3(1.), .72)*2.2, pow(nv, 1.6));
      o = vec4(tone(c), 1.);
      return;
    }
    if (k == 2) {
      vec3 q = vP-uLampP;
      float r2 = dot(q, q), nl = clamp(dot(N, -q)/sqrt(r2), 0., 1.);
      c = vec3(.88, .87, .84)*(day*.42+uLampC*(.009*nl/(r2+.004)+.22));
      o = vec4(tone(c), 1.);
      return;
    }
    if (k == 1) {
      float gr = (n3(vL*vec3(700., 30., 700.))-.5)*.05;
      R = normalize(R+gr);
      // polished metal is what stands round it: a pale ceiling, a dark horizon, one long window
      float band = mix(.30, 1.25, smoothstep(-.25, .75, R.y))*
          mix(1., .62, smoothstep(.30, .02, abs(R.y-.02)))+.55*
          smoothstep(.16, .03, abs(R.x*.8+R.z*.6-.35));
      c = uBrass*(studio(R, .20)*1.12*band+day*.16)*mix(.6, 1., sh)*ao+uBrass*
          (own*.30+lampGlint(vP, R, .20)*1.3+lampPool(vP, R)*.9);
      o = vec4(tone(c), 1.);
      return;
    }
    vec3 a = k == 4 ? mix(vec3(.80, .74, .66), uPaint, .5+.5*
        sign(sin(vU.x*900.+vU.y*18.85)*sin(vU.x*900.-vU.y*18.85))) : k == 5 ? vec3(.035)
        : uPaint;
    // a little orange peel, as sprayed paint has
    if (k == 0) {
      N = normalize(N+(vec3(n3(vL*160.), n3(vL*160.+7.), n3(vL*160.+13.))-.5)*.012);
      R = reflect(-V, N);
    }
    c = a*(day+own);
    if (k == 0) c += studio(R, .16)*F*.75*mix(.5, 1., sh)*ao+lampGlint(vP, R, .16)*F;
    o = vec4(tone(c), 1.);
  }
`;
