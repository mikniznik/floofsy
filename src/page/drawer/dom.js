export const make = (html) => {
  const d = document.createElement('div');
  d.innerHTML = html.trim();
  return d.firstChild;
};
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
// styles are set from here and never written in markup: the policy of the page forbids those
export const dress = (el) => {
  el.querySelectorAll('[data-s]').forEach((q) => (q.style.cssText = q.dataset.s));
  return el;
};
// a layer with the same words in the colours of the seat, laid exactly over them (seat.js)
export const twin = (html) =>
  `<div class="ink" aria-hidden="true">${html
    .replace(/<button/g, '<b')
    .replace(/<\/button/g, '</b')}</div>`;
// how much of a seat is out from under its sample: only when that one is nearly whole
export const under = (k) => (k > 0.999 ? 1 : clamp((k - 0.8) / 0.19));
// the smallest a thing is ever seen, so that none is a dot
export const LEAST = 0.55;
// the round buttons on top and the space beside them
export const BUTTON = 56,
  GAP = 8,
  EDGE = 16;
