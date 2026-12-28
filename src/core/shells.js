// The skin itself, for every material that is not hair: a lining, foil, clay, corduroy. Glass has
// its own file. All patterns live in the skin's own rest space, so they ride on it: nothing swims
// when the body moves.
import * as THREE from 'three';
import { STUDIO, TONE, NOISE, SHADOW, GROUND, coat } from './shaders/common.js';
import { EYES, SLOTS } from './shaders/eyes.js';
import { OCT } from './shaders/hair.js';
import { FETCH, LIGHT, ROOM } from './shaders/light.js';
import { MATERIALS } from '../parts/materials.js';
import { MARKS } from './cloth.js';
import { PILE_RIBS } from './bake.js';

// ---- points
// Skins with a mesh of their own (cloth.js): every point is given by a triangle of the body
export const OWN = { cord: true, clay: true };

// a point halfway between two points of the skin (fine.js)
const PAIR = `
    vec4 A = .5*(texelFetch(tA, at(aAB.x), 0)+texelFetch(tA, at(aAB.y), 0)), Ba =
        texelFetch(tB, at(aAB.x), 0), Bb = texelFetch(tB, at(aAB.y), 0);
    float dn = .5*(Ba.z+Bb.z);
    vec3 n = normalize(octD(Ba.xy)+octD(Bb.xy));
    vLs = .5*(texelFetch(tL, at(aAB.x), 0).x+texelFetch(tL, at(aAB.y), 0).x);
`;
// a point in a triangle of the skin (cloth.js, fineSkin in eyeparts.js)
const TRIANGLE = `
    ivec2 a = at(aTri.x), b = at(aTri.y), c = at(aTri.z);
    vec3 w = vec3(1.-aBar.x-aBar.y, aBar);
    vec4 A = texelFetch(tA, a, 0)*w.x+texelFetch(tA, b, 0)*w.y+texelFetch(tA, c, 0)*w.z, B0 =
        texelFetch(tB, a, 0), B1 = texelFetch(tB, b, 0), B2 = texelFetch(tB, c, 0);
    float dn = B0.z*w.x+B1.z*w.y+B2.z*w.z;
    vec3 n = normalize(octD(B0.xy)*w.x+octD(B1.xy)*w.y+octD(B2.xy)*w.z);
    vLs = texelFetch(tL, a, 0).x*w.x+texelFetch(tL, b, 0).x*w.y+texelFetch(tL, c, 0).x*w.z;
`;
const shellVert = (def) => {
  const own = OWN[def.shell],
    tri = own || def.hold;
  return /* glsl */ `
  precision highp sampler2D;
  in vec4 _light;
  in vec2 _coat;
  in float aPuff;
  in vec3 aSoft;
  ${tri ? 'in vec3 aTri; in vec2 aBar;' : 'in vec2 aAB;'}
  ${own ? 'in vec4 aCloth; out vec4 vC; out vec3 vU,vT;' : 'out vec3 vSun;'}
  ${FETCH}
  ${OCT}
  ${GROUND}
  uniform float uLen, uPuff, uDent;
  ${STUDIO}
  ${EYES}
  ${NOISE}
  out vec3 vR, vS, vP, vN;
  out vec4 vL;
  out vec3 vK;
  ivec2 at(float f) {
    int v = int(f+.5);
    return ivec2(v%128, v/128);
  }
  void main() {
    ${tri ? TRIANGLE : PAIR}
    vec3 p = position+A.xyz, n0 = normalize(normal), k = cross(n0, n), e = aSoft-n0;
    vec3 soft = normalize(n+e+cross(k, e)+cross(k, cross(k, e))/(1.+max(-.95, dot(n0, n))));
    ${own ? '' : 'n=soft;'}
    float kn = _coat.y, f = aPuff;
    ${own ? '' : 'vSun=p+n*(uPuff*f+.007); vSun.y=max(vSun.y,.007);'}
    p += n*uPuff*f;
    ${own ? 'vU=p;' : ''}
    ${def.shell === 'clay' ? 'p+=n*aCloth.x*(1.-.8*eyeSocket(p, .05));' : ''}
    ${def.shell === 'cord' ? 'p-=n*.0075*exp(-aCloth.z*aCloth.z/.00011);' : ''}
    p -= n*uDent*eyeSocket(p, .030);
    p = eyeSkin(p, n);
    p.y = ground(p.y);
    vR = position;
    vS = normal;
    vP = p;
    vN = soft;
    vL = _light;
    vK = vec3(A.w, kn, dn);
    ${own ? 'vC=aCloth; vT=aSoft;' : ''}
    gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
  }
`;
};

// ---- pixels
// the key light's shadow, asked for every pixel; on the side turned away the soft value of the
// skin's points is enough
const SUN = /* glsl */ `
  float sun(vec3 N, float old) {
    float f = dot(N, uKeyDir);
    if (f < -.22) return old;
    return mix(old, softShadow(vSun, .0022, grain(gl_FragCoord.xy), SUN_A, SUN_B),
        smoothstep(-.22, .02, f));
  }
`;
// for a mesh of its own: slopes of anything given at its points, measured over the picture, and the
// shadow asked for every pixel once we are close
const CLOSE = /* glsl */ `
  in vec4 vC;
  in vec3 vU, vT;
  uniform float uNear;
  uniform sampler2D tPile, tYarn, tClay, tMarks;
  ${SHADOW}
  vec3 r1_, r2_;
  void frame_(vec3 N) {
    vec3 dx = dFdx(vP), dy = dFdy(vP);
    r1_ = cross(dy, N);
    r2_ = cross(N, dx);
    float d = dot(dx, r1_);
    d = (d < 0. ? -1. : 1.)/max(abs(d), 1e-14);
    r1_ *= d;
    r2_ *= d;
  }
  vec3 grad(float x) {
    return dFdx(x)*r1_+dFdy(x)*r2_;
  }
  float shade_(vec3 N, float old) {
    return uNear < .02 ? old : mix(old,
        softShadow(vU+N*.004, .005, grain(gl_FragCoord.xy), SUN_A, SUN_B), uNear);
  }
`;
const shellHead = (def) => /* glsl */ `
  precision highp float;
  precision highp sampler2D;
  in vec3 vR, vS, vP, vN;
  ${OWN[def.shell] ? CLOSE : 'in vec3 vSun;' + SHADOW}
  in vec4 vL;
  in vec3 vK;
  out vec4 o;
  uniform vec3 uC;
  ${coat('vP', 'vR')}
  ${STUDIO}
  ${TONE}
  ${NOISE}
  ${EYES}
  ${LIGHT}
  ${GROUND}
  ${OWN[def.shell] ? '' : SUN}
  // the relief of a skin, as a height
  float H(vec3 r, float f);
  vec3 bump(vec3 N, float k) {
    vec3 dx = dFdx(vP), dy = dFdy(vP), rx = dFdx(vR), ry = dFdy(vR);
    float fx = dFdx(vK.z), fy = dFdy(vK.z), h = H(vR, vK.z), a = H(vR+rx, vK.z+fx)-h, b =
        H(vR+ry, vK.z+fy)-h;
    vec3 r1 = cross(dy, N), r2 = cross(N, dx);
    float d = dot(dx, r1);
    return normalize(abs(d)*N-sign(d)*k*(a*r1+b*r2)+N*1e-12);
  }
  // noise smooth enough for a mirror
  float n5(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f*f*f*(f*(f*6.-15.)+10.);
    return mix(mix(mix(h13(i), h13(i+vec3(1, 0, 0)), f.x),
        mix(h13(i+vec3(0, 1, 0)), h13(i+vec3(1, 1, 0)), f.x), f.y),
        mix(mix(h13(i+vec3(0, 0, 1)), h13(i+vec3(1, 0, 1)), f.x),
        mix(h13(i+vec3(0, 1, 1)), h13(i+vec3(1, 1, 1)), f.x), f.y), f.z);
  }
`;
const SHELLS = {
  // the lining under loops and stitches, seen only in the gaps. Under a knit it is yarn too: where
  // rows part, wool is seen and not a hole
  under: (def) => /* glsl */ `
  uniform sampler2D tYarn;
  float H(vec3 r, float f) {
    return 0.;
  }
  void main() {
    vec3 N = normalize(vN);
    float ao = clamp(vL.w, 0., 1.);
    vec3 li = lampOn(N, .3, vK.x, ao)+ambient(normalize(vL.xyz+N))*mix(.34, 1., ao);
    li *= nearGround(vP.y, N);
    vec3 w = pow(abs(normalize(vS)), vec3(4.));
    w /= w.x+w.y+w.z;
    vec4 fe = texture(tYarn, vR.yz*11.)*w.x+texture(tYarn, vR.zx*11.)*w.y+
        texture(tYarn, vR.xy*11.)*w.z;
    vec3 c = pow(uC, vec3(${def.knit ? '1.32' : '1.5'}))*mix(${def.knit ? '.30, .72' : '.12, .46'}, fe.b)*li;
    o = vec4(tone(c), 1.);
  }
`,
  // foil party balloon: two sheets welded along the outline, so the foil gathers there in pleats
  foil: () => /* glsl */ `
  float H(vec3 r, float f) {
    float e = abs(vS.z), k = exp(-e*e*16.), t = exp(-e*e*45.);
    return ((n5(r*vec3(30., 30., 5.))-.5)*.016*k+(n5(r*vec3(62., 62., 8.)+3.)-.5)*.0095*t)*
        (1.-vK.y)+(n5(r*5.)-.5)*.010;
  }
  ${ROOM}
  void main() {
    vec3 N0 = normalize(vN), V = normalize(cameraPosition-vP), N =
        bump(N0, 1.-vK.y);
    float e = byEye(vP, N, .55)*nearGround(vP.y, normalize(vN)), ao = clamp(vL.w, 0., 1.),
        sh = sun(N0, vK.x);
    vec3 R = reflect(-V, N);
    float nv = clamp(dot(N, V), 0., 1.);
    vec3 tint = pow(uC, vec3(.92)), F = mix(tint, vec3(1.), pow(1.-nv, 4.)*.55);
    float occ = mix(.30, 1., ao)*mix(.62, 1., sh)*e;
    vec3 ground = uC*.30*smoothstep(.0, -.8, R.y)*smoothstep(.35, .0, vP.y);
    vec3 li = lampOn(N, .2, sh, ao)+ambient(N)*mix(.34, 1., ao);
    ground = ground*uRoom+uC*lampPool(vP, R)*.55;
    vec3 c = (room(R)*F*1.05+ground)*occ+uC*li*.20*e+lampGlint(vP, R, .05)*F*vLs*1.1+
        lampSheen(uC)*lampEdge(vP, N, V, 2.2)*vLs*1.3;
    float weld = exp(-vS.z*vS.z*2600.)*(1.-vK.y);
    c *= 1.-.35*weld;
    o = vec4(vivid(c), 1.);
  }
`,
  // modelling clay. The big forms are in the mesh (cloth.js, pressed): lumps, flats, dents, joins.
  // Here: its grain and scratches, and the marks of thumbs and tools
  clay: () => /* glsl */ `
  uniform vec4 uMarkAt[${MARKS}], uMarkUp[${MARKS}];
  uniform vec3 uMarkN[${MARKS}];
  float H(vec3 r, float f) {
    return 0.;
  }
  void main() {
    vec3 V = normalize(cameraPosition-vP), N0 = normalize(vN), S = normalize(vT);
    frame_(N0);
    vec3 w = pow(abs(S), vec3(5.));
    w /= w.x+w.y+w.z;
    vec3 q = vR/.24+vec3(0., .31, .17);
    vec4 X = texture(tClay, q.yz), Y = texture(tClay, q.zx+.4), Z = texture(tClay, q.xy+.7);
    vec3 d = vec3(0., X.xy*2.-1.)*w.x;
    d += vec3(Y.y*2.-1., 0., Y.x*2.-1.)*w.y+vec3(Z.xy*2.-1., 0.)*w.z;
    float cav = X.b*w.x+Y.b*w.y+Z.b*w.z, rub = X.a*w.x+Y.a*w.y+Z.a*w.z, press = 0.;
    vec3 gx = dFdx(vR), gy = dFdy(vR);
    for (int i = 0; i < ${MARKS}; i++) {
      vec3 e = vR-uMarkAt[i].xyz;
      float r = uMarkAt[i].w;
      if (dot(e, e) > r*r*2.) continue;
      vec3 t = uMarkUp[i].xyz, b = cross(t, uMarkN[i]);
      vec2 u = vec2(dot(e, b), dot(e, t))/r;
      if (abs(dot(e, uMarkN[i])) > r*.9 || max(abs(u.x), abs(u.y)) > .98) continue;
      float k = uMarkUp[i].w;
      vec2 c = vec2(mod(k, 2.), floor(k/2.)), uv = (c+.5+u*.49)*.5;
      vec4 M = textureGrad(tMarks, uv, vec2(dot(gx, b), dot(gx, t))/r*.245,
          vec2(dot(gy, b), dot(gy, t))/r*.245);
      vec2 g = M.xy*2.-1.;
      float on = smoothstep(.98, .9, max(abs(u.x), abs(u.y)));
      d = mix(d, d*.45, M.a*on)+(b*g.x+t*g.y)*on*1.05;
      cav = mix(cav, M.b, M.a*on*.75);
      press = max(press, M.a*on);
    }
    d -= S*dot(d, S);
    vec3 k = cross(S, N0);
    d = d+cross(k, d)+cross(k, cross(k, d))/(1.+max(-.9, dot(S, N0)));
    vec3 M = N0, N = normalize(N0-d*1.5);
    float e = byEye(vP, N, .25)*nearGround(vP.y, N0), sh = shade_(N0, vK.x), join = vC.y,
        ao = clamp(vL.w, 0., 1.)*mix(1., .62, join), nv = clamp(dot(N, V), 0., 1.);
    vec3 L = ambient(normalize(vL.xyz*.6+N))*mix(.34, 1., ao)*.72, li =
        lampOn(N, .16, sh, ao)+L;
    vec3 thru = pow(uC, vec3(.72))*uKeyCol*.09*smoothstep(-.35, .1, dot(M, uKeyDir))*
        smoothstep(.45, .0, dot(M, uKeyDir));
    float mott = .93+.10*n3(vR*15.)+.05*n3(vR*4.+9.);
    vec3 body = mix(uC, pow(uC, vec3(.90)), .35*rub);
    li = warm(li, uC);
    // an oily sheen: wide and low, a little tighter where a thumb pressed it smooth
    vec3 c = body*li*mott*mix(.58, 1.12, smoothstep(.10, .80, cav))+thru*sh;
    vec3 Hh = normalize(uKeyDir+V), Hf = normalize(uFillDir+V);
    float gl = mix(17., 34., clamp(rub*.7+press*.5-.2, 0., 1.)), nh = max(0., dot(N, Hh)),
        sp = pow(nh, gl)*(gl+8.)/64.+.35*pow(max(0., dot(M, Hh)), 7.)*.35;
    float F = .030+.20*pow(1.-nv, 5.);
    c += lampSheen(uC)*lampEdge(vP, N, V, 1.5)*vLs*1.15+lampGlint(vP, reflect(-V, N), .30)*
        vLs*(.05+.25*pow(1.-nv, 4.));
    c += uKeyCol*sh*sp*.150*mix(.60, 1.25, cav)+uFillCol*pow(max(0., dot(N, Hf)), 14.)*.10*
        ao+studio(reflect(-V, N), .9)*F*.42*mix(.3, 1., ao);
    c *= e;
    o = vec4(vivid(c), 1.);
  }
`,
  // corduroy: flat pieces sewn together, ribs of cut pile with the bare weave between them.
  // vC: number of the rib, way along it, way to the seam, piece
  cord: () => /* glsl */ `
  // 1 on the ridge, 0 in the furrow
  float wale(float f) {
    float x = abs(fract(f)-.5)*2.;
    return pow(max(0., 1.-pow(x*1.06, 2.2)), .72);
  }
  float H(vec3 r, float f) {
    return 0.;
  }
  void main() {
    vec3 V = normalize(cameraPosition-vP), N0 = normalize(vN);
    frame_(N0);
    float f = vC.x, l = vC.y/.0172, fw = fwidth(f), blur = smoothstep(.25, .6, fw), d = vC.z;
    vec3 gf = grad(f), gl = grad(l), gd = grad(d), ef = normalize(gf+1e-9), el =
        normalize(gl-ef*dot(gl, ef)+1e-9);
    float rib = floor(f), id = h12(vec2(rib+90., vC.w*7.+3.)), w = wale(f), dw =
        (wale(f+.02)-wale(f-.02))/.04;
    vec2 uv = vec2(f, l+id*${PILE_RIBS}.)/${PILE_RIBS}.;
    vec4 T = textureGrad(tPile, uv, vec2(dFdx(f), dFdx(l))/${PILE_RIBS}.,
        vec2(dFdy(f), dFdy(l))/${PILE_RIBS}.);
    vec2 tn = T.xy*2.-1.;
    // a rib is a little fuller here, thinner there; the pile is stroked this way and that
    float full = .86+.28*n3(vec3(f*.21, l*.16, vC.w*3.)), lay = n3(vR*8.)-.5, lay2 =
        n3(vR*27.+3.)-.5;
    float sew = exp(-d*d/.000030);
    vec3 N = N0-gf*dw*.0052*full*(1.-blur)*(1.-.5*sew)+gd*
        (-2.*d/.00011*.0060*exp(-d*d/.00011));
    vec3 M = normalize(N);
    N = normalize(N+(ef*tn.x*.95+el*tn.y*.75)*mix(.6, 1., T.a)*(1.-blur)+el*
        (lay*.5+lay2*.35)*w);
    w = mix(w, .75, blur);
    float e = byEye(vP, N, .55)*nearGround(vP.y, normalize(vN)), ao = clamp(vL.w, 0., 1.)*
        mix(1., .30, sew), sh = shade_(N0, vK.x);
    vec3 li = lampOn(N, .25, sh, ao)+ambient(normalize(vL.xyz+N))*mix(.34, 1., ao)*.72;
    float nap = clamp((T.b-.10)*1.18, 0., 1.), worn = n3(vR*9.);
    vec3 pileC = mix(pow(uC, vec3(1.34))*.72, pow(uC, vec3(.80)), nap), base =
        pow(uC, vec3(1.45))*mix(.30, .95, T.b);
    vec3 a = mix(base, pileC, smoothstep(.0, .62, w));
    li = warm(li, uC);
    vec3 c = a*li*(.86+.24*worn)*mix(.55, 1., smoothstep(.0, .8, w));
    float gz = pow(1.-clamp(dot(M, V), 0., 1.), 2.4);
    c += pow(uC, vec3(.72))*(uKeyCol*sh*.55+uSky*.35*ao)*gz*w*.70*(.55+.75*nap);
    c += lampSheen(uC)*lampEdge(vP, N, V, 1.5)*vLs*mix(.35, 1., w)*1.2;
    c *= e;
    o = vec4(vivid(c), 1.);
  }
`,
};

const coarse = globalThis.matchMedia?.('(pointer:coarse)').matches,
  SAMPLES = coarse ? { SUN_A: 7, SUN_B: 11 } : { SUN_A: 10, SUN_B: 18 };
export const shellMaterial = (id, uniforms) => {
  const def = MATERIALS[id];
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms,
    defines: { ...SAMPLES },
    vertexShader: shellVert(def),
    fragmentShader: shellHead(def) + SHELLS[def.shell](def),
  });
};
