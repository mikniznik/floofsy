// The desk lamp as every material sees it: a warm ball inside a shade, close by, with a shadow map
// of its own. STUDIO (common.js) carries LAMP, so whoever knows the room's lights knows this one.
export const LAMP_FAR = 4;
export const LAMP = /* glsl */ `
  uniform vec3 uLampP, uLampD, uLampC, uPool;
  uniform vec2 uLampCone;
  uniform float uLampOn, uRoom;
  vec3 lampDir(vec3 p, out float I) {
    vec3 d = uLampP-p;
    float r2 = dot(d, d);
    d *= inversesqrt(r2);
    I = smoothstep(uLampCone.x, uLampCone.y, dot(-d, uLampD))/(r2+.22);
    return d;
  }
  // what falls on a matt surface
  vec3 lampAt(vec3 p, vec3 N, float wrap) {
    if (uLampOn < .5) return vec3(0.);
    float I;
    vec3 L = lampDir(p, I);
    return uLampC*I*clamp((dot(N, L)+wrap)/(1.+wrap), 0., 1.);
  }
  // light from behind that catches loose fibres and thin edges
  vec3 lampEdge(vec3 p, vec3 N, vec3 V, float k) {
    if (uLampOn < .5) return vec3(0.);
    float I;
    vec3 L = lampDir(p, I);
    return uLampC*I*pow(1.-min(1., abs(dot(N, V))), k)*
        (.35+.65*smoothstep(-.4, .9, -dot(V, L)))*clamp((dot(N, L)+.45)/1.45, 0., 1.);
  }
  // the coat's colour as light has it after passing through; a dark coat shows more of the lamp's
  // own
  vec3 lampSheen(vec3 a) {
    return mix(pow(a, vec3(.66)), vec3(.5),
        mix(.55, .05, smoothstep(.03, .20, dot(a, vec3(.21, .72, .07)))));
  }
  // a thin sheet with the lamp behind it (display units: added after tone)
  vec3 lampThru(vec3 p, vec3 V) {
    if (uLampOn < .5) return vec3(0.);
    float I;
    vec3 L = lampDir(p, I);
    return uLampC*I*.05*smoothstep(-.3, .9, -dot(V, L));
  }
  // the globe and the bright inside of the shade, mirrored
  vec3 lampGlint(vec3 p, vec3 R, float rough) {
    if (uLampOn < .5) return vec3(0.);
    float I;
    vec3 L = lampDir(p, I);
    float a = acos(clamp(dot(R, L), -1., 1.)), r = .16/length(uLampP-p), s = .02+rough*.8;
    return uLampC*min(I, 1.6)*4.5/(1.+rough*rough*30.)*smoothstep(r+s, r-s*.6, a);
  }
  // the pool of light on the table, mirrored or thrown back
  vec3 lampPool(vec3 p, vec3 d) {
    if (uLampOn < .5) return vec3(0.);
    float t = p.y/max(-d.y, .02);
    vec3 q = p+d*min(t, 4.);
    q.y = 0.;
    float I;
    vec3 L = lampDir(q, I);
    return uPool*I*max(L.y, 0.)*smoothstep(.0, -.12, d.y);
  }
`;
export const LAMP_SHADOW = /* glsl */ `
  uniform sampler2D uLampMap;
  uniform mat4 uLampM;
  float lampShadow(vec3 p, float bias, float rot, int NB, int NF) {
    if (uLampOn < .5) return 1.;
    vec4 h = uLampM*vec4(p, 1.);
    if (h.w < .05) return 1.;
    vec2 q = h.xy/h.w*.5+.5;
    if (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1.) return 1.;
    float zr = h.w-bias, z = 0., n = 0.;
    for (int i = 0; i < NB; i++) {
      float r = sqrt((float(i)+.5)/float(NB))*.030, a = float(i)*2.39996+rot, d =
          texture(uLampMap, q+r*vec2(cos(a), sin(a))).r*${LAMP_FAR}.;
      if (d < zr) {
        z += d;
        n += 1.;
      }
    }
    if (n < .5) return 1.;
    z /= n;
    float rad = clamp(.062*(h.w-z)/(z*h.w)*.20, .0016, .045), v = 0.;
    for (int i = 0; i < NF; i++) {
      float r = sqrt((float(i)+.5)/float(NF))*rad, a = float(i)*2.39996+rot;
      v += smoothstep(-.012, .012, texture(uLampMap, q+r*vec2(cos(a), sin(a))).r*
          ${LAMP_FAR}.-zr);
    }
    return v/float(NF);
  }
`;
