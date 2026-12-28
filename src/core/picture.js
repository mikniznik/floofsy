// The picture to keep: what is seen, without the controls and larger than the screen. Four quarters
// are drawn, each at twice its size, and brought down: fine hair stays smooth, and a phone never
// holds a drawing larger than the file. Each is copied at once, before the browser clears it.
const canvasOf = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  return g;
};

// Cut out: the same drawing on black and on white tells how solid every pixel is, so single hairs
// keep their soft edges. What is black on both is solid; what follows the ground is not there.
function cutOut(black, white) {
  const B = black.data,
    W = white.data;
  for (let i = 0; i < B.length; i += 4) {
    const gap = Math.min(W[i] - B[i], W[i + 1] - B[i + 1], W[i + 2] - B[i + 2]),
      solid = Math.min(255, Math.max(0, 255 - gap));
    B[i + 3] = solid;
    if (solid) for (let k = i; k < i + 3; k++) B[k] = Math.min(255, (B[k] * 255) / solid);
  }
  return black;
}

// draw(x, y): draws the quarter at x, y (0 or 1) and returns its canvas · size: of the file ·
// ground(v): 0 black, 1 white behind the creature; without it the picture keeps its background
export function takePicture({ width, height, draw, ground }) {
  const w = width / 2,
    h = height / 2,
    out = canvasOf(width, height),
    part = ground && canvasOf(w, h);
  for (const y of [0, 1])
    for (const x of [0, 1]) {
      if (!ground) {
        out.drawImage(draw(x, y), x * w, y * h, w, h);
        continue;
      }
      const [black, white] = [0, 1].map((v) => {
        ground(v);
        part.drawImage(draw(x, y), 0, 0, w, h);
        return part.getImageData(0, 0, w, h);
      });
      out.putImageData(cutOut(black, white), x * w, y * h);
    }
  return new Promise((yes, no) =>
    out.canvas.toBlob((b) => (b ? yes(b) : no(new Error('no picture'))), 'image/png'),
  );
}
