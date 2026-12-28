// What the page takes from the picture itself: the colour of its first and last line, for the bars
// of the browser, and black or white for the words that lie straight on it.
const $ = (q) => document.querySelector(q),
  LINEAR = Array.from({ length: 256 }, (_, i) => {
    const x = i / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });

export function makeGround(plush) {
  // on a phone the strips tell the browser which colour goes on under its bars
  const strips = ['top', 'bottom'].map((side) => {
      const el = document.createElement('i');
      el.className = 'edge ' + side;
      $('#stage').after(el);
      return { el, was: '' };
    }),
    // The name is large, so white may take over sooner there than in the small footer. The gap
    // between the two limits keeps them from blinking
    words = [
      { el: $('#brand'), box: $('#brand h1'), limit: 0.3, light: false },
      { el: $('#foot'), box: $('#foot'), limit: 0.21, light: false },
    ];
  let bytes = new Uint8Array(4);
  const line = (x, y, w) => {
    const { n, out } = plush.line(x, y, w, bytes);
    bytes = out;
    return n;
  };
  function edges() {
    strips.forEach((s, i) => {
      line(innerWidth / 2, i ? innerHeight - 1 : 1, 0);
      if (!bytes[3]) return;
      const color = `rgb(${bytes[0]},${bytes[1]},${bytes[2]})`;
      if (color === s.was) return;
      s.was = s.el.style.background = color;
      if (i) document.documentElement.style.background = color;
      else {
        document.body.style.background = color;
        $('meta[name=theme-color]').content = color;
      }
    });
  }
  function contrast() {
    for (const w of words) {
      const b = w.box.getBoundingClientRect();
      if (b.width < 1) continue;
      const n = line(b.left, b.top + b.height / 2, b.width);
      let sum = 0;
      for (let i = 0; i < n * 4; i += 4)
        sum +=
          0.2126 * LINEAR[bytes[i]] + 0.7152 * LINEAR[bytes[i + 1]] + 0.0722 * LINEAR[bytes[i + 2]];
      const light = sum / n < w.limit + (w.light ? 0.02 : -0.02);
      if (light !== w.light) w.el.classList.toggle('light', (w.light = light));
    }
  }
  // n: number of the picture that was just drawn
  return (n) => {
    if (n % 12 === 0 || n < 3) edges();
    if (n % 12 === 6 || n < 3) contrast();
  };
}
