import { STUDIO, TONE, GROUND, coat } from './common.js';
import { EYES, EYE_HAIR } from './eyes.js';
// a direction in two numbers, and back
export const OCT = /* glsl */ `
  vec2 octE(vec3 n) {
    n /= abs(n.x)+abs(n.y)+abs(n.z);
    vec2 s = vec2(n.x < 0. ? -1. : 1., n.y < 0. ? -1. : 1.);
    return n.z < 0. ? (1.-abs(n.yx))*s : n.xy;
  }
  vec3 octD(vec2 e) {
    vec3 n = vec3(e, 1.-abs(e.x)-abs(e.y));
    vec2 s = vec2(n.x < 0. ? -1. : 1., n.y < 0. ? -1. : 1.);
    if (n.z < 0.) n.xy = (1.-abs(n.yx))*s;
    return normalize(n);
  }
`;
// One hair: a tapered ribbon facing the camera. Shape first, light second; all of it once per point
// of the ribbon.
export const HAIR = /* glsl */ `
  precision highp sampler2D;
  in vec4 aRoot, aNor, aComb, aLock, aTuft, aRnd, aSky;
  uniform sampler2D tA, tB, tC, tD, tL;
  uniform float uLen, uLay, uWide, uPuff;
  uniform vec3 uC;
  vec3 coatP = vec3(0.);
  ${coat('coatP', 'aRoot.xyz')}
  // centroid: at the edge of a thin hair the colour would be read beside it, as black dots
  centroid out vec3 vC;
  centroid out vec2 vH;
  ${OCT}
  ${STUDIO}
  ${TONE}
  ${EYES}
  ${GROUND}
  // near the camera a root carries several hairs: uKid is which one, uMany how many are out
  uniform float uKid, uMany, uFine, uGap;
  vec4 rn, lo_, tu_;
  vec3 root, nrm, lean, lk, tf, cu;
  float L, cl_, fly, wob;
  vec3 at(float h) {
    vec3 p = root+L*h*normalize(nrm+lean*(.25+.95*h));
    float g = pow(h, 1.35);
    p += lk*g*cl_*(.55+.6*lo_.w)+tf*g*h*(.36*cl_);
    p += cu*L*sin(h*wob+rn.w*6.28)*h*h*.13;
    p.y = max(p.y, .0025+.006*rn.x*h);
    return p;
  }
  ${EYE_HAIR}
  vec3 pt(float h, inout float k) {
    return eyePoint(at(h), h, k);
  }
  void main() {
    rn = aRnd;
    lo_ = aLock;
    tu_ = aTuft;
    float under = 0., out_ = clamp(uMany-uKid, 0., 1.);
    vec3 off = vec3(0.);
    if (uKid > .5) {
      rn = fract(aRnd+uKid*vec4(.7549, .5698, .6180, .4503)+aRnd.wxyz*3.7);
      under = step(.5, mod(uKid, 2.));
      vec3 a = normalize(cross(aNor.xyz, abs(aNor.y) < .9 ? vec3(0, 1, 0) : vec3(1, 0, 0)));
      float t = 6.2832*fract(aRnd.y*7.+uKid*.618), q = uGap*
          (.35+.95*fract(aRnd.z*5.+uKid*.755));
      off = (a*cos(t)+cross(aNor.xyz, a)*sin(t))*q;
      lo_.xyz -= off;
      tu_.xyz -= off;
    }
    float h = position.y, knit = aComb.w;
    int v = int(aRoot.w+.5);
    ivec2 id = ivec2(v%128, v/128);
    vec4 A = texelFetch(tA, id, 0), B = texelFetch(tB, id, 0);
    nrm = octD(B.xy);
    // the skin has turned since rest: turn everything that lay along it
    vec3 bend = texelFetch(tC, id, 0).xyz, groom = texelFetch(tD, id, 0).xyz;
    vec3 n0 = aNor.xyz, k = cross(n0, nrm);
    float c0 = 1.+max(-.95, dot(n0, nrm));
  #define TURN(a) (a+cross(k,a)+cross(k,cross(k,a))/c0)
    vec3 comb = TURN(aComb.xyz);
    lk = TURN(lo_.xyz);
    tf = TURN(tu_.xyz);
    fly = step(.93, rn.x)*(1.-knit);
    cl_ = mix(.86, .15, fly)*(1.-knit);
    wob = 3.+5.*rn.y;
    L = uLen*aNor.w*mix(.62, 1.08, sqrt(rn.z))*mix(.78, 1.18, tu_.w)*mix(.86, 1.12, lo_.w)*
        (1.+.34*fly);
    // every second one is undercoat: short, fine, between the long ones
    L *= mix(1., .52+.2*rn.w, under);
    cl_ *= 1.-.45*under;
    L = mix(L, .030*aNor.w*(.7+.5*rn.z), knit);
    float gl = min(1., length(groom));
    vec3 grav = vec3(0., -1., 0.);
    grav -= nrm*dot(grav, nrm);
    lean = (comb*uLay*mix(1., .45+1.1*tu_.w, .8)+grav*.32)*(1.-gl*.9)+groom*1.25+bend*
        (1.+.5*rn.y);
    lean += (cross(nrm, comb)*(rn.w-.5)*1.1+comb*(rn.y-.5)*.5)*(1.-.5*gl);
    lean -= nrm*dot(lean, nrm)*.8;
    lean *= 1.-.75*knit;
    cu = normalize(cross(nrm, comb+1e-3));
    root = aRoot.xyz+A.xyz+TURN(off)+nrm*(uPuff*min(1., aNor.w*2.3)*(1.-knit));
    root += nrm*uLen*(-.16*aNor.w*(1.-knit)-.12*eyeSocket(root, uLen));
    if (knit < .5 && !eyeRoot(rn)) {
      gl_Position = vec4(2., 2., 2., 1.);
      vC = vec3(0.);
      vH = vec2(0.);
      return;
    }
    float seat = 1., none = 1.;
    vec3 p = pt(h, seat), T = normalize(pt(min(1., h+.12), none)-pt(max(0., h-.12), none)+
        vec3(0., 1e-6, 0.)), V = normalize(cameraPosition-p), side = normalize(cross(T, V));
    float wide = uWide*out_*pow(uMany, -.52)*mix(1., .72, under)*
        mix(mix(.75, 1.3, rn.y), .45+1.15*rn.y*rn.y+.25*rn.w, uFine)*mix(1., .62, fly)*
        mix(1., .7, knit)*(1.-mix(pow(h, 2.)*.90, pow(h, 1.7)*.97, uFine))*
        (.75+.5*min(1., h*3.));
    vH = vec2(position.x, h);
    p += side*position.x*wide;
    gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
    // light. A lock is round: its hairs turn away from its middle, and so does its shade
    vec3 cn = normalize(nrm+lean*.30-lk*10.*(1.-.5*h)*(1.-knit)-tf*8.*(1.-knit));
    float ao = clamp(aSky.w, 0., 1.), up = h*
        min(1.12, L/(uLen*max(aNor.w*eyeTrim, .05)));
    up = mix(up, h, knit);
    // short pile stands apart: with the dark roots of long fur it looks cracked
    float shortFur = smoothstep(.088, .045, uLen);
    float deep = mix(mix(mix(.26, .66, shortFur), 1., smoothstep(.0, .70, up)),
        mix(.45, 1., h), knit);
    float tl = dot(T, uKeyDir), sinl = sqrt(max(0., 1.-tl*tl));
    float d = clamp((dot(cn, uKeyDir)+.28)/1.28, 0., 1.);
    vec3 key = uKeyCol*(d*.80+.32*sinl*d)*mix(.07, 1., A.w)*mix(1., ao, .35)+uFillCol*
        clamp((dot(cn, uFillDir)+.3)/1.3, 0., 1.)*ao;
    vec3 amb = ambient(normalize(aSky.xyz+cn))*mix(.34, 1., ao)*(1.-min(.6, B.z*16.));
    coatP = p;
    vec3 base = uC*mix(1., .74, knit);
    float lum = dot(base, vec3(.21, .72, .07));
    vec3 light = pow(base, vec3(.80)), dark = pow(base, vec3(1.45))*.85;
    vec3 alb = mix(dark, mix(base, light, .7), smoothstep(.10, 1., h))*
        (.69+.30*rn.y+uFine*.26*(rn.w-.5)+.26*(tu_.w-.5)+.30*(lo_.w-.5));
    deep *= seat*nearGround(p.y, nrm);
    // two sheens, as on real hair: a pale one on the surface and a coloured one from inside
    vec3 c = alb*(key*.90+amb*.76)*deep;
    vec3 H = normalize(uKeyDir+V), T1 = normalize(T+cn*(.10+.16*(rn.y-.5))), T2 =
        normalize(T-cn*(.16+.2*(rn.w-.5)));
    float a1 = dot(T1, H), a2 = dot(T2, H), s1 = pow(max(0., 1.-a1*a1), 46.), s2 =
        pow(max(0., 1.-a2*a2), 13.);
    c += uKeyCol*A.w*d*deep*smoothstep(.15, .7, h)*
        (s1*.13*mix(vec3(1.), light, .72+.2*uFine)+s2*.34*light)*(1.-.7*knit);
    // the light from behind: ends at the edge let it through
    float nv = abs(dot(nrm, V)), edge = pow(1.-min(1., nv), 1.8), thru =
        pow(clamp(dot(-V, uRimDir)*.5+.62, 0., 1.), 2.);
    c += mix(sqrt(base), vec3(1., .90, .76), .05)*uRimCol*
        (clamp((dot(cn, uRimDir)+.35)/1.35, 0., 1.)*(.35+.9*edge)*h*.85+edge*thru*h*h*1.15)*
        mix(.4, 1., ao);
    c += light*amb*edge*h*h*.42;
    // the desk lamp: on the locks it reaches, through the ends that stand against it, and along
    // the strand
    if (uLampOn > .5) {
      float li;
      vec3 L = lampDir(p, li);
      vec2 ls = texelFetch(tL, id, 0).xy;
      vec3 LC = uLampC*li*mix(ls.x, ls.y, h);
      float ld = clamp((dot(cn, L)+.30)/1.30, 0., 1.), lt = dot(T, L), sl =
          sqrt(max(0., 1.-lt*lt)), ph = pow(clamp(.5-.5*dot(V, L), 0., 1.), 2.);
      vec3 glow = lampSheen(base);
      vec3 by = mix(alb, vec3(dot(alb, vec3(.33))), .14)*LC*ld*(1.05+.45*sl)*deep*
          mix(.5, 1., ao);
      by += glow*LC*h*h*(edge*(.25+1.05*ph)*clamp((dot(cn, L)+.75)/1.75, 0., 1.)+.40*ph*ld);
      vec3 HL = normalize(L+V);
      float b1 = dot(T1, HL);
      by += LC*ld*deep*smoothstep(.2, .8, h)*pow(max(0., 1.-b1*b1), 30.)*.10*
          mix(vec3(1.), light, .6);
      c += by/(1.+.42*max(by.r, max(by.g, by.b)));
    }
    // the brightest ends keep their colour
    vec3 t = tone(c);
    float g = dot(t, vec3(.3, .59, .11));
    vC = max(mix(vec3(g), t, 1.12), 0.);
  }
`;
