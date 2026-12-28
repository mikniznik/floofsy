// Steps back. A step holds what the changed parts were before, and only those, so that taking one
// back changes nothing else. A roll of the dice is one step.
const MOST = 60;

export class History {
  constructor(changed) {
    this.steps = [];
    this.changed = changed; // (is there anything to take back)
  }
  // about to change `part` of `state`
  keep(state, part) {
    const was = {};
    for (const k in part) if (part[k] !== undefined && part[k] !== state[k]) was[k] = state[k];
    if (!Object.keys(was).length) return null;
    this.steps.push(was);
    if (this.steps.length > MOST) this.steps.shift();
    this.changed(true);
    return was;
  }
  // not all of it happened after all: `state` tells what did
  trim(step, state) {
    for (const k in step) if (step[k] === state[k]) delete step[k];
    if (!Object.keys(step).length) this.steps = this.steps.filter((s) => s !== step);
    this.changed(this.steps.length > 0);
  }
  back() {
    const step = this.steps.pop();
    this.changed(this.steps.length > 0);
    return step;
  }
}
