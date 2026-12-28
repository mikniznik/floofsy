// How an icon answers when its tab is taken, or when the dice change what it stands for.
import { calm } from './spring.js';

const MOVES = {
  body: [
    { transform: 'none' },
    { transform: 'translateY(2px) scale(1.14,.84)', offset: 0.25 },
    { transform: 'translateY(-5px) scale(.92,1.1)', offset: 0.55 },
    { transform: 'translateY(0) scale(1.06,.94)', offset: 0.8 },
    { transform: 'none' },
  ],
  mat: [
    { transform: 'rotate(-200deg)' },
    { transform: 'rotate(14deg)', offset: 0.75 },
    { transform: 'none' },
  ],
  color: [
    { transform: 'translateY(-7px) scale(.86,1.12)' },
    { transform: 'translateY(1px) scale(1.16,.86)', offset: 0.5 },
    { transform: 'scale(.95,1.05)', offset: 0.75 },
    { transform: 'none' },
  ],
  eyes: [
    { transform: 'none' },
    { transform: 'scale(1.06,.08)', offset: 0.3 },
    { transform: 'scale(.98,1.12)', offset: 0.65 },
    { transform: 'none' },
  ],
};
const SWING = [
  { transform: 'none' },
  { transform: 'rotate(-13deg)', offset: 0.3 },
  { transform: 'rotate(7deg)', offset: 0.62 },
  { transform: 'none' },
];
export function hop(tab, icons) {
  if (calm.matches || !MOVES[tab]) return;
  icons.forEach((s) => {
    s.getAnimations().forEach((a) => a.id === 'hop' && a.cancel());
    s.animate(MOVES[tab], { id: 'hop', duration: 380, easing: 'cubic-bezier(.3,.7,.3,1)' });
  });
}
export function swing(icons) {
  if (calm.matches) return;
  icons.forEach((s) => s.animate(SWING, { duration: 480, easing: 'ease-out' }));
}
// A drop of colour leaves the box it was picked from, stretches as it flies and ends small at to.x,
// to.y. Resolves when it is there
export function flyDrop(color, box, size, to) {
  const x = box.left + box.width / 2,
    y = box.top + box.height / 2,
    dx = to.x - x,
    dy = to.y - y,
    far = Math.hypot(dx, dy),
    turn = Math.atan2(dy, dx),
    side = Math.sign(dx || 1) * -Math.min(26, far * 0.1),
    d = document.createElement('i'),
    at = (k, bow, w, h) => ({
      transform: `translate(${(dx * k + bow * side).toFixed(1)}px,${(dy * k).toFixed(1)}px) rotate(${turn}rad) scale(${w},${h})`,
    });
  d.className = 'drop';
  d.style.cssText = `left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px;background:${color}`;
  document.body.append(d);
  return d
    .animate(
      [at(0, 0, 0.8, 0.8), at(0.3, 0.8, 0.82, 0.58), at(0.68, 0.9, 0.7, 0.42), at(1, 0, 0.4, 0.36)],
      {
        duration: Math.min(230, Math.max(160, far * 0.55)),
        easing: 'cubic-bezier(.35,.1,.7,.9)',
        fill: 'forwards',
      },
    )
    .finished.catch(() => {})
    .then(() => d.remove());
}
