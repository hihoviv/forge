import { BELT_SPACING, DT } from '../constants';
import { pushToTile } from '../transfer';
import type { World } from '../world';

/**
 * Underground belts. Items enter an entrance from the belt behind it and travel
 * `length` tiles at belt speed (with belt spacing) to the exit, which pushes them
 * onto whatever is in front of it.
 */
export function tunnelSystem(w: World): void {
  for (const [e, tu] of w.tunnels.entries()) {
    if (tu.mode !== 'in' || !tu.partner || !tu.items.length) continue;
    const exit = w.tf.get(tu.partner)!;
    const L = w.tunnelLength(e);
    const v = 1.875 * DT;
    const pos = tu.pos;
    let prev = Infinity;
    let i = 0;
    const p0 = pos[0] + v;
    if (p0 >= L) {
      if (pushToTile(w, tu.items[0], exit.x, exit.y, tu.dir, p0 - L, false)) {
        tu.items.shift();
        pos.shift();
        prev = L + BELT_SPACING;
      } else {
        pos[0] = L;
        prev = L;
        i = 1;
      }
    }
    for (; i < pos.length; i++) {
      const np = Math.min(pos[i] + v, prev - BELT_SPACING);
      if (np > pos[i]) pos[i] = np;
      prev = pos[i];
    }
  }
}

/** Entrance accepts an item travelling in its direction when there is room at its mouth. */
export function tunnelAccept(w: World, e: number, item: string, dir: number, overflow: number, simulate: boolean): boolean {
  const tu = w.tunnels.get(e)!;
  if (tu.mode !== 'in' || !tu.partner || tu.dir !== dir) return false;
  const n = tu.pos.length;
  let p = Math.max(0, overflow);
  if (n > 0) p = Math.min(p, tu.pos[n - 1] - BELT_SPACING);
  if (p < 0) return false;
  if (!simulate) {
    tu.items.push(item);
    tu.pos.push(p);
  }
  return true;
}
