// Drawing over a whole target, and the textures that hold one value for every point of the skin.
import * as THREE from 'three';

export const WIDTH = 128; // points in one row of such a texture

const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)),
  camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
  scene = new THREE.Scene();
scene.add(quad);
quad.frustumCulled = false;
export function pass(renderer, material, target) {
  quad.material = material;
  renderer.setRenderTarget(target);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
}
export const table = (data, height) => {
  const t = new THREE.DataTexture(data, WIDTH, height, THREE.RGBAFormat, THREE.FloatType);
  t.needsUpdate = true;
  return t;
};
export const FULLSCREEN = 'void main() { gl_Position = vec4(position.xy, 0., 1.); }';
export const FULLSCREEN_UV = /* glsl */ `
  out vec2 v;
  void main() {
    v = position.xy*.5+.5;
    gl_Position = vec4(position.xy, 0., 1.);
  }
`;
// a vertex shader finds its own point: tA way it moved, light · tB normal, dent · tC bend · tD
// stroke
export const POINT = `
  uniform sampler2D tA, tB, tC, tD;
  ivec2 tid() {
    return ivec2(gl_VertexID%${WIDTH}, gl_VertexID/${WIDTH});
  }
`;
