// What stands next to the eye itself: its lids, the cord sewn round it, and skin fine enough to
// rise against it. A lid wears the material of the body: the same pixel shaders, drawn over the
// ball.
import * as THREE from 'three';
import { MATERIALS } from '../parts/materials.js';
import { SHADOW, STUDIO, TONE, NOISE, coat as flowing } from './shaders/common.js';
import { LAMP_SHADOW } from './shaders/lamp.js';
import { EYES } from './shaders/eyes.js';
import { OWN, shellMaterial } from './shells.js';
import { curlMaterial } from './curls.js';
import { threadMaterial } from './thread.js';

const LIT = `
  ${LAMP_SHADOW}
  out float vLs;
  float lampHere(vec3 p) {
    return lampShadow(p, .016, 0., 6, 10);
  }
`;

// ---- lids: a sheet with a rounded hem that rolls over the ball. t: from corner to corner, e:
// angle over the ball, g: height over it
const LID_FORM = /* glsl */ `
  uniform vec4 uS;
  uniform vec2 uLid;
  uniform float uSide, uThick;
  uniform int uSlot;
  float rr() {
    return (uS.y+uS.z)*.5;
  }
  float hem() {
    return uSide > 0. ? uLid.x : uLid.y;
  }
  vec3 lidAt(float t, float e, float g) {
    float q = clamp(t, -1., 1.)*1.5708, c = cos(q), a = abs(t), k = 1.-pow(min(a, 1.), 5.);
    vec3 r = uS.xyz+g*mix(-.25, 1., k)+uEyeK.x*.30,
        s = vec3(sin(q), c*sin(e), c*cos(e)), p = s*r;
    if (s.z < 0.) p.z *= .62;
    // the corners are tucked into the skin
    p.z -= uEyeK.x*1.5*smoothstep(.80, 1., a);
    return p;
  }
  vec3 lidNormal(float t, float e, float g) {
    vec3 a = lidAt(t+.01, e, g)-lidAt(t-.01, e, g), b = lidAt(t, e+.02, g)-lidAt(t, e-.02, g);
    return normalize(cross(a, b));
  }
  float lidShade(vec3 p) {
    vec2 g;
    return mix(.40, 1., smoothstep(-.6*uEyeK.x, 3.*uEyeK.x, -eyeSd(p.xy, uSlot, g)));
  }
`;
const sheet = (def) => /* glsl */ `
  ${SHADOW}
  ${STUDIO}
  ${LIT}
  ${NOISE}
  ${EYES}
  ${LID_FORM}
  uniform float uPuff;
  out vec3 vR, vS, vP, vN, vK;
  out vec4 vL;
  ${OWN[def.shell] ? 'out vec4 vC; out vec3 vU,vT;' : 'out vec3 vSun;'}
  vec3 at(float t, float v) {
    float e = hem();
    if (v < .25) {
      float f = v*12.56637;
      return lidAt(t, e-uSide*uThick*.5/rr()*sin(f), uThick*(.5-.5*cos(f)));
    }
    v = (v-.25)/.75;
    return lidAt(t, e+uSide*2.6*v*(.35+.65*v), uThick);
  }
  void main() {
    float t = position.x, v = position.y, w = v < .25 ? v*2.*uThick : uThick*.5+(v-.25)/.75*
        2.6*(.35+.65*(v-.25)/.75)*rr();
    vec3 p = at(t, v), n = cross(at(t+.012, v)-at(t-.012, v),
        at(t, min(1., v+.012))-at(t, max(0., v-.012)))*uSide;
    n = normalize(n+vec3(0., 0., 1e-9));
    vP = (modelMatrix*vec4(p, 1.)).xyz;
    vN = mat3(modelMatrix)*n;
    vR = vec3(t*1.5708*uS.x+float(uSlot)*3., w*uSide+uSide, -.7);
    vS = vec3(0., 0., -1.);
    float ao = lidShade(p)*mix(.45, 1., smoothstep(.02, .22, v));
    vL = vec4(0., 0., 0., ao);
    vK = vec3(softShadow(vP+vN*.006, .010, 0., 8, 14), 0., 0.);
    vLs = lampHere(vP+vN*.006);
    ${OWN[def.shell] ? 'vC=vec4(t*1.5708*uS.x/.0172+40.5,' + (def.shell === 'clay' ? '0.' : 'w') + ',1.,float(uSlot)+20.);  vU=vP; vT=vec3(0.,0.,1.);' : 'vSun=vP+vN*.006;'}
    gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.);
  }
`;
// stitches: the same yarn as on the body, worked over the ball in small columns
const stitches = /* glsl */ `
  in vec2 aAt;
  ${SHADOW}
  ${STUDIO}
  ${LIT}
  ${EYES}
  ${LID_FORM}
  out vec3 vP, vN, vM, vT;
  out vec4 vQ, vSk;
  out vec2 vI;
  out float vW;
  vec3 line(float t, float s) {
    float a = t*1.5-.25;
    return vec3(s*(.085+.31*smoothstep(-.25, .92, a)-.13*smoothstep(.85, 1.3, a)), a, .85*
        sin(clamp((a+.22)/1.42, 0., 1.)*3.1416)-.42+.18*(1.-t));
  }
  float X0, W0, WD, HT;
  vec3 at(vec3 q) {
    float w = max(W0+q.y*HT*uSide, .22*HT);
    return lidAt((X0+q.x*WD)/(1.5708*uS.x), hem()+uSide*w/rr(), uThick*.8+WD*.5*q.z);
  }
  void main() {
    float U = uEyeK.x, t = position.y, s = position.z;
    WD = U*2.95;
    HT = U*2.35;
    X0 = aAt.x*WD;
    W0 = aAt.y*HT+(uSide > 0. ? .12 : 1.14)*HT;
    if (abs(X0) > 1.42*uS.x || W0/rr() > 2.3) {
      gl_Position = vec4(2., 2., 2., 1.);
      return;
    }
    float tt = X0/(1.5708*uS.x), e = hem()+uSide*W0/rr(), grow =
        smoothstep(1.46, 1.15, abs(X0)/uS.x);
    vec3 q = line(t, s), C = at(q), n = lidNormal(tt, e, 0.), T =
        normalize(at(line(t+.03, s))-at(line(t-.03, s))), X = normalize(cross(T, n)), Y =
        cross(X, T), N = X*cos(position.x)+Y*sin(position.x);
    C += N*WD*.5*grow*(.60-.16*pow(abs(2.*t-1.), 3.));
    mat3 M = mat3(modelMatrix);
    vP = (modelMatrix*vec4(C, 1.)).xyz;
    vN = M*N;
    vM = M*n;
    vT = M*T;
    float id = fract(aAt.x*.618+aAt.y*.381);
    vQ = vec4(position.x, t, q.z+.3*sin(position.x), s);
    vSk = vec4(0., 0., 0., lidShade(C));
    vW = 1.;
    vI = vec2(softShadow(vP+vM*.008, .012, 0., 8, 12), id);
    vLs = lampHere(vP+vM*.008);
    gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.);
  }
`;
// loops: the same small coils, a size smaller
const loops = /* glsl */ `
  in vec2 aAt;
  in vec4 aRnd;
  ${SHADOW}
  ${STUDIO}
  ${LIT}
  ${EYES}
  ${LID_FORM}
  out vec3 vP, vN, vX, vB;
  out vec4 vQ, vSk;
  out vec2 vI;
  vec3 root, e1, e2, ax, nn;
  float R0, turn;
  vec3 at(float t) {
    float a = aRnd.x*6.283+t*turn, r = R0*(1.-.35*t);
    return root+nn*R0*(.45+1.1*t+.6*aRnd.z)+(cos(a)*e1+sin(a)*e2)*r+ax*(t-.5)*R0*1.9;
  }
  void main() {
    float U = uEyeK.x, x = aAt.x*U, shut = smoothstep(.34, .13, uLid.x-uLid.y), w =
        (aAt.y-.55+.45*shut)*U, e = hem()+uSide*w/rr(), tt = x/(1.5708*uS.x);
    if (abs(tt) > .95 || w/rr() > 2.3) {
      gl_Position = vec4(2., 2., 2., 1.);
      return;
    }
    root = lidAt(tt, e, uThick*.7);
    nn = lidNormal(tt, e, 0.);
    vec3 tn = normalize(cross(nn, vec3(0., 1., .3))), bt = cross(nn, tn);
    float a = aRnd.y*6.283, t = position.y;
    vec3 dir = cos(a)*tn+sin(a)*bt;
    ax = normalize(dir+nn*(aRnd.w-.35)*.7);
    e1 = normalize(cross(ax, nn+dir*.01));
    e2 = cross(ax, e1);
    // loops make way for the closing line
    R0 = U*1.15*(.72+.6*aRnd.z)*(1.-.45*shut*smoothstep(3.2, .8, aAt.y))*
        smoothstep(.97, .80, abs(tt));
    turn = 6.283*(1.5+.7*aRnd.w);
    mat4 M = modelMatrix;
    vec3 p = (M*vec4(at(t), 1.)).xyz, T = normalize(mat3(M)*(at(t+.04)-at(t-.04))+1e-6), V =
        normalize(cameraPosition-p), X = normalize(cross(T, V));
    p += X*position.x*U*.60*(.85+.3*aRnd.x)*(1.-.96*pow(abs(2.*t-1.), 3.));
    vP = p;
    vX = X;
    vN = normalize(mat3(M)*(nn+.5*(cos(a*3.)*tn+sin(a*5.)*bt)*.5));
    vB = V;
    vQ = vec4(position.x, t, .25+.55*t+.2*aRnd.z, 1.);
    vSk = vec4(0., 0., 0., lidShade(root));
    vI = vec2(softShadow(vP+vN*.008, .012, 0., 8, 12), aRnd.y);
    vLs = lampHere(vP+vN*.008);
    gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
  }
`;
// short pile: laid towards the hem above, away from it below. The light is the one of
// shaders/hair.js
const pile = /* glsl */ `
  in vec2 aAt;
  in vec4 aRnd;
  uniform float uLen, uFine;
  vec3 coatP = vec3(0.);
  ${flowing('coatP')}
  ${SHADOW}
  ${STUDIO}
  ${LIT}
  ${TONE}
  ${EYES}
  ${LID_FORM}
  out vec3 vC;
  out vec2 vH;
  vec3 root, dir, cu;
  float L;
  vec3 at(float h) {
    return root+dir*L*h+cu*L*sin(h*3.4+aRnd.w*6.28)*h*h*.24;
  }
  void main() {
    float U = uEyeK.x, h = position.y, x = aAt.x*U, w = aAt.y*U, e = hem()+uSide*w/rr(), tt =
        x/(1.5708*uS.x);
    if (abs(tt) > .97 || w/rr() > 2.2) {
      gl_Position = vec4(2., 2., 2., 1.);
      return;
    }
    root = lidAt(tt, e, uThick*.92);
    vec3 n = lidNormal(tt, e, 0.), dn =
        normalize(lidAt(tt, e-.05, uThick)-lidAt(tt, e+.05, uThick)), sd = cross(n, dn);
    L = min(uLen*.55, U*4.0)*(.50+.75*aRnd.z)*
        smoothstep(1., .86, abs(tt))*
        (uSide > 0. ? 1. : mix(.45, 1., smoothstep(0., 3., aAt.y)));
    float clump = sin(aAt.x*.9+sin(aAt.y*.5)*2.)*.35;
    dir = normalize(n*(.16+.26*aRnd.y)+dn*(.95-.35*smoothstep(3., 0., aAt.y))+sd*
        ((aRnd.w-.5)*.9+clump*.5+tt*.35));
    cu = normalize(cross(dir, n)+1e-4);
    mat3 M = mat3(modelMatrix);
    vec3 p = (modelMatrix*vec4(at(h), 1.)).xyz, T =
        normalize(M*(at(min(1., h+.12))-at(max(0., h-.12)))), V =
        normalize(cameraPosition-p), side = normalize(cross(T, V)), N = normalize(M*n);
    vH = vec2(position.x, h);
    p += side*position.x*uWide*mix(.80, .36, uFine)*mix(.55, 1.35, aRnd.y*aRnd.y)*
        (1.-pow(h, 1.8)*.95)*(.75+.5*min(1., h*3.));
    gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
    coatP = p;
    vLs = lampHere(p+N*.008);
    vec3 cn = normalize(N+M*dir*.30+M*sd*clump*.5);
    float ao = mix(.45, 1., lidShade(root)), sh = softShadow(p+N*.008, .012, 0., 8, 12),
        deep = mix(.50, 1., smoothstep(.0, .7, h)), tl = dot(T, uKeyDir), sinl =
        sqrt(max(0., 1.-tl*tl)), d = clamp((dot(cn, uKeyDir)+.28)/1.28, 0., 1.);
    vec3 key = uKeyCol*(d*.80+.32*sinl*d)*mix(.07, 1., sh)*mix(1., ao, .35)+uFillCol*
        clamp((dot(cn, uFillDir)+.3)/1.3, 0., 1.)*ao, amb = ambient(cn)*mix(.34, 1., ao),
        light = pow(uC, vec3(.80)), dark = pow(uC, vec3(1.45))*.85, c =
        mix(dark, mix(uC, light, .7), smoothstep(.10, 1., h))*(.72+.30*aRnd.y+.10*clump)*
        (key*.90+amb*.76)*deep;
    vec3 H = normalize(uKeyDir+V), T1 = normalize(T+cn*(.10+.16*(aRnd.y-.5))), T2 =
        normalize(T-cn*(.16+.2*(aRnd.w-.5)));
    float a1 = dot(T1, H), a2 = dot(T2, H);
    c += uKeyCol*sh*d*deep*smoothstep(.15, .7, h)*
        (pow(max(0., 1.-a1*a1), 46.)*.13*mix(vec3(1.), light, .72)+
        pow(max(0., 1.-a2*a2), 13.)*.34*light);
    c += light*amb*pow(1.-min(1., abs(dot(N, V))), 1.8)*h*h*.42;
    c += (mix(dark, light, h)*lampAt(p, cn, .3)*deep+lampSheen(uC)*lampEdge(p, N, V, 1.4)*h*
        h*.8)*vLs*mix(.5, 1., ao);
    vec3 q = tone(c);
    float g = dot(q, vec3(.3, .59, .11));
    vC = max(mix(vec3(g), q, 1.12), 0.);
  }
`;
// where two lids meet: one dark line, thin at the corners. Without it a shut eye in fur or wool is
// a lump; with it, it sleeps or laughs
const seam = (grow) => /* glsl */ `
  ${SHADOW}
  ${STUDIO}
  ${EYES}
  ${LID_FORM}
  out vec3 vP, vN;
  out float vS;
  void main() {
    float U = uEyeK.x, shut = smoothstep(.34, .13, uLid.x-uLid.y), t = (position.x*2.-1.)*
        .93, b = position.y, r = U*${grow ? '.78' : '.50'}*shut*
        sqrt(max(0., 1.-pow(abs(t)/.93, 3.))), e = (uLid.x+uLid.y)*.5;
    if (shut < .01) {
      gl_Position = vec4(2., 2., 2., 1.);
      return;
    }
    float g = uThick+U*${(grow || 0.05).toFixed(2)};
    vec3 n = lidNormal(t, e, g), T = normalize(lidAt(t+.01, e, g)-lidAt(t-.01, e, g)), Y =
        cross(n, T), d = Y*cos(b)+n*sin(b);
    vP = (modelMatrix*vec4(lidAt(t, e, g)+d*r, 1.)).xyz;
    vN = mat3(modelMatrix)*d;
    vS = t;
    gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.);
  }
`;
const seamFrag = `
  precision highp float;
  in vec3 vP, vN;
  in float vS;
  out vec4 o;
  uniform vec3 uC;
  ${STUDIO}
  ${TONE}
  void main() {
    vec3 N = normalize(vN), V = normalize(cameraPosition-vP), H = normalize(V+uKeyDir);
    o = vec4(tone(mix(vec3(.012, .011, .014), uC*uC, .10)*
        (uKeyCol*max(0., dot(N, uKeyDir))+uSky)+.10*pow(max(0., dot(N, H)), 40.)), 1.);
  }
`;
// a knitted lid ends in the same yarn, twisted: no loose loops at the edge
const hemRope = /* glsl */ `
  ${SHADOW}
  ${STUDIO}
  ${LIT}
  ${EYES}
  ${LID_FORM}
  out vec3 vP, vN, vM;
  out vec4 vA;
  out float vK;
  void main() {
    float U = uEyeK.x, t = (position.x*2.-1.)*.955, b = position.y, n =
        floor(3.14159*uS.x/(2.6*U)+.5), a = position.x*n, r = U*.74*
        sqrt(max(0., 1.-pow(abs(t)/.955, 8.))), e = hem()+uSide*.30*U/rr(), g = uThick*.62;
    vec3 N = lidNormal(t, e, g), T = normalize(lidAt(t+.01, e, g)-lidAt(t-.01, e, g)), Y =
        cross(N, T), d = Y*cos(b)+N*sin(b);
    float x = abs(cos(b+3.14159*a)), k = .86+.20*x;
    mat3 M = mat3(modelMatrix);
    vec3 p = lidAt(t, e, g)+d*r*k;
    vP = (modelMatrix*vec4(p, 1.)).xyz;
    vM = M*d;
    vN = normalize(M*(d-cross(T, d)*.20*sign(cos(b+3.14159*a))*-sin(b+3.14159*a)));
    vA = vec4(a, b, k, sin(b)*.7+.3);
    vK = softShadow(vP+vM*.006, .010, 0., 8, 14);
    vLs = lampHere(vP+vM*.006);
    gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.);
  }
`;
const pileFrag = `
  precision mediump float;
  in vec3 vC;
  in vec2 vH;
  out vec4 o;
  void main() {
    float r = 1.-vH.x*vH.x;
    o = vec4(vC*(.86+.24*r), 1.-.5*smoothstep(.55, 1., vH.y));
  }
`;
const C_IN = 'uniform vec3 uC; uniform float uWide; ';

// a lid on a glass body: jelly of the same colour, clear enough to belong to it and dense enough to
// hide the eye
const jelly = /* glsl */ `
  precision highp float;
  in vec3 vP, vN, vK;
  in vec4 vL;
  in float vLs;
  out vec4 o;
  uniform vec3 uC;
  uniform float uTint;
  ${flowing('vP')}
  ${STUDIO}
  ${TONE}
  void main() {
    vec3 N = normalize(vN), V = normalize(cameraPosition-vP), R = reflect(-V, N);
    if (dot(N, V) < 0.) N = -N;
    float nv = clamp(dot(N, V), 0., 1.), up = dot(N, uKeyDir)*.5+.5, ao = mix(.6, 1., vL.w);
    vec3 p = uC/max(max(uC.r, max(uC.g, uC.b)), .02), a =
        mix(mix(vec3(.80), p, .30), mix(uC, p, .12), uTint);
    vec3 c = a*(uKeyCol*(.30+.55*up)*mix(.6, 1., vK.x)+uSky*.55)*ao+a*lampAt(vP, N, .4)*vLs*
        .8;
    c += mix(vec3(1.), p, .2)*(uKeyCol*.9*disc(R, uKeyDir, .10, .10)+uSky*.7*pow(1.-nv, 3.))*
        ao+lampGlint(vP, R, .12)*vLs*.4;
    o = vec4(tone(c), 1.);
  }
`;
let geos;
const jitter = (
    (n) => () =>
      (n = (n * 16807) % 2147483647) / 2147483647
  )(7),
  inst = (base, at, rnd) => {
    const g = new THREE.InstancedBufferGeometry();
    for (const k in base.attributes) g.setAttribute(k, base.attributes[k]);
    g.setIndex(base.index);
    g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(at), 2));
    if (rnd) g.setAttribute('aRnd', new THREE.InstancedBufferAttribute(new Float32Array(rnd), 4));
    g.instanceCount = at.length / 2;
    return g;
  };
const grid = (a, b, f) => {
  const p = [],
    ix = [];
  for (let j = 0; j <= b; j++)
    for (let i = 0; i <= a; i++) {
      p.push(...f(i / a, j / b));
      if (i < a && j < b) {
        const k = j * (a + 1) + i;
        ix.push(k, k + 1, k + a + 1, k + a + 1, k + 1, k + a + 2);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(ix);
  return g;
};
const ribbon = (seg) => grid(1, seg, (i, j) => [i * 2 - 1, j, 0]);
function scatter(step, w, h) {
  const at = [],
    rnd = [];
  for (let y = 0; y < h; y += step)
    for (let x = -w; x < w; x += step) {
      at.push(x + jitter() * step, y + (jitter() * 0.9 + 0.05) * step);
      rnd.push(jitter(), jitter(), jitter(), jitter());
    }
  return [at, rnd];
}
const shapes = () =>
  (geos ||= {
    sheet: grid(48, 40, (i, j) => [
      i * 2 - 1,
      j < 0.3 ? (j / 0.3) * 0.25 : 0.25 + ((j - 0.3) / 0.7) * 0.75,
      0,
    ]),
    knit: (() => {
      const p = [],
        ix = [];
      for (const s of [-1, 1]) {
        const o = p.length / 3;
        for (let k = 0; k <= 7; k++)
          for (let j = 0; j < 7; j++) {
            p.push((j / 7) * 6.28319, k / 7, s);
            if (k < 7) {
              const a = o + k * 7 + j,
                b = o + k * 7 + ((j + 1) % 7);
              ix.push(a, a + 7, b, b, a + 7, b + 7);
            }
          }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setIndex(ix);
      const at = [];
      for (let y = 0; y < 18; y++) for (let x = -9; x <= 9; x++) at.push(x, y);
      return inst(g, at);
    })(),
    curls: inst(ribbon(26), ...scatter(1.35, 28, 34)),
    fur: inst(ribbon(5), ...scatter(0.27, 27, 30)),
    cord: grid(160, 12, (i, j) => [i, j * 6.28319, 0]),
  });
const lidKind = (id) => {
  const d = MATERIALS[id];
  return d.curls ? 'curls' : d.knit ? 'knit' : d.shell ? 'sheet' : 'fur';
};
// one lid: its sheet, and whatever grows on it. u: uniforms of the eye; side: 1 above, -1 below
export function makeLid(id, coat, u, side) {
  const d = MATERIALS[id],
    own = { ...coat, ...u, uSide: { value: side } },
    kind = lidKind(id),
    glass = d.shell === 'glass',
    base = d.shell && d.shell !== 'under' && !glass ? id : 'curls',
    S = shapes(),
    mk = (g, v, f, o = {}) => {
      const q = new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          glslVersion: THREE.GLSL3,
          uniforms: own,
          defines: { LID: 1, SUN_A: 7, SUN_B: 11 },
          vertexShader: v,
          fragmentShader: f,
          ...o,
        }),
      );
      q.frustumCulled = q.matrixAutoUpdate = q.visible = false;
      return q;
    };
  const out = [
    mk(
      S.sheet,
      'uniform vec3 uC; ' + sheet(MATERIALS[base]),
      glass ? jelly : shellMaterial(base, own).fragmentShader,
      { side: THREE.DoubleSide },
    ),
  ];
  if (side > 0)
    out.push(
      mk(S.cord, seam({ curls: 2.5, knit: 0.95, fur: 0.95 }[kind] || 0), seamFrag, {
        side: THREE.DoubleSide,
      }),
    );
  if (kind === 'knit')
    out.push(
      mk(S.cord, 'uniform vec3 uC; ' + hemRope, yarn, {
        side: THREE.DoubleSide,
        defines: { ROPE: 1 },
      }),
    );
  if (kind === 'knit') out.push(mk(S.knit, C_IN + stitches, threadMaterial(own).fragmentShader));
  if (kind === 'curls')
    out.push(
      mk(S.curls, C_IN + loops, curlMaterial(own).fragmentShader, {
        side: THREE.DoubleSide,
        alphaToCoverage: true,
      }),
    );
  if (kind === 'fur')
    out.push(mk(S.fur, C_IN + pile, pileFrag, { side: THREE.DoubleSide, alphaToCoverage: true }));
  return out;
}

// ---- a cord sewn round the eye: it covers the cut edge and closes the gap when the body turns.
// The line is laid in JS, RING points on the skin
export const RING = 128;
export function makeCord(id, coat, u) {
  const own = {
      ...coat,
      ...u,
      tRing: {
        value: new THREE.DataTexture(
          new Float32Array(RING * 4),
          RING,
          1,
          THREE.RGBAFormat,
          THREE.FloatType,
        ),
      },
      uRope: { value: new THREE.Vector4() },
    },
    rope = MATERIALS[id].knit ? 1 : 0;
  const q = new THREE.Mesh(
    shapes().cord,
    new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: own,
      defines: { ROPE: rope },
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
  precision highp sampler2D;
  uniform sampler2D tRing;
  uniform vec4 uRope; // radius, number of stitches, height
  ${SHADOW}
  ${STUDIO}
  ${LIT}
  ${EYES}
  out vec3 vP, vN, vM;
  out vec4 vA;
  out float vK;
  vec3 mid(float a) {
    a = fract(a)*${RING}.;
    int i = int(a);
    float f = a-float(i);
    vec3 p0 = texelFetch(tRing, ivec2((i+${RING - 1})%${RING}, 0), 0).xyz, p1 =
        texelFetch(tRing, ivec2(i%${RING}, 0), 0).xyz, p2 =
        texelFetch(tRing, ivec2((i+1)%${RING}, 0), 0).xyz, p3 =
        texelFetch(tRing, ivec2((i+2)%${RING}, 0), 0).xyz;
    return .5*(2.*p1+(p2-p0)*f+(2.*p0-5.*p1+4.*p2-p3)*f*f+(3.*p1-p0-3.*p2+p3)*f*f*f);
  }
  float rad(float a, float b) {
    float n = uRope.y;
  #if ROPE
    return uRope.x*(.86+.20*abs(cos(b+3.14159*n*a)));
  #else
    float s = abs(fract(n*a)-.5)*2.;
    return uRope.x*(1.-.20*smoothstep(.72, 1., s)*smoothstep(-.3, .8, sin(b)));
  #endif
  }
  vec3 at(float a, float b) {
    vec3 T = normalize(mid(a+.004)-mid(a-.004)), O = normalize(cross(vec3(0., 0., 1.), T)),
        Z = cross(T, O);
    return mid(a)+(O*cos(b)+Z*sin(b))*rad(a, b);
  }
  void main() {
    float a = position.x, b = position.y;
    vec3 p = at(a, b), n = normalize(cross(at(a, b+.05)-at(a, b-.05),
        at(a+.0015, b)-at(a-.0015, b))), T = normalize(mid(a+.004)-mid(a-.004)), O =
        normalize(cross(vec3(0., 0., 1.), T));
    if (dot(n, p-mid(a)) < 0.) n = -n;
    vP = (modelMatrix*vec4(p, 1.)).xyz;
    vN = mat3(modelMatrix)*n;
    vM = mat3(modelMatrix)*(O*cos(b)+cross(T, O)*sin(b));
    vA = vec4(a*uRope.y, b, rad(a, b)/uRope.x, sin(b));
    vK = softShadow(vP+uKeyDir*.035, .010, 0., 8, 14);
    vLs = lampHere(vP+vM*.012);
    gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.);
  }
`,
      fragmentShader: yarn,
    }),
  );
  q.frustumCulled = q.matrixAutoUpdate = q.visible = false;
  q.rope = rope;
  return q;
}
const yarn = /* glsl */ `
  precision highp float;
  in vec3 vP, vN, vM;
  in vec4 vA;
  in float vK, vLs;
  out vec4 o;
  uniform vec3 uC;
  ${flowing('vP')}
  ${STUDIO}
  ${TONE}
  ${NOISE}
  void main() {
    vec3 N = normalize(vN), M = normalize(vM), V = normalize(cameraPosition-vP);
    float ao = mix(.30, 1., smoothstep(-.75, .65, vA.w)), fr =
        n3(vec3(vA.x*22., vA.y*7., 3.)), d;
  #if ROPE
    float ply = vA.y+3.14159*vA.x, x = abs(cos(ply)), th = sin(ply*7.+vA.x*9.), fw =
        smoothstep(2., .7, fwidth(ply*7.));
    d = mix(.34, 1., smoothstep(.05, .6, x))*(.88+.16*th*fw+.16*(fr-.5));
    N = normalize(N+(fr-.5)*.4);
  #else
    float s = abs(fract(vA.x)-.5)*2., tw = sin(vA.y*9.+vA.x*20.), fw =
        smoothstep(2., .7, fwidth(vA.y*9.+vA.x*20.));
    d = mix(1., .52, smoothstep(.76, .98, s))*(.90+.10*tw*fw+.14*(fr-.5));
  #endif
    vec3 li = lampAt(vP, N, .3)*vLs*mix(.5, 1., ao)+uKeyCol*
        clamp((dot(N, uKeyDir)+.3)/1.3, 0., 1.)*mix(.06, 1., vK)*mix(1., ao, .5)+uFillCol*
        clamp((dot(N, uFillDir)+.3)/1.3, 0., 1.)*ao+ambient(normalize(M+N))*mix(.30, 1., ao)*
        .72, c = mix(pow(uC, vec3(1.42)), pow(uC, vec3(.88)), clamp(d, 0., 1.))*li*d;
    c += sqrt(uC)*uSky*.30*pow(1.-clamp(dot(M, V), 0., 1.), 2.5)*ao;
    c += lampSheen(uC)*lampEdge(vP, M, V, 1.4)*vLs*ao;
    vec3 t = tone(c);
    float g = dot(t, vec3(.3, .59, .11));
    o = vec4(max(mix(vec3(g), t, 1.10), 0.), 1.);
  }
`;

// ---- skin that can rise against an eye: triangles near the face are cut until no edge is longer
// than `fine`. A cut edge is cut for both its sides, so nothing opens. Every point keeps its place
// in one triangle of the simulated skin (aTri, aBar). geo: the body, or a mesh made from its
// triangles
export async function fineSkin(geo, near, rest, fine = 0.0042) {
  let p;
  const names = ['position', 'normal', '_light', '_coat', 'aPuff', 'aSoft', 'aCloth'].filter(
      (k) => geo.attributes[k],
    ),
    src = names.map((k) => geo.attributes[k]),
    size = src.map((a) => a.itemSize),
    old = src.map((a) => a.array),
    V = src.map(() => []),
    get = (j, i) => (i < n * size[j] ? old[j][i] : V[j][i - n * size[j]]),
    n = geo.attributes.position.count,
    tr = geo.attributes.aTri?.array,
    ba = geo.attributes.aBar?.array,
    ab = geo.attributes.aAB?.array,
    one = (L) => {
      const w = new Map();
      for (const [i, x] of L) if (x > 1e-6) w.set(i, (w.get(i) || 0) + x);
      return [...w];
    },
    first = (i) =>
      tr
        ? one([
            [tr[i * 3], 1 - ba[i * 2] - ba[i * 2 + 1]],
            [tr[i * 3 + 1], ba[i * 2]],
            [tr[i * 3 + 2], ba[i * 2 + 1]],
          ])
        : ab
          ? one([
              [ab[i * 2], 0.5],
              [ab[i * 2 + 1], 0.5],
            ])
          : [[i, 1]],
    more = [],
    where = (i) => (i < n ? first(i) : more[i - n]),
    pt = (i) =>
      i < n ? old[0].subarray(i * 3, i * 3 + 3) : V[0].slice((i - n) * 3, (i - n) * 3 + 3);
  const all = geo.index.array,
    far = [],
    O = old[0],
    mark = Array.from({ length: n }, (_, i) =>
      near(O[i * 3], O[i * 3 + 1], O[i * 3 + 2], old[1][i * 3 + 2]),
    );
  // only what lies by the face is worked on
  let I = [];
  for (let t = 0; t < all.length; t += 3) {
    const L = mark[all[t]] || mark[all[t + 1]] || mark[all[t + 2]] ? I : far;
    L.push(all[t], all[t + 1], all[t + 2]);
  }
  const cut = (a, b, E) => {
    if (!mark[a] && !mark[b]) return -1;
    const k = a < b ? a * 2097152 + b : b * 2097152 + a;
    if (E.has(k)) return E.get(k);
    let m = -1;
    const p = pt(a),
      r = pt(b);
    if ((p[0] - r[0]) ** 2 + (p[1] - r[1]) ** 2 + (p[2] - r[2]) ** 2 > fine * fine) {
      m = n + more.length;
      V.forEach((A, j) => {
        for (let q = 0; q < size[j]; q++)
          A.push((get(j, a * size[j] + q) + get(j, b * size[j] + q)) / 2);
      });
      const w = new Map(where(a).map(([i, x]) => [i, x / 2]));
      for (const [i, x] of where(b)) w.set(i, (w.get(i) || 0) + x / 2);
      more.push([...w]);
      {
        const e = pt(m);
        mark.push((mark[a] && mark[b]) || near(e[0], e[1], e[2], V[1][(m - n) * 3 + 2]));
      }
    }
    E.set(k, m);
    return m;
  };
  for (let r = 0; r < 4; r++) {
    const E = new Map(),
      J = [];
    let any = false;
    for (let t = 0; t < I.length; t += 3) {
      if (!(t & 511) && (p = rest())) await p;
      let [a, b, c] = [I[t], I[t + 1], I[t + 2]],
        x = cut(a, b, E),
        y = cut(b, c, E),
        z = cut(c, a, E);
      const k = (x >= 0) + (y >= 0) + (z >= 0);
      if (!k) {
        J.push(a, b, c);
        continue;
      }
      any = true;
      if (k === 3) {
        J.push(a, x, z, x, b, y, z, y, c, x, y, z);
        continue;
      }
      while (!(x >= 0 && (k === 1 || y >= 0))) [a, b, c, x, y, z] = [b, c, a, y, z, x];
      if (k === 1) J.push(a, x, c, x, b, c);
      else J.push(x, b, y, a, x, y, a, y, c);
    }
    I = J;
    if (!any) break;
  }
  const g = new THREE.BufferGeometry(),
    m = n + more.length,
    T = new Float32Array(m * 3),
    B = new Float32Array(m * 2);
  names.forEach((k, j) =>
    g.setAttribute(
      k,
      new THREE.BufferAttribute(
        (() => {
          const o = new Float32Array(m * size[j]);
          o.set(old[j]);
          o.set(V[j], n * size[j]);
          return o;
        })(),
        size[j],
      ),
    ),
  );
  for (let i = 0; i < m; i++) {
    if (!(i & 1023) && (p = rest())) await p;
    const w = where(i);
    for (let q = 0; q < 3; q++) {
      T[i * 3 + q] = (w[q] || w[0])[0];
      if (q) B[i * 2 + q - 1] = w[q]?.[1] || 0;
    }
  }
  g.setAttribute('aTri', new THREE.BufferAttribute(T, 3));
  g.setAttribute('aBar', new THREE.BufferAttribute(B, 2));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(far.concat(I)), 1));
  return g;
}
