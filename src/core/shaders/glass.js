import { STUDIO, TONE, NOISE, coat } from './common.js';
import { EYES, SLOTS } from './eyes.js';
import { OCT } from './hair.js';
import { POINT } from '../pass.js';

// The room behind glass: large soft shapes, so that there is something to bend. They live on a far
// cylinder and pass by when the camera turns. uSet: how much of them is there, 0 without glass
export const SCENERY = /* glsl */ `
  uniform float uSet;
  uniform vec3 uThru;
  vec3 hue(vec3 c, float a) {
    vec3 k = vec3(.57735);
    float s = sin(a), q = cos(a);
    return max(c*q+cross(k, c)*s+k*dot(k, c)*(1.-q), 0.);
  }
  vec3 pastel(vec3 wall, vec3 c, float k) {
    float m = max(c.r, max(c.g, c.b));
    return mix(wall, mix(vec3(1.), c/max(m, .05), .72)*max(wall.r, max(wall.g, wall.b)), k);
  }
  vec3 scenery(vec3 wall, vec3 cam, vec3 d, float yaw) {
    if (uSet < .004) return wall;
    float cs = cos(yaw), sn = sin(yaw);
    vec3 bk = vec3(-sn, 0., -cs), rt = vec3(cs, 0., -sn);
    float t = (1.7-dot(cam, bk))/max(dot(d, bk), .05);
    vec3 p = cam+d*t;
    vec2 q = vec2(dot(p, rt)+yaw*1.7, p.y);
    float hi = max(uC.r, max(uC.g, uC.b)), grey =
        1.-smoothstep(.15, .55, 1.-min(uC.r, min(uC.g, uC.b))/max(hi, .02));
    // cream and graphite have no hue of their own: the room lends one
    vec3 own = mix(uC/max(hi, .02), vec3(.52, .60, 1.), grey), c = wall, a = hue(own, .62),
        b = hue(own, -.62);
    float up = smoothstep(-.55, .10, q.y);
    {
      float r = length(vec2(mod(q.x-.10+1.335, 2.67)-1.335, q.y-.74)), sun =
          smoothstep(.50, .48, r);
      c = mix(c, pastel(wall, a, .62), sun);
      // two tones each: clear edges show best how glass bends
      c = mix(c, pastel(wall, a, .95), smoothstep(.35, .33, r));
      float h1 = .36+.16*sin(q.x*2.3+.4), h2 = .12+.13*sin(q.x*2.9+2.6);
      c = mix(c, pastel(wall, b, .40), smoothstep(.012, -.012, q.y-h1));
      c = mix(c, pastel(wall, b, .80), smoothstep(.012, -.012, q.y-h1+.085));
      c = mix(c, pastel(wall, own, .45), smoothstep(.012, -.012, q.y-h2));
      c = mix(c, pastel(wall, own, .72), smoothstep(.012, -.012, q.y-h2+.085));
    }
    return mix(wall, c, uSet*up);
  }
  // light goes through glass: the shadow is thin and coloured, brightest in its middle, where the
  // body gathers the lamp
  vec3 shade(float lit) {
    float s = 1.-lit;
    vec3 k = mix(vec3(lit), uThru*(.62+.75*smoothstep(.45, 1., s)), s);
    return mix(vec3(lit), k, uSet);
  }
`;

// the outer wall of the body, on its moving skin
const WALL = /* glsl */ `
  precision highp sampler2D;
  in vec3 aLiq, aOut;
  ${POINT}
  ${OCT}
  uniform float uDent;
  ${EYES}
  #ifdef FINE
  in vec2 aPair;
  ivec2 nth(float f) {
    int i = int(f+.5);
    return ivec2(i%128, i/128);
  }
  // a finer net: a point between two points of the skin follows both
  void skin(out vec4 A, out vec3 n) {
    ivec2 a = nth(aPair.x), b = nth(aPair.y);
    A = .5*(texelFetch(tA, a, 0)+texelFetch(tA, b, 0));
    n = normalize(octD(texelFetch(tB, a, 0).xy)+octD(texelFetch(tB, b, 0).xy));
  }
  #else
  void skin(out vec4 A, out vec3 n) {
    A = texelFetch(tA, tid(), 0);
    n = octD(texelFetch(tB, tid(), 0).xy);
  }
  #endif
  vec3 bodyP, bodyN;
  void wall() {
    vec4 A;
    vec3 n;
    skin(A, n);
    vec3 k = cross(normal, n);
    float c = 1.+max(-.95, dot(normal, n));
    // the still normal carried by the turn of the skin
    bodyN = normalize(aLiq+cross(k, aLiq)+cross(k, cross(k, aLiq))/c);
    vec3 p = position+A.xyz+aOut+cross(k, aOut)+cross(k, cross(k, aOut))/c;
    p -= n*uDent*eyeSocket(p, .030);
    p.y = max(p.y, .0025);
    bodyP = p;
  }
`;
// where a place is on the screen, and how far along the way the camera looks
const AT = `
  uniform mat4 uVP;
  vec2 at(vec3 p) {
    vec4 q = uVP*vec4(p, 1.);
    return q.xy/q.w*.5+.5;
  }
  uniform vec3 uAxis;
  float axis(vec3 p) {
    return dot(p-cameraPosition, uAxis);
  }
`;

export const LENS_VERT = /* glsl */ `
  ${WALL}
  in float aDeep;
  out vec3 vR, vP, vN;
  out float vDeep;
  void main() {
    wall();
    vR = position;
    vP = bodyP;
    vN = bodyN;
    vDeep = aDeep;
    gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.);
  }
`;
// the body itself. defines TAPS: how many times what is behind is read, to part the colours
export const LENS = /* glsl */ `
  precision highp float;
  precision highp sampler2D;
  in vec3 vR, vP, vN;
  in float vDeep;
  out vec4 o;
  uniform vec3 uC;
  ${coat('vP', 'vR')}
  uniform sampler2D tBehind, tSd, tEyes;
  uniform float uBehindEyes;
  uniform float uTint, uPxu, uLine, uBand;
  uniform vec4 uTouch, uPoke;
  ${STUDIO}
  ${TONE}
  ${NOISE}
  ${EYES}
  ${AT}
  vec3 inv(vec3 c) {
    return pow(max(c, 0.), vec3(2.2));
  }
  vec3 enc(vec3 c) {
    return pow(max(c, 0.), vec3(1./2.2));
  }
  float byEye(vec3 p, vec3 N) {
    float k = 1.;
    vec2 g;
    for (int i = 0; i < ${SLOTS}; i++) {
      if (uEyeB[i].w < .5) continue;
      vec3 q = (uEyeI[i]*vec4(p, 1.)).xyz;
      if (abs(q.z) > .16 || dot(transpose(mat3(uEyeI[i]))[2], N) < -.2) continue;
      float s = eyeSd(q.xy, i, g);
      k *= 1.-.38*exp(-max(s, 0.)/.0060);
    }
    return k;
  }
  vec3 look(vec3 p, float lod) {
    return inv(textureLod(tBehind, at(p), lod).rgb);
  }
  // red bends least, blue most: only seen where it bends at all
  vec3 bent(vec3 p, vec3 to, float len, float lod) {
  #if TAPS > 1
    vec3 c = vec3(0.), w = vec3(0.);
    for (int i = 0; i < TAPS; i++) {
      float k = (float(i)+.5)/float(TAPS), s = k*2.-1.;
      vec3 f = max(vec3(1.)-abs(vec3(s+.66, s, s-.66))*1.5, 0.);
      c += f*look(p+to*len*(1.+s*.24), lod);
      w += f;
    }
    return c/w;
  #else
    return look(p+to*len, lod);
  #endif
  }
  void main() {
    vec3 V = normalize(cameraPosition-vP), N = normalize(vN);
    // px: how far the outline is, in pixels
    float nv = clamp(dot(N, V), 0., 1.), rho = sqrt(1.-nv*nv), R = vDeep, q = nv*nv, px =
        q/max(length(vec2(dFdx(q), dFdy(q))), 1e-5);
    vec3 T = normalize(N-V*nv+1e-5);
    float band = pow(clamp((rho-.50)/.50, 0., 1.), 2.2), streak = 0., x = 0.;
    vec3 c;
    {
      vec2 u = at(vP), e = 2.4/vec2(textureSize(tSd, 0));
      float d = texture(tSd, u).r;
      vec2 g = vec2(texture(tSd, u+vec2(e.x, 0.)).r-texture(tSd, u-vec2(e.x, 0.)).r,
          texture(tSd, u+vec2(0., e.y)).r-texture(tSd, u-vec2(0., e.y)).r);
      float gl = length(g);
      g /= -max(gl, 1e-6);
      x = clamp(1.-d/uBand, 0., 1.);
      float lens = x*(1.-sqrt(1.-x*x*.985));
      mat3 M = transpose(mat3(viewMatrix));
      vec3 G = normalize(M*vec3(g, 0.)+T*1e-3);
      vec3 E = normalize(mix(G, T, smoothstep(.55, .95, x)*smoothstep(.5, .8, rho)));
      // sharp: a crease, too tight to be a lens. fold: a limb in front of another bends too, but
      // less than the outline
      float sharp = length(fwidth(N))/max(length(fwidth(vP)), 1e-6), fold = band*
          (1.-smoothstep(.1, .7, x))*(1.-smoothstep(8., 24., sharp));
      vec3 off = E*lens*.62*smoothstep(.25, .95, gl*uPxu/9.6)+T*(fold*.80+rho*.10)*R;
      float len = length(off);
      c = bent(vP, -off/max(len, 1e-5), len, 1.1+lens*1.2);
      if (uBehindEyes > .5) {
        vec4 ey = textureLod(tEyes, at(vP-off*.12), 0.);
        float sh = .8*(1.-smoothstep(.35, .8, x));
        c = c*(1.-ey.a*sh)+inv(ey.rgb)*sh;
      }
      band = max(lens, fold*.6);
      // a crescent on the shoulder of the glass, on the side of the lamp
      vec3 L = uKeyDir-V*dot(uKeyDir, V);
      float a = smoothstep(.70, .96, dot(E, normalize(L))), w = .030*a;
      streak = a*smoothstep(w+.035, w-.035, abs(x-.80))*smoothstep(.0, .35, a);
    }
    // the colour of the glass follows the brightness of what is behind it, as coloured glass does
    float l = dot(c, vec3(.3, .59, .11)), m = max(uC.r, max(uC.g, uC.b));
    vec3 pure = uC/max(m, .02), dye = mix(uC*1.12, mix(pure, vec3(1.), .12), .18)*
        (.42+.78*l), deep = c*pow(mix(pure, vec3(1.), .10), vec3(.68+1.25*band))*
        mix(.34, 1.12, smoothstep(.02, .5, m));
    dye = mix(deep, dye, .30);
    vec3 thin = mix(vec3(1.), mix(pure, vec3(1.), .25), .5+.5*uTint);
    c = mix(c*mix(vec3(1.), thin, .35+.65*band), dye, uTint*(.80+.20*band));
    float up = dot(N, uKeyDir)*.5+.5, gather = pow(1.-up, 2.5)*rho;
    c *= mix(.93, 1.06, smoothstep(.1, .9, up));
    // light gathers across from the lamp
    c += mix(pure, vec3(1.), .35)*gather*.34*(1.-.4*uTint);
    c *= 1.-.20*band*smoothstep(.75, .35, up);
    c *= byEye(vP, N);
    // the rim: one crisp line that is bright where it faces the lamp and again straight across
    vec3 L3 = uKeyDir-V*dot(uKeyDir, V);
    vec2 l2 = normalize((mat3(viewMatrix)*L3).xy), t2 =
        normalize((mat3(viewMatrix)*T).xy+1e-5);
    float k = dot(t2, l2), w = uLine, line = smoothstep(w*2.1, w*1.1, px)*
        smoothstep(-.2, w*.55, px), glow = exp(-px/(w*7.)), on = .20+.95*
        pow(max(k, 0.), 2.6)+.80*pow(max(-k, 0.), 3.0);
    on *= smoothstep(.003, .035, vP.y)*mix(.55, 1., smoothstep(.2, .7, x));
    vec3 hot = mix(vec3(1.), pure, .10);
    c = mix(c, hot*1.25, clamp(line*on, 0., 1.));
    c += hot*glow*on*.22;
    vec3 H = normalize(uKeyDir+V);
    float s2 = pow(max(dot(N, H), 0.), 38.);
    // the lamp itself, small and soft-edged
    c += hot*(s2*.04+streak*.62);
    float F = .03+.5*pow(1.-nv, 4.);
    vec3 Rf = reflect(-V, N);
    c += mix(uGround, uSky*1.25, smoothstep(-.3, .8, Rf.y))*F*.32*(1.-line);
    vec3 td = vP-uTouch.xyz;
    // lights up from within under a finger
    c += mix(pure, vec3(1.), .45)*(exp(-dot(td, td)/.020)*.55+exp(-dot(td, td)/.12)*.16)*
        clamp(uPoke.w/.03, 0., 1.);
    c = enc(c);
    float g = dot(c, vec3(.3, .59, .11));
    c = mix(vec3(g), c, 1.06);
    o = vec4(c+(h12(gl_FragCoord.xy)-.5)/255., 1.);
  }
`;

// the far wall of the body: its normal, and how far it is
export const BACK_VERT = /* glsl */ `
  ${WALL}
  uniform vec3 uAxis;
  out vec4 v;
  void main() {
    wall();
    v = vec4(bodyN, dot(bodyP-cameraPosition, uAxis));
    gl_Position = projectionMatrix*viewMatrix*vec4(bodyP, 1.);
  }
`;
export const BACK = 'precision highp float; in vec4 v; out vec4 o; void main() { o = v; }';
// a limb behind another one, seen through it
export const FAR = /* glsl */ `
  precision highp float;
  precision highp sampler2D;
  in vec3 vP, vN;
  out vec4 o;
  uniform vec3 uC, uKeyDir;
  uniform sampler2D tBack;
  uniform float uTint;
  ${AT}
  void main() {
    float b = textureLod(tBack, at(vP), 0.).w;
    if (axis(vP) < b+.015 || b <= 0.) discard;
    vec3 N = normalize(vN), V = normalize(cameraPosition-vP);
    float nv = clamp(dot(N, V), 0., 1.), r = pow(1.-nv, 2.5), up = dot(N, uKeyDir)*.5+.5;
    vec3 p = uC/max(max(uC.r, max(uC.g, uC.b)), .02);
    vec3 c = mix(p*.80, vec3(1.), .25+.55*up*r);
    float a = .10+.22*uTint+.42*r;
    o = vec4(pow(c, vec3(1./2.2)), a);
  }
`;

// ---- how far the outline is, for every pixel: the outside is marked, the marks are passed on in
// jumps, half as long each time, and the distance to the nearest is softened
// where the outside is
export const SEED = /* glsl */ `
  precision highp float;
  precision highp sampler2D;
  in vec2 v;
  out vec4 o;
  uniform sampler2D t;
  void main() {
    ivec2 i = ivec2(gl_FragCoord.xy);
    o = vec4(texelFetch(t, i, 0).w <= 0. ? gl_FragCoord.xy : vec2(-9999.), 0., 1.);
  }
`;
// the nearest mark so far
export const JUMP = /* glsl */ `
  precision highp float;
  precision highp sampler2D;
  in vec2 v;
  out vec4 o;
  uniform sampler2D t;
  uniform float s;
  void main() {
    vec2 b = vec2(-9999.);
    float m = 1e9;
    for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) {
      ivec2 i = clamp(ivec2(gl_FragCoord.xy+vec2(x, y)*s), ivec2(0), textureSize(t, 0)-1);
      vec2 p = texelFetch(t, i, 0).xy;
      float d = distance(p, gl_FragCoord.xy);
      if (d < m) {
        m = d;
        b = p;
      }
    }
    o = vec4(b, 0., 1.);
  }
`;
// the way to it, k: size of a pixel
export const DIST = /* glsl */ `
  precision highp float;
  precision highp sampler2D;
  in vec2 v;
  out vec4 o;
  uniform sampler2D t;
  uniform float k;
  float at(ivec2 i) {
    return distance(texelFetch(t, clamp(i, ivec2(0), textureSize(t, 0)-1), 0).xy, vec2(i)+.5);
  }
  uniform float uBand;
  void main() {
    ivec2 i = ivec2(gl_FragCoord.xy);
    float s = 0., w = 0.;
    for (int y = -2; y < 3; y++) for (int x = -2; x < 3; x++) {
      float g = exp(-float(x*x+y*y)*.35);
      s += min(at(i+ivec2(x, y))*k, uBand*1.15)*g;
      w += g;
    }
    o = vec4(s/w);
  }
`;
// a blur along a, g: how wide
export const SOFT = /* glsl */ `
  precision highp float;
  precision highp sampler2D;
  in vec2 v;
  out vec4 o;
  uniform sampler2D t;
  uniform vec2 a;
  uniform float g;
  void main() {
    vec2 e = a/vec2(textureSize(t, 0));
    float s = 0., w = 0.;
    for (int i = -4; i < 5; i++) {
      float k = exp(-float(i*i)*.11);
      s += texture(t, v+e*g*float(i)).r*k;
      w += k;
    }
    o = vec4(s/w);
  }
`;
