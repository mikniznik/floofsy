// Colours against the two grounds of the interface: the white card and the ink seat.
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)),
  lum = (v) =>
    v.reduce((a, x, i) => {
      x /= 255;
      return (
        a + (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i]
      );
    }, 0),
  INK = lum([34, 26, 23]),
  onInk = (v) => (lum(v) + 0.05) / (INK + 0.05);
// a drawing in the creature's colour: a very dark one is raised until it stands 3 : 1 on the seat
export const tone = (c) => {
  let v = rgb(c);
  while (onInk(v) < 3) v = v.map((x) => x + (255 - x) * 0.05 + 0.5);
  return `rgb(${v.map(Math.round).join()})`;
};
// a swatch keeps its true colour. Dark ones get a paper line, seen only on the seat, pale ones a
// fine ink line
export const edge = (c) => {
  const v = rgb(c);
  return onInk(v) < 3 ? 'dark' : lum(v) > 0.6 ? 'pale' : '';
};
// bodies and faces have no outline: a colour too pale to be read on the white card is deepened a
// little, only in the drawing
export const flat = (c) => {
  let v = tone(c).match(/\d+/g).map(Number);
  while (1.035 / (lum(v) + 0.05) < 1.6) v = v.map((x) => x * 0.98);
  return `rgb(${v.map(Math.round).join()})`;
};
