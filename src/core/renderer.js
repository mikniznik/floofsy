// One WebGL context. Throws where it cannot be had: the page then shows a picture.
import * as THREE from 'three';

export function makeRenderer(canvas) {
  const gl = canvas.getContext('webgl2', {
    antialias: true,
    alpha: false,
    stencil: false,
    depth: true,
    powerPreference: 'high-performance',
  });
  if (!gl) throw new Error('no WebGL 2');
  const half = gl.getExtension('EXT_color_buffer_half_float');
  if (!gl.getExtension('EXT_color_buffer_float') && !half) throw new Error('no half float');
  const r = new THREE.WebGLRenderer({ canvas, context: gl });
  r.outputColorSpace = THREE.LinearSRGBColorSpace; // the shaders do it themselves
  r.info.autoReset = false;
  r.debug.checkShaderErrors = import.meta.env.DEV;
  return r;
}
