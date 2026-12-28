// The download: its button unrolls a strip with the two kinds of picture, and shows when it is
// done.
import { BODIES } from '../parts/bodies/index.js';
import { label, tr } from './i18n.js';
import { make } from './drawer/dom.js';
import { Strip, buttonSeat } from './drawer/strip.js';

const GAP = 8;
const HEAD = '<path d="M8.300 16.500v-4.300a3.700 3.700 0 0 1 7.400 0v4.300Z"',
  KINDS = [
    {
      id: 'room',
      name: 'With background',
      icon: `<rect x="3.500" y="3.500" width="17" height="17" rx="5" fill="currentColor"/>${HEAD} fill="var(--card)" stroke="none"/>`,
    },
    {
      id: 'bare',
      name: 'Transparent',
      icon: `<rect x="3.500" y="3.500" width="17" height="17" rx="5" stroke-dasharray="2.600 3.700"/>${HEAD} fill="currentColor" stroke="none"/>`,
    },
  ];
// an iPhone keeps pictures through its own sheet, not as a download
const IOS =
  /iP(hone|ad|od)/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

// open(left): the strip is open, with its left edge there, or closed (null) · saved(): a picture was
// given · failed(): no picture
export function makeSave(button, { plush, calm, open, saved, failed }) {
  const pill = make(
      `<div id="kinds" class="strip"><div role="group" data-name="Kind of picture">${KINDS.map(
        (k) =>
          `<button data-v="${k.id}"><svg viewBox="0 0 24 24">${k.icon}</svg><span data-say="${k.name}">${tr(k.name)}</span></button>`,
      ).join('')}</div></div>`,
    ),
    lane = pill.firstChild,
    things = [...lane.children].map((el) => ({ el, left: 0, width: 1 })),
    strip = new Strip(pill, () => things),
    seat = buttonSeat(button);
  let busy = false,
    okTimer = 0;
  button.before(pill);
  button.setAttribute('aria-expanded', 'false');

  function lay() {
    lane.style.width = 'max-content';
    strip.width(Math.ceil(lane.getBoundingClientRect().width));
    for (const t of things) {
      t.left = t.el.offsetLeft;
      t.width = t.el.offsetWidth;
    }
    strip.draw();
  }
  function roll(yes) {
    if (yes === strip.open) return;
    if (yes) lay();
    strip.roll(yes);
    seat(yes);
    button.setAttribute('aria-expanded', yes);
    open(yes ? button.getBoundingClientRect().left - GAP - strip.full : null);
  }
  // the sign at the end: the arrow drops away, a tick is drawn, the button takes a small breath
  function done() {
    saved();
    clearTimeout(okTimer);
    button.classList.add('ok');
    label(button, 'PNG saved', true);
    if (!calm)
      button.animate([{ scale: 1 }, { scale: 1.12, offset: 0.45 }, { scale: 1 }], {
        duration: 320,
        delay: 120,
        easing: 'cubic-bezier(.3,.7,.3,1)',
      });
    okTimer = setTimeout(() => {
      button.classList.remove('ok');
      label(button, 'Download PNG', true);
    }, 1500);
  }
  async function give(file) {
    if (IOS && navigator.canShare?.({ files: [file] }))
      try {
        await navigator.share({ files: [file] });
        return done();
      } catch (e) {
        if (e.name === 'AbortError') return; // closed by hand
      }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    done();
  }
  async function save(background) {
    if (busy) return;
    busy = true;
    button.setAttribute('aria-busy', 'true');
    try {
      const blob = await plush.exportPNG({ background });
      if (!blob) return;
      const name = BODIES[plush.state.shape].name.toLowerCase().replace(/\W+/g, '-');
      await give(new File([blob], `floofsy-${name}.png`, { type: 'image/png' }));
    } catch {
      failed();
    } finally {
      busy = false;
      button.removeAttribute('aria-busy');
    }
  }
  button.onclick = (e) => {
    if (!plush.alive || busy) return;
    roll(!strip.open);
    // by keyboard: straight to the choices, when they can be seen
    if (!e.detail && strip.open) setTimeout(() => strip.open && lane.firstChild.focus(), 400);
  };
  lane.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (pill.contains(document.activeElement)) button.focus({ preventScroll: true });
    roll(false);
    save(b.dataset.v === 'room');
  };
  addEventListener(
    'pointerdown',
    (e) => !pill.contains(e.target) && !button.contains(e.target) && roll(false),
    true,
  );
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !strip.open) return;
    if (pill.contains(document.activeElement)) button.focus();
    roll(false);
  });
  lay();
  return {
    // the words or the window have changed
    lay() {
      lay();
      if (strip.open) open(button.getBoundingClientRect().left - GAP - strip.full);
    },
  };
}
