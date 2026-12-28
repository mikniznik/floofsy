// Loose fibres: hair-thin, bent, seen against the light at the outline and, on yarn, lying over the
// face. Never thinner than a pixel: they fade instead, so nothing flickers.
import * as THREE from 'three';
import { STUDIO, TONE, coat } from './shaders/common.js';
import { EYES, SLOTS } from './shaders/eyes.js';
import { OCT } from './shaders/hair.js';
import { FETCH } from './shaders/light.js';

export const fuzzMaterial = (uniforms, d) =>
  new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    side: THREE.DoubleSide,
    uniforms: { ...uniforms, uF: { value: new THREE.Vector4(d.len, d.wide, d.up, d.face) } },
    alphaToCoverage: true,
    vertexShader: /* glsl */ `
  precision highp sampler2D;
  in vec4 aRoot, aNor, aComb, aRnd, aSky;
  ${FETCH}
  uniform float uLen, uPuff, uPx, uThin;
  uniform vec4 uF;
  uniform vec3 uC;
  vec3 coatP = vec3(0.);
  ${coat('coatP', 'aRoot.xyz')}
  centroid out vec4 vC;
  centroid out float vX;
  ${OCT}
  ${STUDIO}
  ${TONE}
  ${EYES}
  vec3 vivid_(vec3 c) {
    vec3 t = tone(c);
    float g = dot(t, vec3(.3, .59, .11));
    return max(mix(vec3(g), t, 1.10), 0.);
  }
  void main() {
    gl_Position = vec4(2., 2., 2., 1.);
    vC = vec4(0.);
    vX = position.x;
    if (aNor.w < .1 || aRoot.y < .03 || aComb.w > .4) return; // none on the table
    int v = int(aRoot.w+.5);
    ivec2 id = ivec2(v%128, v/128);
    vec4 A = texelFetch(tA, id, 0);
    vec3 n = octD(texelFetch(tB, id, 0).xy), bend = texelFetch(tC, id, 0).xyz, groom =
        texelFetch(tD, id, 0).xyz, root = aRoot.xyz+A.xyz+n*(uPuff*min(1., aNor.w*2.3)+uF.z),
        V = normalize(cameraPosition-root);
    if (root.y < uF.x*2.) return;
    float nv = dot(n, V), out_ = smoothstep(.62, .22, abs(nv)), show =
        max(out_, uF.w*step(.55, aRnd.y)*step(0., nv));
    if (show < .03 || nv < -.35) return;
    vec2 g;
    for (int i = 0; i < ${SLOTS}; i++) if (uEyeB[i].w > .5) {
      vec3 q = (uEyeI[i]*vec4(root, 1.)).xyz;
      if (abs(q.z) < .16 && eyeSd(q.xy, i, g) < uF.x*.9+.004+uEyeK.z*uEyeK.x*
          2.) return;
    }
    float h = position.y, a = aRnd.w*6.283, L = uF.x*(.35+.95*aRnd.z*aRnd.z)*
        (aRnd.x > .96 ? 1.7 : 1.);
    vec3 t = normalize(cross(n, abs(n.y) < .9 ? vec3(0, 1, 0) : vec3(1, 0, 0))), b =
        cross(n, t), s = cos(a)*t+sin(a)*b, u = cross(n, s);
    vec3 lean = n*mix(1., .45, uF.w)+s*(.5+.9*aRnd.y)+bend*.3+groom*.4;
    float c = (aRnd.x-.5)*2.6;
  #define AT(h) (root+L*((h)*normalize(lean)+u*sin((h)*(2.+3.*aRnd.y))*.22*c+s*(h)*(h)*.45*c-n*(h)*(h)*uF.w*.55))
    vec3 p = AT(h), T = AT(h+.05)-AT(h-.05), X = cross(T, normalize(cameraPosition-p));
    float xl = length(X);
    if (xl < 1e-7) return;
    float px = uPx*length(cameraPosition-p), w = uF.y*uThin*(1.-.55*h), ww = max(w, px*.62);
    p += X/xl*position.x*ww;
    p.y = max(p.y, .003);
    gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
    coatP = p;
    float ao = clamp(aSky.w, 0., 1.);
    vec3 k = (lampAt(p, n, .5)+lampEdge(p, n, normalize(cameraPosition-p), 1.2)*.6)*
        texelFetch(tL, id, 0).y+uKeyCol*clamp((dot(n, uKeyDir)+.5)/1.5, 0., 1.)*
        mix(.15, 1., A.w)+uFillCol*clamp((dot(n, uFillDir)+.4)/1.4, 0., 1.)+
        ambient(normalize(aSky.xyz+n))*mix(.34, 1., ao)*.8+uRimCol*.45*out_*
        clamp(dot(n, uRimDir)+.6, 0., 1.);
    vC = vec4(vivid_(mix(uC, pow(uC, vec3(.78)), .4+.5*aRnd.y)*k), show*min(1., w/ww*1.5)*
        (1.-.45*h)*mix(.8, 1., out_));
  }
`,
    fragmentShader: `
  precision mediump float;
  centroid in vec4 vC;
  centroid in float vX;
  out vec4 o;
  void main() {
    o = vec4(vC.rgb*(.88+.2*(1.-vX*vX)), vC.a);
    if (o.a < .03) discard;
  }
`,
  });
