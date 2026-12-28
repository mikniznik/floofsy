// The face of the die on its button.
import { calm } from './spring.js';
import { make } from './dom.js';

const PIPS = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
export const dieFace = (n) =>
  `<svg viewBox="0 0 24 24"><rect x="3.500" y="3.500" width="17" height="17" rx="5.500"/><path stroke-width="2.700" d="${PIPS[
    n
  ]
    .map((i) => `M${8 + (i % 3) * 4} ${8 + ((i / 3) | 0) * 4}h.01`)
    .join('')}"/></svg>`;

export function makeDie(button) {
  let pips = 4,
    spin = null;
  function roll() {
    const svg = button.firstChild;
    let n;
    do n = 1 + Math.floor(Math.random() * 6);
    while (n === pips);
    pips = n;
    if (calm.matches) {
      button.innerHTML = dieFace(n);
      return;
    }
    setTimeout(() => (svg.innerHTML = make(dieFace(n)).innerHTML), 190);
    if (spin) return;
    svg.getAnimations().forEach((a) => a.cancel());
    svg.animate(
      [
        { transform: 'none' },
        { transform: 'translateY(-9px) rotate(190deg) scale(.92)', offset: 0.38 },
        { transform: 'translateY(1px) rotate(352deg) scale(1.1,.9)', offset: 0.74 },
        { transform: 'rotate(360deg)' },
      ],
      { duration: 560, easing: 'cubic-bezier(.3,.6,.35,1)' },
    );
  }
  // it goes on tumbling while the creature it threw is on its way, and ends on a whole turn
  function tumble(yes) {
    if (calm.matches) return;
    if (yes) {
      spin?.cancel();
      spin = button.firstChild.animate(
        [
          { transform: 'none' },
          { transform: 'translateY(-5px) rotate(180deg)', offset: 0.5 },
          { transform: 'rotate(360deg)' },
        ],
        { delay: 560, duration: 520, iterations: Infinity, easing: 'cubic-bezier(.4,.2,.6,.8)' },
      );
      return;
    }
    if (!spin) return;
    const turns = spin.effect.getComputedTiming().currentIteration;
    if (turns === null) spin.cancel();
    else spin.effect.updateTiming({ iterations: turns + 1 });
    spin = null;
  }
  return { roll, tumble };
}
