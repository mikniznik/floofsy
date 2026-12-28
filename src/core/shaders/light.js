import { BY_EYE } from './eyes.js';

// Light on anything that is not hair: the same lamps and levels as on the fur. vLs: how much of the
// desk lamp gets here. Needs vP, STUDIO, TONE and EYES
export const LIGHT = /* glsl */ `
  in float vLs;
  vec3 lampOn(vec3 N, float wrap, float sh, float ao) {
    return lampAt(vP, N, wrap)*vLs*mix(.55, 1., ao)+uKeyCol*
        clamp((dot(N, uKeyDir)+wrap)/(1.+wrap), 0., 1.)*mix(.06, 1., sh)*mix(1., ao, .35)+
        uFillCol*clamp((dot(N, uFillDir)+.3)/1.3, 0., 1.)*ao;
  }
  vec3 warm(vec3 li, vec3 c) {
    float l = clamp(dot(li, vec3(.33))*1.15, 0., 1.);
    return li*mix(pow(c/max(max(c.r, max(c.g, c.b)), .02), vec3(.42)), vec3(1.),
        smoothstep(.1, .95, l));
  }
  // light that has been from fibre to fibre takes the colour: shadows are deep, not grey
  vec3 vivid(vec3 c) {
    vec3 t = tone(c);
    float g = dot(t, vec3(.3, .59, .11));
    return max(mix(vec3(g), t, 1.10), 0.);
  }
  ${BY_EYE}
  // an eyelid wears the same skin (eyeparts.js)
  #ifdef LID
  #define byEye(p,N,t) 1.
  #endif
`;
// What a mirror sees in this studio: pale sweep and ceiling, the dark side with the camera in it,
// two long lamps
export const ROOM = /* glsl */ `
  vec3 room(vec3 d) {
    float up = d.y;
    vec3 c = mix(vec3(.30), vec3(.62), smoothstep(-.9, .1, up));
    c = mix(c, vec3(.95), smoothstep(.15, .9, up));
    float cam = smoothstep(.25, .95, d.z)*smoothstep(.75, .0, abs(up-.05));
    c *= 1.-.80*cam;
    c = mix(c, vec3(.20), smoothstep(-.35, -.02, up)*smoothstep(.22, -.02, up)*.55);
    vec3 X = normalize(cross(vec3(0, 1, 0), uKeyDir)), Y = cross(uKeyDir, X);
    float z = dot(d, uKeyDir);
    vec2 q = vec2(dot(d, X), dot(d, Y))/max(z, .01);
    c += step(0., z)*uKeyCol*3.4*smoothstep(.36, .28, abs(q.x))*
        smoothstep(.62, .50, abs(q.y));
    c += vec3(1.1)*smoothstep(.10, .03, abs(d.x-.80))*smoothstep(.75, .45, abs(up));
    return c*uRoom+uPool*.10*smoothstep(.5, -.4, d.z);
  }
`;
// The moving skin as a vertex shader reads it: place, normal, bend, stroke, lamp
export const FETCH = `
  uniform sampler2D tA, tB, tC, tD, tL;
  out float vLs;
`;
