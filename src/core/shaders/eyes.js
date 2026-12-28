// What every material asks the eyes: how far am I from an eye, which way is out, how dark is it.
// All of it happens in the eye's own frame (x right, y up, z out of the face), so it holds on any
// body and in any pose.
export const SLOTS = 4; // left, right, middle, nose
export const EYES = /* glsl */ `
  uniform mat4 uEyeI[${SLOTS}]; // space -> eye, rigid
  uniform vec4 uEyeA[${SLOTS}]; // half width, half height, 0 ellipse .. 1 pill, bend
  // half depth, height of the seat over the cloth, free, on
  uniform vec4 uEyeB[${SLOTS}];
  // x: one hundredth of the head's width (U) · y: how the skin meets an eye: 0 leaves it to
  // thread and hair, 1 clay pushed up, 2 taut foil, 3 cloth pulled in · z: 1, a cord round it
  uniform vec4 uEyeK;
  float eyeSd(vec2 q, int i, out vec2 g) {
    vec4 a = uEyeA[i];
    float u = q.x/a.x;
    u *= u;
    if (u > 1.) u = 2.-1./u;
    q.y -= a.w*(.45-.95*u);
    float R = min(a.x, a.y);
    vec2 e = a.xy-R, d = q-clamp(q, -e, e);
    float l = length(d);
    vec2 gp = l > 1e-6 ? d/l : vec2(0., 1.);
    vec2 qa = q/a.xy;
    float k0 = length(qa), k1 = length(qa/a.xy);
    float se = k0 < 1e-3 ? -R : k0*(k0-1.)/k1;
    vec2 ge = k0 < 1e-3 ? vec2(0., 1.) : normalize(qa/a.xy);
    g = normalize(mix(ge, gp, a.z)+1e-6);
    return mix(se, l-R, a.z);
  }
  float eyeDome(float s, int i) {
    float R = min(uEyeA[i].x, uEyeA[i].y), r = clamp(1.+s/R, 0., 1.);
    return uEyeB[i].x*sqrt(1.-r*r);
  }
  // how much the cloth sinks under an eye, 0..1
  float eyeSocket(vec3 p, float len) {
    float k = 0.;
    vec2 g;
    for (int i = 0; i < ${SLOTS}; i++) if (uEyeB[i].w > .5) {
      vec3 q = (uEyeI[i]*vec4(p, 1.)).xyz;
      if (abs(q.z) < .16) k = max(k, 1.-smoothstep(-.004, .45*len, eyeSd(q.xy, i, g)));
    }
    return k;
  }
  // where round the eye: seen from the middle of its own body, so that a bent one has no knot
  // under its arch
  float eyeTurn(vec3 q, int i) {
    return atan(q.y-.45*uEyeA[i].w, q.x);
  }
  // the relief of the skin round an eye. s: distance from its edge, a: where round it, both in
  // the eye's frame. Vertices move by it, pixels take their light from its slope
  float eyeRelief(float s, float a, int i) {
    float U = uEyeK.x, f = float(i)*2.7, R = min(uEyeA[i].x, uEyeA[i].y)/U, h = 0.;
    s /= U;
    if (s > 11. || uEyeK.y < .5) return 0.;
    // clay: pushed up by the eye, pressed flat here and there by a finger, one nick of a tool
    if (uEyeK.y < 1.5) {
      float w = 1.22*(1.+.18*sin(2.*a+1.+f)+.10*sin(5.*a+f*3.)), d = s-.80*w;
      h = 1.05*(.92-.22*sin(a)+.10*sin(3.*a+f));
      h *= 1.-.26*smoothstep(-.2, 1., sin(5.*a+f+.6*sin(a)));
      // lower on the side of the nose: seen from the side it must not cover the far eye
      if (i < 2) h *= 1.-.42*smoothstep(.1, .9, cos(a)*(i == 0 ? 1. : -1.));
      float n = a-(i == 1 ? .32 : 2.72);
      n = abs(n)*R;
      h -= .42*exp(-n*n/.30)*smoothstep(3.4, 1.6, s);
      h *= exp(-d*d/(w*w*(d < 0. ? .60 : 1.25)));
      h -= 3.*smoothstep(.2, -2.4, s);
    }
    // foil: a smooth trough, a tight rim, a few small pleats that run out of it
    else if (uEyeK.y < 2.5) {
      float d = s-4.2, p = .5+.5*sin(5.*a+1.3*sin(2.*a+f)+f);
      p *= p;
      p *= p;
      h = -2.0*(1.-smoothstep(-1., 4., s))+.12*exp(-d*d/3.2);
      d = s-2.0;
      h -= .07*p*exp(-d*d/2.6);
    } else h = -1.5*(1.-smoothstep(-.8, 3.6, s));
    // the nose gets a low rim only
    return h*U*(i == 3 ? .30 : 1.)*smoothstep(.7, 2.6, R)*smoothstep(11., 7.5, s);
  }
  bool eyeHere(vec3 p, vec3 n, int i, out vec3 q) {
    if (uEyeB[i].w < .5) return false;
    q = (uEyeI[i]*vec4(p, 1.)).xyz;
    return abs(q.z) < .16 && dot(transpose(mat3(uEyeI[i]))[2], n) > -.2;
  }
  float eyeGap(vec3 q, int i) {
    vec2 g;
    return eyeSd(q.xy, i, g);
  }
  vec3 eyeSkin(vec3 p, vec3 n) {
    if (uEyeK.y < .5) return p;
    vec3 q, o = p;
    vec2 g;
    for (int i = 0; i < ${SLOTS}; i++) if (eyeHere(p, n, i, q)) {
      float s = eyeGap(q, i);
      if (s > .09) continue;
      // the ribs of cloth bend towards the eye and dive under it
      if (uEyeK.y > 2.5) {
        eyeSd(q.xy, i, g);
        vec3 v = transpose(mat3(uEyeI[i]))*vec3(g, 0.);
        o -= (v-n*dot(v, n))*uEyeK.x*2.2*exp(-max(s, 0.)/(uEyeK.x*3.6));
      }
      o += n*eyeRelief(s, eyeTurn(q, i), i);
    }
    return o;
  }
`;
// Next to an eye, for every skin that is lit per pixel: its slope, one narrow dark line in the
// seam, one soft shadow away from the light. Needs uKeyDir
export const BY_EYE = /* glsl */ `
  vec2 outward(vec2 q) {
    return q/max(length(q), 1e-5);
  }
  float byEye(vec3 p, inout vec3 N, float tilt) {
    float k = 1., U = uEyeK.x;
    vec3 q;
    vec2 g;
    for (int i = 0; i < ${SLOTS}; i++) if (eyeHere(p, N, i, q)) {
      vec4 B = uEyeB[i];
      mat3 E = mat3(uEyeI[i]);
      float s = eyeGap(q, i);
      if (s > .11) continue;
      vec3 K = E*uKeyDir;
      if (uEyeK.y > .5 && s > -3.*U) {
        float e = .16*U, a = eyeTurn(q, i), h = eyeRelief(s, a, i);
        vec3 x = q+vec3(e, 0., 0.), y = q+vec3(0., e, 0.);
        vec2 d = vec2(eyeRelief(eyeGap(x, i), eyeTurn(x, i), i),
            eyeRelief(eyeGap(y, i), eyeTurn(y, i), i))-h;
        d /= e;
        // clay: its lip has a foot, a side towards the lamp, and on one side the print of the
        // thumb that pressed it
        if (uEyeK.y < 1.5) {
          float foot = smoothstep(1.2*U, 3.*U, s)*smoothstep(8.*U, 4.*U, s), w =
              abs(sin((a-(i == 1 ? -.9 : 3.9))*.5)), r =
              length(q.xy+vec2(i == 1 ? -1.6 : 1.6, -1.)*U*3.)/U;
          d += outward(q.xy)*sin(r*11.+sin(a*9.)*.6)*.16*smoothstep(.34, .12, w)*
              smoothstep(.2*U, 1.*U, s)*smoothstep(3.4*U, 2.2*U, s)*
              smoothstep(.9, .3, fwidth(r)*11./3.14);
          k *= (1.-.12*exp(-h*h/(.20*U*U))*foot)*(1.-.12*smoothstep(0., -.5*U, h)*foot)*
              clamp(1.-.42*dot(d, normalize(K.xy)), .62, 1.30);
        }
        N = normalize(N-transpose(E)*vec3(d, 0.)*(uEyeK.y < 1.5 ? 1.45 : .9));
      }
      float t = eyeSd(q.xy+K.xy/max(K.z, .35)*B.x*.42, i, g);
      k *= (1.-.62*exp(-max(s, 0.)/(.32*U)))*
          (1.-.30*(1.-smoothstep(-2.4*U, 2.8*U, t))*smoothstep(-.2*U, 1.2*U, s));
    }
    return k;
  }
`;

// Hair only. Needs uLen, uKeyDir and: nrm, lean, lk, tf, L, root. eyeRoot runs once a hair,
// eyePoint once a point of it.
export const EYE_HAIR = /* glsl */ `
  bool eyeNear = false;
  float eyeTrim = 1., eyeCross[${SLOTS}];
  // short beside the eye, lying away from it; false: this hair would grow under it
  bool eyeRoot(vec4 rnd) {
    vec2 g;
    for (int i = 0; i < ${SLOTS}; i++) {
      eyeCross[i] = 0.;
      if (uEyeB[i].w < .5) continue;
      vec4 B = uEyeB[i];
      vec3 q = (uEyeI[i]*vec4(root, 1.)).xyz;
      float R = min(uEyeA[i].x, uEyeA[i].y), s;
      if (abs(q.z) > .16 || dot(transpose(mat3(uEyeI[i]))[2], nrm) < .0) continue;
      s = eyeSd(q.xy, i, g);
      if (uEyeK.z > .5 && s < 4.5*uEyeK.x) return false; // no fluff from under a cord
      if (s > uLen*3.2) continue;
      if (s < -min(.013, .5*R) || s < -.001 && -q.z < eyeDome(s, i)*.2+.001) return false;
      eyeNear = true;
      if (s > uLen*1.7) continue;
      float far = smoothstep(-.004, .62*uLen+.006, s), top = smoothstep(-.35, .9, g.y);
      float tr = mix(mix(.46, .34, smoothstep(.06, .128, uLen))*(.8+.5*rnd.z)*
          mix(1., 1.75, top), 1., far);
      eyeTrim = min(eyeTrim, tr);
      lk *= mix(.25, 1., far);
      tf *= mix(.1, 1., far);
      vec3 o = transpose(mat3(uEyeI[i]))*vec3(g, 0.);
      o -= nrm*dot(o, nrm);
      // most hairs stop at the edge, some cross it: more from the brow, few from below
      lean = mix(lean, lean*.35+o*mix(.34, -.22, top), 1.-smoothstep(.0, .55*uLen+.004, s));
      float c = rnd.x*rnd.x;
      eyeCross[i] = min(R*.42, .013+.10*R)*smoothstep(.006, .024, R)*(.14+.86*c*rnd.x)*
          mix(.6, 1., top);
      if (s < .001) eyeCross[i] = -.0025; // rooted under it: comes out beside it
    }
    L *= eyeTrim;
    // cut to length as with scissors: a hair that would reach right across ends at the edge
    for (int i = 0; i < ${SLOTS}; i++) if (eyeNear && uEyeB[i].w > .5) {
      vec2 q0 = (uEyeI[i]*vec4(root, 1.)).xy, q1 =
          (uEyeI[i]*vec4(root+L*normalize(nrm+lean), 1.)).xy, qm = (q0+q1)*.5;
      float s0 = max(eyeSd(q0, i, g), 0.), s1 = min(eyeSd(q1, i, g), eyeSd(qm, i, g)), c =
          max(eyeCross[i], .0015)*1.5;
      if (s1 < -c) L *= clamp((s0+c)/(s0-s1), .22, 1.);
    }
    return true;
  }
  vec3 eyePoint(vec3 p, float h, inout float shade) {
    if (!eyeNear) return p;
    vec2 g;
    for (int i = 0; i < ${SLOTS}; i++) {
      if (uEyeB[i].w < .5) continue;
      vec4 B = uEyeB[i];
      mat3 M = transpose(mat3(uEyeI[i]));
      vec3 q = (uEyeI[i]*vec4(p, 1.)).xyz;
      vec3 K = mat3(uEyeI[i])*uKeyDir;
      if (abs(q.z) > .2) continue;
      // the pile makes a shallow bowl: its height grows with the distance from the eye
      float s = eyeSd(q.xy, i, g), z0 = q.z;
      float cap = B.x*.30+.0045+max(s, 0.)*(.95+.5*min(1., eyeCross[i]/.0165));
      if (q.z > cap) q.z = cap+(q.z-cap)*.12*smoothstep(0., .05, s);
      // under the eye a hair is free, it comes out round the edge
      float dm = eyeDome(s, i)*.2, w = eyeCross[i] > 0. ? 1. : smoothstep(-dm-.012, -dm, q.z);
      float c = eyeCross[i], b = max(c*.8, .0004), e = (-c-s)/b;
      if (e > -4.) {
        float d = b*(e > 8. ? e : log(1.+exp(e)))*w;
        q.xy += g*d;
        s += d;
      }
      // a soft stop: the hair bends, it has no elbow
      if (s < .001 && eyeCross[i] > 0.) q.z = max(q.z, eyeDome(s-.004, i)+.0012);
      // and climbs over the rim, not through it
      else if (s < .014) q.z = max(q.z,
          mix(q.z, .0065, smoothstep(.016, .002, s)*smoothstep(.12, .45, h)));
      if (q.z != z0 || s <= 0.) p = M*(q-uEyeI[i][3].xyz);
      // contact: dark in the seam, and a soft shadow on the side away from the light
      float under = max(0., B.x*.8-q.z), t;
      vec2 gg;
      t = eyeSd(q.xy+K.xy/max(K.z, .35)*(under+.004)*.8, i, gg);
      float low = smoothstep(B.x*.55, -B.x*.9, q.z);
      shade *= 1.-.55*exp(-max(s, 0.)/.0065)*low-.30*(1.-smoothstep(-.010, .014, t))*
          smoothstep(-.001, .002, s)*(.35+.65*low);
    }
    return p;
  }
`;
