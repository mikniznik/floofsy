// Close-up detail, drawn once by the graphics card and then only looked up: the cut pile of
// corduroy, twisted yarn, undercoat, the grain of clay and the marks left in it. Pile and yarn are
// made of real fibres, thousands of small ribbons laid over one another. Mipmaps take the detail
// away again as the camera leaves.
// Each map: r, g = slope of the surface, b = light and dark, a = said at each map.
import * as THREE from 'three';

// ribs across one tile of the pile; the tile is as long as it is wide
export const PILE_RIBS = 6;
const P = /* glsl */ `
  precision highp float;
  precision highp int;
  float h1(float n) {
    return fract(sin(n*127.1)*43758.5453);
  }
  vec2 h2(vec2 p) {
    return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))))*
        43758.5453);
  }
  float pn(vec2 p, float w) {
    vec2 i = floor(p), f = fract(p);
    f = f*f*f*(f*(f*6.-15.)+10.);
  #define K(a) h2(mod(i+a,w)).x
    return mix(mix(K(vec2(0, 0)), K(vec2(1, 0)), f.x),
        mix(K(vec2(0, 1)), K(vec2(1, 1)), f.x), f.y);
  }
`;
const FULL = `out vec2 v; void main(){ v=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
const DOME = /* glsl */ `
  float dome(float x) {
    return pow(max(0., 1.-pow(min(1., abs(x)*2.15), 2.6)), .55);
  }
`;
const JOBS = {
  // a: how much of the rib is pile (1) and not the bare weave between (0)
  pile: {
    size: 1024,
    n: 30000,
    ground: /* glsl */ `
  void main() {
    float x = fract(v.x*${PILE_RIBS}.)-.5;
    vec2 q = v*${PILE_RIBS * 15}.;
    float tw = abs(fract((q.x+q.y*2.)/3.)-.5)*2., th = abs(fract(q.y)-.5)*2.;
    vec2 g = vec2((fract((q.x+q.y*2.)/3.)-.5), (fract(q.y)-.5)*1.2);
    o = vec4(.5+g*.5*(1.-tw*.4), .10+.22*(1.-th)*(.5+.5*tw)+.08*pn(v*300., 300.), 0.);
  }
`,
    fibre: /* glsl */ `
  void strand(float id, out vec2 a, out vec2 b, out vec2 c, out float w, out float z0,
      out float z1, out float tone, out float tint) {
    float rib = floor(h1(id+.13)*${PILE_RIBS}.), row = floor(h1(id+.37)*46.), col =
        floor(h1(id+.71)*5.);
    vec2 cell = vec2(rib*5.+col, row), r = h2(cell+3.7), e =
        vec2(h1(id*1.7+.9), h1(id*2.3+.4)), k = vec2(h1(id*3.1+.2), h1(id*.7+.6));
    float x = (col+.5+(r.x-.5)*.5+(e.x-.5)*1.15)/5.-.5;
    x *= .86;
    // tufts stand in rows, one weft thread each
    float y = (row+.5*mod(col+rib, 2.)+(r.y-.5)*.6+(e.y-.5)*1.1)/46.;
    a = vec2((rib+.5+x)/${PILE_RIBS}., y);
    float len = .021*(.55+.9*k.x);
    vec2 d = normalize(vec2(x*2.6+(k.y-.5)*1.5+(r.x-.5)*.8, .85+(r.y-.5)*1.0+(e.x-.5)*.7));
    b = a+d*len*.55+vec2(d.y, -d.x)*(k.x-.5)*.008;
    c = a+d*len;
    w = .0021*(.6+.7*e.y);
    float h = dome(x);
    z0 = h*.55;
    z1 = h*.80+.18*k.y;
    tone = (.62+.46*k.y)*(.80+.34*r.x)*mix(.62, 1., h);
    tint = 1.;
  }
`,
  },
  // a: loose fibre crossing the plies
  yarn: {
    size: 512,
    n: 5200,
    ground: /* glsl */ `
  void main() {
    float f = fract(3.*v.x+2.*v.y)-.5;
    vec2 dir = normalize(vec2(3., 2.));
    o = vec4(.5+dir*f*.75, .62*pow(max(0., 1.-pow(abs(f)*2., 2.4)), .6)+.06, 0.);
  }
`,
    fibre: /* glsl */ `
  void strand(float id, out vec2 a, out vec2 b, out vec2 c, out float w, out float z0,
      out float z1, out float tone, out float tint) {
    vec4 k = vec4(h1(id+.1), h1(id*1.3+.5), h1(id*2.1+.7), h1(id*.9+.3));
    float loose = step(.985, k.w);
    a = k.xy;
    vec2 along = normalize(vec2(-2., 3.)), d =
        normalize(along+vec2(.20, .08)+(vec2(k.z, h1(id*5.3))-.5)*mix(.22, 2.2, loose));
    float len = mix(.09, .17, k.z);
    b = a+d*len*.5+vec2(d.y, -d.x)*(k.w-.5)*mix(.012, .05, loose);
    c = a+d*len;
    w = .0050*(.6+.8*k.x)*mix(1., .7, loose);
    float f = abs(fract(3.*a.x+2.*a.y)-.5)*2., h = pow(max(0., 1.-pow(f, 2.)), .7);
    z0 = h*.8+.05*k.z;
    z1 = z0;
    if (loose > .5) {
      z0 = .9;
      z1 = .95;
    }
    tone = mix(.05, 1., smoothstep(.12, .92, h))*(.66+.44*k.z);
    tint = loose;
  }
`,
  },
  // undercoat: fine hair lying down the skin, in small locks
  fur: {
    size: 1024,
    n: 9000,
    ground: /* glsl */ `void main(){ o=vec4(.5,.5,.10+.10*pn(v*40.,40.),0.); }`,
    fibre: /* glsl */ `
  void strand(float id, out vec2 a, out vec2 b, out vec2 c, out float w, out float z0,
      out float z1, out float tone, out float tint) {
    vec4 k = vec4(h1(id+.1), h1(id*1.3+.5), h1(id*2.1+.7), h1(id*.9+.3));
    vec2 cell = floor(vec2(k.x*13., k.y*9.)), r = h2(cell+5.3);
    a = k.xy;
    vec2 d = normalize(vec2((r.x-.5)*1.1+(k.z-.5)*.55, -1.));
    float len = .07+.10*k.w;
    b = a+d*len*.5+vec2(d.y, -d.x)*(k.z-.5)*.035;
    c = a+d*len+vec2((r.y-.5)*.03, 0.);
    w = .0021*(.5+k.x);
    z0 = .1+.5*k.w;
    z1 = z0+.35*k.z;
    tone = (.40+.60*k.w)*(.7+.5*r.y);
    tint = 0.;
  }
`,
  },
  // a: how smooth it was rubbed
  clay: {
    size: 1024,
    full: /* glsl */ `
  float scr(vec2 p, float s, float r0) {
    float h = 0.;
    for (int i = 0; i < 13; i++) {
      float n = float(i)+s;
      vec2 c = vec2(h1(n+.2), h1(n+.6)), q = fract(p-c+.5)-.5;
      float a = h1(n+.9)*6.283, L = .05+.16*h1(n+.4);
      vec2 d = vec2(cos(a), sin(a));
      float t = dot(q, d), y = dot(q, vec2(-d.y, d.x))+t*t*(h1(n+.7)-.5)*2.4, w = r0*
          (.5+h1(n+.3));
      float m = smoothstep(L, L*.5, abs(t));
      h += m*(-exp(-y*y/(w*w))+.45*exp(-pow((abs(y)-w*2.)/w, 2.)));
    }
    return h;
  }
  float H(vec2 p) {
    float h = (pn(p*9., 9.)-.5)*.0030+(pn(p*22.+3., 22.)-.5)*.0016+(pn(p*60., 60.)-.5)*
        .00052+(pn(p*150., 150.)-.5)*.00026+(pn(p*340., 340.)-.5)*.00013;
    h += scr(p, 1., .0024)*.00030+scr(p, 60., .0011)*.00013;
    for (int k = 0; k < 2; k++) {
      float n = k == 0 ? 26. : 11.;
      vec2 q = p*n, i = floor(q);
      for (int a = -1; a < 2; a++) for (int b = -1; b < 2; b++) {
        vec2 c = i+vec2(a, b), r = h2(mod(c, n)+float(k)*7.), e = h2(mod(c, n)+31.+float(k));
        if (e.x < .66) continue;
        float d = length((q-c-r)*vec2(1., .6+.8*e.y)), s = .05+.13*e.y;
        h += (e.x > .86 ? .0008 : -.00065)*smoothstep(s, s*.25, d);
      }
    }
    return h;
  }
  void main() {
    float e = 1./1024., T = .24;
    float a = H(v), x = (H(v+vec2(e, 0.))-H(v-vec2(e, 0.)))/(2.*e*T), y =
        (H(v+vec2(0., e))-H(v-vec2(0., e)))/(2.*e*T);
    float wide = (H(v+vec2(e*6., 0.))+H(v-vec2(e*6., 0.))+H(v+vec2(0., e*6.))+
        H(v-vec2(0., e*6.)))/4.;
    o = vec4(clamp(vec2(x, y)*1.1, -1., 1.)*.5+.5, clamp(.5+(a-wide)*900., 0., 1.),
        pn(v*14.+5., 14.));
  }
`,
  },
  // four marks in one sheet: whorl, loop, the cut of a flat tool, a thumb drawn along.
  // a: where it touched
  marks: {
    size: 1024,
    full: /* glsl */ `
  float seg(vec2 p, vec2 a, vec2 b) {
    vec2 q = p-a, d = b-a;
    return length(q-d*clamp(dot(q, d)/dot(d, d), 0., 1.));
  }
  float print(vec2 q, int k) {
    vec2 w = q+vec2(pn(q*2.3+9., 64.)-.5, pn(q*2.3+30., 64.)-.5)*.17;
    float d = k == 0 ? seg(w, vec2(-.03, -.05), vec2(.05, .13))*
        mix(1., .82, smoothstep(0., 1., abs(w.y)))
        : seg(w+vec2(w.y*w.y*.18, 0.), vec2(.03, .06), vec2(-.42, -1.5));
    float n = d*14.5;
    float br = pn(q*13.+4., 64.), s = .5+.5*cos(n*6.2832+(br-.5)*1.3);
    s = smoothstep(.12, .88, s);
    s *= smoothstep(.18, .42, br+.15*pn(q*31., 64.));
    s -= .55*smoothstep(.86, .97, pn(vec2(n, atan(w.y, w.x)*9.)*3., 256.));
    return s;
  }
  float mask(vec2 q, int k) {
    float r = length(q*vec2(1.18, .94));
    return smoothstep(.93, .62, r+.16*(pn(q*3.+17.*float(k), 64.)-.5))*
        smoothstep(.16, .44, pn(q*2.6+40.+9.*float(k), 64.));
  }
  float H(vec2 q, int k) {
    if (k < 2) return print(q, k)*mask(q, k)*.00046;
    float n = pn(vec2(q.x*46., q.y*2.)+9., 256.)-.5;
    if (k == 2) {
      float x = q.x/.40, m = smoothstep(1., .90, abs(x))*smoothstep(.96, .80, abs(q.y));
      return m*(-.0030+n*.0012+.0008*x)+.0021*exp(-pow((abs(x)-1.06)/.10, 2.))*
          smoothstep(1., .75, abs(q.y))*(.5+pn(q*9., 64.))+.0030*
          exp(-pow((q.y+.88)/.05, 2.))*smoothstep(1., .6, abs(x));
    }
    float m = smoothstep(.62, .40, abs(q.x))*smoothstep(.95, .6, abs(q.y));
    float r = pn(vec2(q.x*17.+pn(q*2., 64.)*2., q.y*1.3)+3., 256.);
    return m*((r-.5)*.0022+n*.0005)+.0022*exp(-pow((q.y-.80+q.x*q.x*.5)/.06, 2.))*
        smoothstep(.7, .3, abs(q.x))*(.6+.8*pn(q*7., 64.));
  }
  void main() {
    vec2 c = floor(v*2.), q = (fract(v*2.)*2.-1.)*1.04;
    int k = int(c.x+c.y*2.+.5);
    float e = 1.04/512., T = .045, a = H(q, k);
    vec2 g = vec2(H(q+vec2(e, 0.), k)-H(q-vec2(e, 0.), k),
        H(q+vec2(0., e), k)-H(q-vec2(0., e), k))/(2.*e*T);
    float m = k < 2 ? mask(q, k) : k == 2 ? smoothstep(1.08, .98, abs(q.x)/.40)*
        smoothstep(.98, .85, abs(q.y)) : smoothstep(.62, .40, abs(q.x))*
        smoothstep(.95, .6, abs(q.y));
    o = vec4(clamp(g*1.1, -1., 1.)*.5+.5, clamp(.5+a*(k < 2 ? 900. : 110.), 0., 1.), m);
  }
`,
  },
};
const kept = new WeakMap(),
  empty = (() => {
    const t = new THREE.DataTexture(new Uint8Array([128, 128, 128, 128]), 1, 1);
    t.needsUpdate = true;
    return t;
  })();
export const mapUniforms = () => ({
  tPile: { value: empty },
  tYarn: { value: empty },
  tClay: { value: empty },
  tFur: { value: empty },
  tMarks: { value: empty },
});
const NAME = { pile: 'tPile', yarn: 'tYarn', clay: 'tClay', fur: 'tFur', marks: 'tMarks' };
function draw(r, k) {
  const J = JOBS[k],
    cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
    sc = new THREE.Scene(),
    junk = [],
    rt = new THREE.WebGLRenderTarget(J.size, J.size, {
      type: THREE.UnsignedByteType,
      format: THREE.RGBAFormat,
      samples: J.fibre ? 4 : 0,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      anisotropy: Math.min(8, r.capabilities.getMaxAnisotropy()),
      depthBuffer: !!J.fibre,
    });
  const base = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      vertexShader: FULL,
      fragmentShader: `${P} in vec2 v; out vec4 o; ${J.full || J.ground}`,
    }),
  );
  base.frustumCulled = false;
  base.renderOrder = -1;
  sc.add(base);
  junk.push(base);
  if (J.fibre) {
    const g = new THREE.InstancedBufferGeometry(),
      p = [],
      ix = [],
      S = 5,
      id = new Float32Array(J.n);
    for (let i = 0; i < J.n; i++) id[i] = ((i * 0.6180339) % 911) + 1;
    for (let i = 0; i <= S; i++) {
      p.push(-1, i / S, 0, 1, i / S, 0);
      if (i < S) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setIndex(ix);
    g.setAttribute('aId', new THREE.InstancedBufferAttribute(id, 1));
    g.instanceCount = J.n;
    for (const x of [0, -1])
      for (const y of [0, -1]) {
        const m = new THREE.Mesh(
          g,
          new THREE.ShaderMaterial({
            glslVersion: THREE.GLSL3,
            side: THREE.DoubleSide,
            uniforms: { uO: { value: new THREE.Vector2(x, y) } },
            vertexShader: /* glsl */ `
  precision highp float;
  in float aId;
  uniform vec2 uO;
  out vec4 q;
  out vec2 T, S;
  ${P.replace(/precision[^;]*;/g, '')}
  ${DOME}
  ${J.fibre}
  void main() {
    vec2 a, b, c;
    float w, z0, z1, tone, tint, t = position.y;
    strand(aId, a, b, c, w, z0, z1, tone, tint);
    vec2 to = fract(a-.05)+.05-a;
    a += to;
    b += to;
    c += to;
    vec2 p = mix(mix(a, b, t), mix(b, c, t), t), d = normalize(mix(b-a, c-b, t)+1e-7);
    p += vec2(d.y, -d.x)*position.x*w*(1.-.75*t*t*t);
    T = d;
    S = ${k === 'yarn' ? 'normalize(vec2(3.,2.))*(fract(3.*p.x+2.*p.y)-.5)*2.' : 'vec2(0.)'};
    q = vec4(position.x, t, tone, tint);
    gl_Position = vec4((p+uO)*2.-1., 1.-1.9*clamp(mix(z0, z1, t)+.02*h1(aId+.77), 0., 1.05)*
        .95, 1.);
  }
`,
            fragmentShader: `
  precision highp float;
  in vec4 q;
  in vec2 T, S;
  out vec4 o;
  void main() {
    vec2 n = vec2(T.y, -T.x)*q.x*.62+S*.62+T*${k === 'pile' ? '(.42*q.y-.10)' : '.0'};
    o = vec4(n*.5+.5, clamp(q.z*mix(${k === 'pile' ? '.42' : '.86'}, 1.,
        smoothstep(.0, .75, q.y))*(1.-.30*q.x*q.x), 0., 1.), ${k === 'pile' ? '1.' : 'q.w'});
  }
`,
          }),
        );
        m.frustumCulled = false;
        sc.add(m);
        junk.push(m);
      }
  }
  const was = r.getRenderTarget(),
    auto = r.autoClear;
  r.autoClear = true;
  r.setRenderTarget(rt);
  r.render(sc, cam);
  r.setRenderTarget(was);
  r.autoClear = auto;
  junk.forEach((m) => {
    m.material.dispose();
    m.geometry.dispose();
  });
  return rt;
}
// each map once for a renderer, at the moment something first wears it
export function bake(r, names, uniforms) {
  let have = kept.get(r);
  if (!have) kept.set(r, (have = {}));
  for (const k of names) {
    have[k] ||= draw(r, k);
    uniforms[NAME[k]].value = have[k].texture;
  }
}
