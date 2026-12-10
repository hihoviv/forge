import type { World } from '../src/sim/world';
import { addDeposit } from './helpers';

/**
 * Lays out `cols × rows` identical production cells (sandbox world):
 * iron drill + coal drill → blast furnace → hydraulic press → 5 belts → freight terminal.
 * Presses are fuelled by `fuelPresses` (the cell has no second coal line).
 * Returns the number of entities built.
 */
export function buildMegaFactory(w: World, cols: number, rows: number, x0 = 2, y0 = 2): number {
  let n = 0;
  const B = (k: string, x: number, y: number, r: 0 | 1 | 2 | 3 = 0) => {
    const e = w.build(k, x, y, r);
    if (!e) throw new Error(`mega factory: ${k}@${x},${y}: ${w.checkPlacement(k, x, y, r).reason}`);
    n++;
    return e;
  };
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < cols; col++) {
      const x = x0 + col * 19, y = y0 + row * 7;
      addDeposit(w, 'iron', x, y, 3, 3, 100000);
      addDeposit(w, 'coal', x, y + 3, 3, 3, 100000);
      B('drill', x, y);
      B('drill', x, y + 3);
      B('belt', x + 3, y + 1, 3);
      B('belt', x + 3, y, 0);
      B('belt', x + 4, y, 0);
      B('belt', x + 3, y + 4, 0);
      B('belt', x + 4, y + 4, 3);
      B('belt', x + 4, y + 3, 3);
      B('belt', x + 4, y + 2, 0);
      B('furnace', x + 5, y);
      B('belt', x + 7, y + 1, 3);
      B('belt', x + 7, y, 0);
      B('belt', x + 8, y, 0);
      const p = B('press', x + 9, y);
      w.setRecipe(p, 'press_iron_plate');
      for (let k = 11; k <= 15; k++) B('belt', x + k, y + 1, 0);
      B('terminal', x + 16, y);
    }
  return n;
}

/** Top up every press firebox with coal; returns the coal added (for conservation checks). */
export function fuelPresses(w: World): number {
  let added = 0;
  for (const [e, c] of w.crafters.entries()) {
    if (w.tf.get(e)!.kind !== 'press') continue;
    const n = 5 - c.fuelCount;
    if (n > 0) {
      c.fuelItem = 'coal';
      c.fuelCount = 5;
      added += n;
    }
  }
  return added;
}
