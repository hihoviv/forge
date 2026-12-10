import type { Dir } from '../../core/types';
import { pushToTile } from '../transfer';
import type { World } from '../world';

/** exits relative to the splitter's heading: front, left, right */
function exits(dir: Dir): Dir[] {
  return [dir, ((dir + 3) & 3) as Dir, ((dir + 1) & 3) as Dir];
}

/**
 * Each tick a splitter tries to hand its oldest item to the next exit in round-robin
 * order, skipping exits that are missing or full. With a filter, matching items may
 * only go straight ahead and everything else only to the sides.
 */
export function splitterSystem(w: World): void {
  for (const [e, sp] of w.splitters.entries()) {
    if (!sp.buf.length || w.disabled.has(e)) continue;
    const t = w.tf.get(e)!;
    const item = sp.buf[0];
    const all = exits(sp.dir);
    const allowed = sp.filter === null ? [0, 1, 2] : item === sp.filter ? [0] : [1, 2];
    for (let k = 0; k < 3; k++) {
      const slot = (sp.cursor + k) % 3;
      if (!allowed.includes(slot)) continue;
      if (pushToTile(w, item, t.x, t.y, all[slot], 0, false)) {
        sp.buf.shift();
        sp.cursor = (slot + 1) % 3;
        sp.movedAcc++;
        sp.lastMove = w.tick;
        break;
      }
    }
  }
}

export function splitterSecond(w: World): void {
  for (const sp of w.splitters.values()) {
    sp.moved = sp.movedAcc;
    sp.movedAcc = 0;
  }
}
