// A paper sweep: floor and wall are one surface under the same light. It turns with the camera, so
// there is never an edge.
import * as THREE from 'three';
import { NOISE, SHADOW, TONE } from './shaders/common.js';
import { LAMP } from './shaders/lamp.js';
import { SCENERY } from './shaders/glass.js';
import { FLOOR, HIGH } from './shaders/depth.js';

const vert = /* glsl */ `
  uniform mat4 uInv;
  out vec3 vD;
  out vec2 vAt;
  void main() {
    vec4 a = uInv*vec4(position.xy, 1., 1.);
    vD = a.xyz/a.w;
    vAt = position.xy*.5+.5;
    gl_Position = vec4(position.xy, 1., 1.);
  }
`;
const frag = /* glsl */ `
  precision highp float;
  in vec3 vD;
  in vec2 vAt;
  out vec4 o;
  uniform vec3 uBg, uCam, uC, uKeyCol, uFillCol, uSky;
  uniform sampler2D uFloor, uBelow;
  uniform float uYaw, uWash, uCut;
  uniform vec2 uPart;
  ${LAMP}
  ${NOISE}
  ${TONE}
  ${SCENERY}
  ${SHADOW}
  // what stands on the table, seen from the spot itself: the thin dark line where they touch
  float touching(vec2 p, float turn) {
    float s = 0., h0 = texture(uBelow, p/${FLOOR}*.5+.5).r*${HIGH};
    for (int k = 0; k < 3; k++) {
      float d = .0034*pow(2.05, float(k));
      for (int j = 0; j < 10; j++) {
        float a = turn*.1+(float(j)+.5*float(k&1))*.62832;
        float h = texture(uBelow, (p+d*vec2(cos(a), sin(a)))/${FLOOR}*.5+.5).r*${HIGH};
        if (h > .3) continue;
        h = max(h, .35*d);
        float g = h*h+d*d;
        s += h*h/(3.1416*g*g)*.48*d*d;
      }
    }
    return s+.55*smoothstep(.016, .002, h0);
  }
  void main() {
    vec3 d = normalize(vD-uCam);
    float cs = cos(uYaw), sn = sin(uYaw);
    vec3 back = vec3(-sn, 0., -cs);
    float far = dot(d, back), tw = (4.6-dot(uCam, back))/max(far, 1e-3), tf = d.y < 0.
        ? -uCam.y/d.y : 1e4, t = min(tf, tw);
    vec3 p = uCam+d*t;
    float depth = dot(p, back), b = smoothstep(1.6, 4.6, depth)*.5+.5*
        smoothstep(.0, 1.4, p.y);
    vec3 n = normalize(mix(vec3(0, 1, 0), -back, clamp(b, 0., 1.))), l =
        vec3(-2.1, 3.3, 2.3)-p;
    float r2 = dot(l, l), E = 16.9/r2*max(dot(n, l), 0.)/sqrt(r2)*1.9*
        clamp(l.y/sqrt(r2)*1.25, 0., 1.);
    // covered from above, shadow of the key light, shadow of the lamp
    vec3 a = vec3(0., 1., 1.);
    vec2 q = p.xz/${FLOOR};
    if (tf < tw && max(abs(q.x), abs(q.y)) < 1.) a = texture(uFloor, q*.5+.5).xyz;
    if (a.x > .012) {
      float g = grain(gl_FragCoord.xy), w = smoothstep(.02, .12, a.x);
      a.x = min(1., a.x+touching(p.xz, g));
      if (a.y < .998) a.y = mix(a.y, softShadow(p+vec3(0., .001, 0.), .0012, g, 14, 26), w);
    }
    vec3 paint = scenery(uBg, uCam, d, uYaw), pool = vec3(0.), wash = vec3(0.);
    // the lamp: its pool on the table, and what it throws on a wall that stands behind it
    if (uLampOn > .5) {
      float I;
      vec3 L = lampDir(p, I);
      vec3 w = uCam+d*((2.1-dot(uCam, back))/max(far, 1e-3))-uLampP;
      float r1 = dot(w, w), b1 = smoothstep(.5, 2.6, depth);
      pool = uBg*uLampC*I*max(dot(n, L), 0.)*(1.-b1);
      wash = uBg*uLampC*uWash*b1*(.42*exp(-r1*.75)+.10/(r1+.6));
    }
    #define SURFACE(A) paint*(uKeyCol*E*shade(A.y)*.62+uFillCol*.5+ \\
        uSky*(1.-A.x*.94*(1.-.45*uSet))*mix(1., 1.12, b))+ \\
        uBg*uC*.42*A.x*(.35+.65*A.y)*uRoom+ \\
        pool*A.z*mix(.55, 1., 1.-A.x*.94*(1.-.45*uSet))+wash
    // the last but one: colour bounces off the plush
    vec3 c = tone(SURFACE(a));
    if (uCut < 0.) {
      o = vec4(c+(h12(gl_FragCoord.xy)-.5)/220., 1.);
      return;
    }
    // cut out: only what darkens the sweep stays, as a colour with an opacity, on black or on white
    vec3 bare = tone(SURFACE(vec3(0., 1., 1.))), k = c/max(bare, 1e-3);
    float solid = clamp(1.-min(k.r, min(k.g, k.b)), 0., 1.);
    // the lamp is not in the picture, so its shadow is plain grey, without the colour of its light
    if (uLampOn > .5) solid = clamp(1.-dot(k, vec3(.3, .59, .11)), 0., 1.);
    // a long shadow fades before the edge of the picture
    vec2 at = (uPart+vAt)*.5, edge = smoothstep(0., .08, at)*smoothstep(0., .08, 1.-at);
    solid *= smoothstep(.004, .012, solid)*edge.x*edge.y;
    vec3 ink = uLampOn > .5 ? vec3(0.) : clamp(c-bare*(1.-solid), 0., solid);
    o = vec4(ink+uCut*(1.-solid), 1.);
  }
`;

export function makePaper(shared, camera, color) {
  const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        depthTest: false,
        depthWrite: false,
        uniforms: {
          ...shared,
          uBg: { value: color },
          uInv: { value: new THREE.Matrix4() },
          uCam: { value: camera.position },
          uYaw: { value: 0 },
          uCut: { value: -1 }, // -1 the whole sweep · 0 only shadows on black · 1 on white
          uPart: { value: new THREE.Vector2() }, // the quarter of the picture that is drawn
        },
        vertexShader: vert,
        fragmentShader: frag,
      }),
    ),
    u = mesh.material.uniforms;
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return {
    mesh,
    cut: (v) => (u.uCut.value = v),
    part: (x, y) => u.uPart.value.set(x, 1 - y),
    // the camera has moved; yaw: its turn round the creature
    follow(yaw) {
      camera.updateMatrixWorld();
      u.uInv.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
      u.uYaw.value = yaw;
    },
  };
}
