// GLSL that every material shares: how the body bends, the studio light, shadows, tone, noise.
import { LAMP } from './lamp.js';
import { PATCH } from '../patches.js';
export const POSE = /* glsl */ `
  uniform vec4 uP0; // pitch, roll, yaw, stretch
  uniform vec4 uP1; // breath, hop, and for glass: sway, bulge
  uniform float uWhirl; // turned on the spot as a whole
  vec3 pose(vec3 p) {
    float jk = smoothstep(.02, .25, p.y);
    p.x += uP1.z*jk*sin(p.y*6.5-.6);
    p.xz *= 1.+uP1.w*jk*sin(p.y*9.-1.6);
    p.y *= 1.+uP1.w*.55*jk*sin(p.x*7.+1.2);
    float k = smoothstep(.04, .66, p.y), b = exp(-pow((p.y-.4)/.24, 2.));
    p.xz *= 1.+uP1.x*b;
    float s = uP0.w;
    p.y *= s;
    p.xz *= inversesqrt(s);
    float a = uP0.z*k, c = cos(a), n = sin(a);
    p.xz = vec2(c*p.x+n*p.z, -n*p.x+c*p.z);
    a = uP0.x*k;
    c = cos(a);
    n = sin(a);
    float y = p.y-.1;
    p.yz = vec2(.1+c*y-n*p.z, n*y+c*p.z);
    a = uP0.y*k;
    c = cos(a);
    n = sin(a);
    y = p.y-.1;
    p.xy = vec2(c*p.x+n*y, .1-n*p.x+c*y);
    p.y += uP1.y;
    c = cos(uWhirl);
    n = sin(uWhirl);
    p.xz = vec2(c*p.x+n*p.z, -n*p.x+c*p.z);
    return p;
  }
`;
// the same in JS, for the eyes and the finger
export function poseJS(p, a, b, whirl = 0) {
  if (b.z || b.w) {
    let j = Math.min(1, Math.max(0, (p.y - 0.02) / 0.23));
    j *= j * (3 - 2 * j);
    p.x += b.z * j * Math.sin(p.y * 6.5 - 0.6);
    const e = 1 + b.w * j * Math.sin(p.y * 9 - 1.6);
    p.x *= e;
    p.z *= e;
    p.y *= 1 + b.w * 0.55 * j * Math.sin(p.x * 7 + 1.2);
  }
  const ss = (x, y, v) => {
      v = Math.min(1, Math.max(0, (v - x) / (y - x)));
      return v * v * (3 - 2 * v);
    },
    k = ss(0.04, 0.66, p.y),
    g = 1 + b.x * Math.exp(-(((p.y - 0.4) / 0.24) ** 2)),
    q = g / Math.sqrt(a.w);
  p.x *= q;
  p.z *= q;
  p.y *= a.w;
  let c = Math.cos(a.z * k),
    n = Math.sin(a.z * k),
    x = p.x,
    y,
    z;
  p.x = c * x + n * p.z;
  p.z = -n * x + c * p.z;
  c = Math.cos(a.x * k);
  n = Math.sin(a.x * k);
  y = p.y - 0.1;
  z = p.z;
  p.y = 0.1 + c * y - n * z;
  p.z = n * y + c * z;
  c = Math.cos(a.y * k);
  n = Math.sin(a.y * k);
  y = p.y - 0.1;
  x = p.x;
  p.x = c * x + n * y;
  p.y = 0.1 - n * x + c * y + b.y;
  c = Math.cos(whirl);
  n = Math.sin(whirl);
  x = p.x;
  p.x = c * x + n * p.z;
  p.z = -n * x + c * p.z;
  return p;
}
// The key light is a disc: the further the thing that shades, the softer its edge.
// grain: an even weave of turns, without the clumps of white noise
export const SHADOW = /* glsl */ `
  uniform sampler2D uShadow;
  uniform mat4 uShadowM;
  float softShadow(vec3 p, float bias, float rot, int NB, int NF) {
    vec3 q = (uShadowM*vec4(p, 1.)).xyz*.5+.5;
    if (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1.) return 1.;
    float z = 0., n = 0.;
    for (int i = 0; i < NB; i++) {
      float r = sqrt((float(i)+.5)/float(NB))*.085, a = float(i)*2.39996+rot;
      float d = texture(uShadow, q.xy+r*vec2(cos(a), sin(a))).r;
      if (d < q.z-bias) {
        z += d;
        n += 1.;
      }
    }
    if (n < .5) return 1.;
    float rad = clamp((q.z-z/n)*.42, .003, .085), v = 0.;
    for (int i = 0; i < NF; i++) {
      float r = sqrt((float(i)+.5)/float(NF))*rad, a = float(i)*2.39996+rot;
      v += smoothstep(-.003, .003, texture(uShadow, q.xy+r*vec2(cos(a), sin(a))).r-q.z+bias);
    }
    return v/float(NF);
  }
  float grain(vec2 p) {
    return 6.2832*fract(52.9829189*fract(dot(p, vec2(.06711056, .00583715))));
  }
`;
// Things meet the table softly: what would sink is pressed flat in a round curve, never cut.
// ground: height in, height out · nearGround: the table takes the light from what almost touches it
export const GROUND = /* glsl */ `
  float ground(float y) {
    return y < .020 ? .020*exp((y-.020)/.020) : y;
  }
  float nearGround(float y, vec3 n) {
    return 1.-.62*exp(-max(y, 0.)/.016)*smoothstep(.45, -.35, n.y);
  }
`;
// The colour of the coat at p (world). While a new colour spreads (uFlow.w, its reach, above 0) it
// is the new one inside and the old one outside; at rest it is uC.
// Put it right after 'uniform vec3 uC;' with the name of the point: ${coat('vP')}
// rest: the same point in the resting body, where the patches of an animal lie (patches.js).
// Eyelids have none: they are painted whole, see eyes.js
export const coat = (p, rest) => /* glsl */ `
  ${rest ? PATCH : ''}
  uniform vec3 uC0, uC1;
  uniform vec4 uFlow;
  vec3 coatAt(vec3 p) {
    if (uFlow.w <= 0.) return uC;
    float d = distance(p, uFlow.xyz)+.022*sin(p.x*17.+p.y*9.)+.018*sin(p.y*23.-p.z*13.);
    return mix(uC0, uC1, smoothstep(uFlow.w, uFlow.w-.20, d));
  }
  ${
    rest
      ? `#ifdef LID
#define uC coatAt(${p})
#else
#define uC patched(coatAt(${p}),${rest})
#endif`
      : `#define uC coatAt(${p})`
  }
`;
export const STUDIO =
  /* glsl */ `
  uniform vec3 uKeyDir, uKeyCol, uRimDir, uRimCol, uFillDir, uFillCol, uSky, uGround;
  vec3 ambient(vec3 n) {
    return mix(uGround, uSky, smoothstep(-1., 1., n.y));
  }
  float disc(vec3 d, vec3 c, float r, float soft) {
    return smoothstep(r+soft, r-soft, acos(clamp(dot(d, c), -1., 1.)));
  }
  vec3 studio(vec3 d, float rough) {
    float s = .03+rough*.8, g = 1./(1.+rough*rough*22.);
    vec3 c = ambient(d);
    c += uKeyCol*9.*g*disc(d, uKeyDir, .18+rough*.2, s);
    c += uRimCol*7.*g*disc(d, uRimDir, .17+rough*.2, s);
    c += uFillCol*4.*g*disc(d, uFillDir, .36+rough*.2, s);
    return c;
  }
` + LAMP;
export const TONE = /* glsl */ `
  uniform float uExposure;
  // Khronos PBR Neutral
  vec3 tone(vec3 c) {
    c = max(c*uExposure, 0.);
    float x = min(c.r, min(c.g, c.b)), o = x < .08 ? x-6.25*x*x : .04;
    c -= o;
    float p = max(c.r, max(c.g, c.b));
    if (p >= .76) {
      float d = .24, np = 1.-d*d/(p+d-.76);
      c *= np/p;
      float g = 1.-1./(.15*(p-np)+1.);
      c = mix(c, vec3(np), g);
    }
    return mix(1.055*pow(max(c, 0.), vec3(1./2.4))-.055, 12.92*c, step(c, vec3(.0031308)));
  }
`;
export const NOISE = /* glsl */ `
  float h12(vec2 p) {
    vec3 q = fract(vec3(p.xyx)*.1031);
    q += dot(q, q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float h13(vec3 p) {
    p = fract(p*.1031);
    p += dot(p, p.zyx+31.32);
    return fract((p.x+p.y)*p.z);
  }
  float n3(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f*f*(3.-2.*f);
    return mix(mix(mix(h13(i), h13(i+vec3(1, 0, 0)), f.x),
        mix(h13(i+vec3(0, 1, 0)), h13(i+vec3(1, 1, 0)), f.x), f.y),
        mix(mix(h13(i+vec3(0, 0, 1)), h13(i+vec3(1, 0, 1)), f.x),
        mix(h13(i+vec3(0, 1, 1)), h13(i+vec3(1, 1, 1)), f.x), f.y), f.z);
  }
`;
