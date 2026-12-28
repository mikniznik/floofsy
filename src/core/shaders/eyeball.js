import { SHADOW, STUDIO, TONE, NOISE, coat } from './common.js';
import { EYES } from './eyes.js';

// A room that only eyes see. Dark, with few things in it: contrast makes a black bead bright, not
// light. It stands still in the world, so its lights glide over an eye that turns. Computed, and
// already blurred for the roughness asked for
export const EYE_ROOM = /* glsl */ `
  float pane(vec2 q, vec2 h, float r, float s) {
    vec2 d = abs(q)-h+r;
    return smoothstep(s, -s, length(max(d, 0.))+min(max(d.x, d.y), 0.)-r);
  }
  vec3 eyeRoom(vec3 R, float rough, vec3 W, float big, float fw) {
    float s = .018+rough*.95+fw;
    vec3 fur = uC*(uKeyCol*.45+uSky*.5);
    vec3 c = mix(vec3(.010, .011, .014), vec3(.050, .053, .060)*2.40,
        smoothstep(-.15, 1., R.y)*smoothstep(-.15, 1., R.y));
    // the pale table and the creature's own colour on it
    c += mix(vec3(.40, .38, .36), fur, .55)*.17*smoothstep(-.02, -.52, R.y)*
        smoothstep(-1.05, -.60, R.y);
    vec3 X = normalize(cross(vec3(0, 1, 0), W)), Y = cross(W, X);
    float z = clamp(dot(R, W), -1., 1.), a = acos(z);
    vec2 q = vec2(dot(R, X), dot(R, Y));
    q *= a/max(length(q), 1e-4);
    vec2 h = vec2(.27, .345)*big;
    float b = s*.75;
    float bar = 1.-.34*smoothstep(.030+s, .006, abs(q.x+.015))*smoothstep(.09, .02, s);
    // the window
    c += vec3(1., .985, .95)*9.*pane(q, h, .075, s)*bar*h.x*h.y/((h.x+b)*(h.y+b));
    X = normalize(cross(vec3(0, 1, 0), uFillDir));
    Y = cross(uFillDir, X);
    a = acos(clamp(dot(R, uFillDir), -1., 1.));
    q = vec2(dot(R, X), dot(R, Y));
    q *= a/max(length(q), 1e-4);
    // a tall soft light on the other side
    c += vec3(.86, .93, 1.)*.90*pane(q, vec2(.085, .50), .08, s+.05);
    // in the dusk the window dims with the room
    return c*mix(uRoom, 1., .45);
  }
`;

// One solid for all eyes: a ball pressed into an ellipse, a capsule, an arc or a coin.
// uS: half width, half height, depth, flatness · uQ: pill, bend · uLid: upper and lower edge
export const eyeballVert = (tail) => /* glsl */ `
  uniform vec4 uS;
  uniform vec2 uQ, uLid;
  uniform vec3 uKeyDir;
  out vec3 vP, vN, vL, vQ;
  flat out vec3 vW;
  vec3 form(vec3 s) {
    vec3 r = uS.xyz;
    float R = min(r.x, r.y), rho = min(1., length(s.xy));
    vec2 p = mix(s.xy*r.xy, s.xy*R+(r.xy-R)*clamp(s.xy*3.2, -1., 1.), uQ.x);
    float u = p.x/r.x;
    p.y += uQ.y*(.45-.95*u*u);
    return vec3(p, sign(s.z)*r.z*(s.z < 0. ? .62 : 1.)*
        pow(max(0., 1.-pow(rho, uS.w)), 1./uS.w));
  }
  uniform vec4 uPup;
  uniform vec3 uShow;
  // where the window that this eye mirrors stands: by the key light. A lid that would hide its
  // reflection pushes it down in front of itself
  vec3 window() {
    mat3 M = mat3(modelMatrix);
    vec3 v = normalize(cameraPosition-modelMatrix[3].xyz)*M, h = normalize(uKeyDir*M+v), s =
        normalize(h*uS.xyz);
  #ifdef PUPIL
    // it leans towards the pupil: an eye that looks has its light there
    {
      vec2 p = (uPup.xy+vec2(-.36, .40)*uPup.z*LOOK_R)/uS.xy;
      s = normalize(mix(s, vec3(p, sqrt(max(.05, 1.-dot(p, p)))), LOOK_K));
      h = normalize(s/uS.xyz);
    }
  #endif
    float e = atan(s.y, s.z), to = clamp(e, min(uLid.y+.26, uLid.x-.36), uLid.x-.36);
    if (uLid.x > 3.) {
  #ifdef PUPIL
      return normalize(M*reflect(-v, h));
  #endif
      // where hair falls over the edge, it keeps to the open part
      if (uShow.z > 0.) {
        float l = length(s.xy), m = uShow.z*.6;
        if (l > m) {
          l = (m+(uShow.z-m)*(1.-exp((m-l)/(uShow.z-m))))/l;
          s = vec3(s.xy*l, sqrt(1.-dot(s.xy, s.xy)*l*l));
          return normalize(M*reflect(-v, normalize(s/uS.xyz)));
        }
      }
      return uKeyDir;
    }
    to = max(to, e-.75);
    float c = length(s.yz);
    h = normalize(vec3(s.x, c*sin(to), c*cos(to))/uS.xyz);
    return normalize(M*reflect(-v, h));
  }
  void main() {
    vec3 s = normalize(position), a =
        normalize(cross(s, abs(s.z) < .8 ? vec3(0, 0, 1) : vec3(1, 0, 0))), b = cross(s, a);
    vL = s;
    vQ = form(s);
    vec3 n = cross(form(normalize(s+a*.02))-form(normalize(s-a*.02)),
        form(normalize(s+b*.02))-form(normalize(s-b*.02)));
    n = normalize(n+s*1e-9);
    if (dot(n, s) < 0.) n = -n;
    vW = window();
    vP = (modelMatrix*vec4(vQ, 1.)).xyz;
    vN = mat3(modelMatrix)*n;
    ${tail}
  }
`;
// uPup: pupil x, y, radius · uWet, uShow: see FINISH in eyes.js · uC: colour of the coat round it
export const eyeballFrag = /* glsl */ `
  precision highp float;
  #ifdef BUTTON
  #define GLOW (uInk*1.5+.012)
  #else
  #define GLOW uThread
  #endif
  in vec3 vP, vN, vL, vQ;
  flat in vec3 vW;
  out vec4 o;
  uniform vec4 uS, uPup, uWet;
  uniform vec3 uInk, uMetal, uThread, uC, uShow;
  uniform vec2 uLid;
  uniform float uSpin;
  uniform int uSlot;
  uniform mat4 uInv;
  ${coat('vP')}
  ${SHADOW}
  ${STUDIO}
  ${NOISE}
  ${TONE}
  ${EYES}
  ${EYE_ROOM}
  // how far in from the edge of the socket, in U; the skin there takes away light and gives its
  // colour back
  float inside() {
    vec2 g;
    return -eyeSd((uInv*vec4(vP, 1.)).xy, uSlot, g)/uEyeK.x;
  }
  void main() {
    vec3 N = normalize(vN), V = normalize(cameraPosition-vP);
    mat3 E = mat3(uInv);
    float fw = min(.25, length(fwidth(N))), in_ = inside(), sm = smoothstep(-.25, 1.9, in_),
        sh = softShadow(vP+N*.004, .007, 0., 10, 22), glz = 1., bite = 1.;
    vec2 q = vQ.xy;
    vec3 alb = uInk, f0 = mix(vec3(.04), uMetal, uWet.y), glow = vec3(0.), Nc = N, K =
        normalize(E*uKeyDir);
    float e = atan(vL.y, vL.z), rb = uWet.x, rc = uWet.w, big = uShow.y;
  #ifdef BUTTON
    {
      float R0 = uS.x, c = cos(uSpin), s = sin(uSpin);
      vec2 p = vec2(c*q.x+s*q.y*uS.x/uS.y, -s*q.x+c*q.y*uS.x/uS.y)/R0;
      float r = length(p), face = step(0., vL.z), w = fwidth(r)*1.2;
      float ring = smoothstep(.66, .72, r)*smoothstep(.98, .86, r);
      vec2 h = abs(p)-.205;
      float hd = length(h), hole = 1.-smoothstep(.085-w, .115+w, hd);
      // a shallow bowl, a rim, holes with rounded edges
      vec2 g = (p/max(r, .01))*(smoothstep(.56, .67, r)-smoothstep(.69, .80, r))*-.62;
      g += p*.16*(1.-smoothstep(.5, .62, r));
      g += normalize(h*sign(p)+1e-4)*(smoothstep(.10, .13, hd)-smoothstep(.15, .20, hd))*.45;
      vec2 d1 = vec2(p.x-p.y, p.x+p.y)*.7071;
      float ln = .335, a1 = abs(d1.y)/.062, a2 = abs(d1.x)/.062, on1 = step(abs(d1.x), ln)*
          step(a1, 1.), on2 = step(abs(d1.y), ln)*step(a2, 1.);
      float th = max(on1, on2)*face, u1 = on1 > .5 ? d1.x : d1.y, v1 = on1 > .5 ? d1.y : d1.x;
      vec2 dir = on1 > .5 ? vec2(-.7071, .7071) : vec2(.7071, .7071);
      float near = face*(1.-th)*(1.-smoothstep(.062, .15,
          min(abs(d1.x) < ln ? abs(d1.y) : 9., abs(d1.y) < ln ? abs(d1.x) : 9.)));
      vec2 gw = vec2(c*g.x-s*g.y, s*g.x+c*g.y);
      N = normalize(N-transpose(E)*vec3(gw, 0.)*face*(1.-th));
      Nc = N;
      if (th > .5) {
        vec2 dw = vec2(c*dir.x-s*dir.y, s*dir.x+c*dir.y);
        N = normalize(N+transpose(E)*vec3(dw*v1/.062*.9, 0.));
        alb = uThread*(.72+.28*sin((u1*1.+v1*.55)*95.));
        glz = 0.;
        bite = mix(1., .45, smoothstep(.24, .335, abs(u1)));
      } else {
        // horn: faint streaks under the polish
        float grain = n3(vec3(p*vec2(5., 17.)+float(uSlot)*9., 2.));
        alb *= mix(1., .10, hole*face)*(.82+.36*grain)*(1.+.10*ring);
        bite = 1.-.45*near;
        glz = 1.-hole;
      }
    }
  #endif
  #ifdef PUPIL
    // the picture lies behind a clear dome: the ray bends at the surface and meets the iris
    // deeper down
    {
      vec3 p0 = vec3(uPup.xy, 0.);
      p0.z = uS.z*sqrt(max(.02, 1.-dot(p0.xy/uS.xy, p0.xy/uS.xy)));
      vec3 n0 = normalize(p0/(uS.xyz*uS.xyz)), ex = normalize(vec3(1., 0., 0.)-n0*n0.x), ey =
          cross(n0, ex), d = vQ-p0, n = normalize(E*N), r =
          refract(-normalize(E*V), n, 1./1.34);
      vec2 us = vec2(dot(d, ex), dot(d, ey));
      float rs = length(us);
      alb = vec3(.83, .785, .715);
      f0 = vec3(.04);
  #ifdef IRIS
      float ri = uPup.z*1.85, dep = .20*ri+(vQ.z < 0. ? 0. : .5*ri*ri/uS.x), tt =
          (dot(n0, -d)-dep)/min(dot(n0, r), -.2);
      vec2 u = us+tt*vec2(dot(r, ex), dot(r, ey));
      float w = fwidth(rs/ri)*1.1, k = rs/ri, on = 1.-smoothstep(1.-w, 1.+w, k), ro =
          length(u)/ri;
      vec2 u2 = u+.06*ri*vec2(dot(r, ex), dot(r, ey))/max(-dot(n0, r), .3);
      float rp = length(u2);
      vec2 an = u/max(length(u), 1e-5);
      float f1 = n3(vec3(an*9.5, ro*3.)), f2 = n3(vec3(an*24., ro*7.+4.)), fib = .55+.75*
          mix(f1, f2, .55)+.22*smoothstep(.10, .0, abs(ro-.66-.05*f1));
      vec3 ir = uInk*mix(.62, 1.22, smoothstep(.5, .95, ro))*fib;
      float opp = dot(an, -normalize(K.xy+1e-4));
      // lit from the far side, as in a glass eye
      ir *= mix(.70, 1., smoothstep(-1., .1, opp))*
          (1.+1.15*smoothstep(-.1, 1., opp)*smoothstep(.45, .80, ro));
      ir *= mix(1., .20, smoothstep(.84, 1.02, max(ro, k*.985)));
      f0 = mix(f0, uInk*fib*.55, uWet.y*2.*on*step(uPup.z, rp));
      rb = mix(.30, .34, on);
      float pw = fwidth(rp);
      ir = mix(vec3(.004, .004, .006), ir, smoothstep(uPup.z-pw, uPup.z+pw*1.5, rp));
      f0 = mix(vec3(.02), f0, mix(1., smoothstep(uPup.z-pw, uPup.z+pw, rp), on));
      alb = mix(alb*mix(1., .62, exp(-max(k-1., 0.)/.035)), ir, on);
      // the dome stands a little proud
      Nc = normalize(N+transpose(E)*(ex*us.x+ey*us.y)/ri*.34*(1.-smoothstep(.80, 1.14, k)));
  #else
      float ri = uPup.z, w = fwidth(rs/ri)*1.1, k = rs/ri, on = 1.-smoothstep(1.-w, 1.+w, k);
      alb = mix(alb*mix(1., .74, exp(-max(k-1., 0.)/.05)), uInk, on);
      f0 = mix(f0, uMetal*.75, on);
      rb = mix(.30, .10, on);
      vec2 an = us/max(rs, 1e-5);
      glow = on*uThread*pow(max(0., dot(an, -normalize(K.xy))), 2.)*smoothstep(.25, .85, k)*
          smoothstep(1.02, .90, k);
      Nc = normalize(N+transpose(E)*(ex*us.x+ey*us.y)/ri*.16*on*smoothstep(1.1, .7, k));
      N = Nc;
  #endif
    }
  #else
    {
      vec3 n = normalize(E*N);
      float nz = clamp(n.z, 0., 1.);
      glow = GLOW*pow(clamp(dot(n.xy, -normalize(K.xy)), 0., 1.), 2.)*smoothstep(.0, .35, nz);
    }
  #endif
    // a lid throws its shade on the ball under it
    float lidded = mix(.34, 1., smoothstep(.0, .26, uLid.x-e))*
        mix(.55, 1., smoothstep(.0, .18, e-uLid.y));
    float nv = clamp(dot(N, V), 0., 1.), nc = clamp(dot(Nc, V), 0., 1.), wrap =
        clamp((dot(N, uKeyDir)+.18)/1.18, 0., 1.);
    vec3 lit = uKeyCol*wrap*mix(.35, 1., sh)+uFillCol*clamp(dot(N, uFillDir), 0., 1.)+
        ambient(N)*.62+lampAt(vP, N, .1)*.35, fur = uC*(uKeyCol*.45+uSky*.5),
        l = E*reflect(-V, Nc);
    // what stands behind the edge: the creature's own coat
    float around = smoothstep(.10, -.55, l.z);
    vec3 Fb = f0+(max(vec3(1.-rb), f0)-f0)*pow(1.-nv, 5.), Rb = reflect(-V, N), Rc =
        reflect(-V, Nc);
    float Fc = uWet.z*(.045+.80*pow(1.-nc, 5.));
    vec3 base = mix(eyeRoom(Rb, rb, vW, big, fw), fur*.16, around), top =
        mix(eyeRoom(Rc, rc, vW, big, fw), fur*.55, around);
  #ifdef PUPIL
    vec3 warm = mix(vec3(1.), mix(vec3(1.), uC/max(max(uC.r, uC.g), uC.b), .35)*.86,
        1.-smoothstep(-.3, 1.7, in_));
    float dim = mix(.34, 1., smoothstep(-.35, 1.1, in_));
    // smooth at the edge, warm from the coat, never grey
    vec3 c = alb*lit*.98*warm*dim*lidded;
  #else
    float dim = mix(.30, 1., sm);
    vec3 c = alb*lit*dim*bite*lidded;
  #endif
    c += glow*mix(.4, 1., sh)*lidded*sm;
    float occ = mix(.40, 1., sm)*mix(.6, 1., lidded)*mix(.72, 1., sh);
    c += glz*uShow.x*(Fb*base*(1.-Fc)*occ+Fc*top*mix(.75, 1., occ));
    // the desk lamp throws a second glint
    c += glz*occ*(Fc*lampGlint(vP, Rc, rc)+Fb*.35*lampGlint(vP, Rb, rb));
    o = vec4(tone(c), 1.);
  }
`;
