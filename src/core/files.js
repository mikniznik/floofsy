// A body is a file next to the page (body.bin), asked for when it is first chosen and then kept.
import { BODIES } from '../parts/bodies/index.js';
import { whole } from './pack.js';

const kept = new Map(),
  asked = new Map();
export const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function ask(id) {
  for (let again = false; ; again = true)
    try {
      const r = await fetch(BODIES[id].file, { signal: AbortSignal.timeout?.(25000) });
      if (!r.ok) throw new Error(`${id} ${r.status}`);
      const bytes = await r.arrayBuffer();
      if (!whole(bytes)) throw new Error(`${id} is not a body`);
      return bytes;
    } catch (e) {
      if (again) throw e;
      await pause(600);
    }
}
// the bytes of a body that is here already, or undefined
export const bytesOf = (id) => kept.get(id);
export function fetchBody(id) {
  if (!asked.has(id))
    asked.set(
      id,
      ask(id).then(
        (bytes) => void kept.set(id, bytes),
        (e) => {
          asked.delete(id);
          throw e;
        },
      ),
    );
  return asked.get(id);
}
