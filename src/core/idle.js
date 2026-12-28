// Long sums are done in short slices, so that a finger never waits for them. Work nobody waits for
// (gap > 0) also stands still while the hand is on the page: whoever hears the hand sets
// hand.until.
export const hand = { until: 0 };

const free = async (gap) => {
  do await new Promise((r) => setTimeout(r, gap || undefined));
  while (gap && performance.now() < hand.until && (gap = 90));
};
// rest = slices(); in a loop: if ((p = rest())) await p;
export const slices = (ms = 6, gap = 0) => {
  let t = performance.now();
  return () =>
    performance.now() - t < ms
      ? null
      : free(gap).then(() => {
          t = performance.now();
        });
};
