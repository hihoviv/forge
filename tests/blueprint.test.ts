import { describe, expect, it } from 'vitest';
import { History } from '../src/sim/commands';
import { blueprintPlacements, captureBlueprint, pasteBlueprint, rotateBlueprint, type Blueprint } from '../src/sim/blueprint';
import { buildMegaFactory, fuelPresses } from './factory';
import { addDeposit, conservationErrors, flatWorld, run } from './helpers';
import type { World } from '../src/sim/world';

function runFuelled(w: World, ticks: number): number {
  let coal = 0;
  for (let i = 0; i < ticks; i += 600) {
    coal += fuelPresses(w);
    run(w, Math.min(600, ticks - i));
  }
  return coal;
}

/** put iron/coal under the pasted drills (first drill = iron, second = coal, as built) */
function seed(w: World, bp: Blueprint, ox: number, oy: number): void {
  const drills = blueprintPlacements(bp, ox, oy).filter((p) => p.kind === 'drill');
  addDeposit(w, 'iron', drills[0].wx, drills[0].wy, 3, 3, 100000);
  addDeposit(w, 'coal', drills[1].wx, drills[1].wy, 3, 3, 100000);
}

describe('blueprints', () => {
  it('copies a production cell with its recipes and pastes a working duplicate', () => {
    const w = flatWorld(96, 'sandbox');
    buildMegaFactory(w, 1, 1, 2, 2);
    const bp = captureBlueprint(w, 0, 0, 30, 10)!;
    expect(bp.items.length).toBe(w.tf.size);
    expect(bp.items.find((i) => i.kind === 'press')!.recipe).toBe('press_iron_plate');
    seed(w, bp, 2, 30);
    const h = new History(w);
    const res = pasteBlueprint(w, h, bp, 2, 30);
    expect(res).toMatchObject({ placed: bp.items.length, skipped: 0 });
    const coal = runFuelled(w, 60 * 120);
    // both cells ship plates: twice a single cell's output, within a few items
    const single = flatWorld(96, 'sandbox');
    buildMegaFactory(single, 1, 1, 2, 2);
    runFuelled(single, 60 * 120);
    expect(w.stats.soldTotal.iron_plate).toBeGreaterThanOrEqual(2 * single.stats.soldTotal.iron_plate - 4);
    expect(conservationErrors(w, { coal })).toEqual([]);
    // one undo removes the whole paste
    const n = w.tf.size;
    h.undo();
    expect(w.tf.size).toBe(n - bp.items.length);
  });

  it('a rotated paste still works (every rotation)', () => {
    for (let r = 1; r < 4; r++) {
      const w = flatWorld(96, 'sandbox');
      buildMegaFactory(w, 1, 1, 2, 2);
      let bp = captureBlueprint(w, 0, 0, 30, 10)!;
      for (let k = 0; k < r; k++) bp = rotateBlueprint(bp);
      seed(w, bp, 40, 40);
      const res = pasteBlueprint(w, new History(w), bp, 40, 40);
      expect(res.skipped).toBe(0);
      // demolish the original so only the rotated copy can sell
      for (const [e, t] of [...w.tf.entries()]) if (t.x < 30 && t.y < 10) w.demolish(e);
      runFuelled(w, 60 * 120);
      expect(w.stats.soldTotal.iron_plate ?? 0, `rotation ${r}`).toBeGreaterThan(20);
    }
  });

  it('rotating four times is the identity; blocked tiles are skipped, not overwritten', () => {
    const w = flatWorld(64, 'sandbox');
    buildMegaFactory(w, 1, 1, 2, 2);
    const bp = captureBlueprint(w, 0, 0, 30, 10)!;
    expect(rotateBlueprint(rotateBlueprint(rotateBlueprint(rotateBlueprint(bp))))).toEqual(bp);
    seed(w, bp, 2, 2);
    const res = pasteBlueprint(w, new History(w), bp, 2, 2); // on top of itself
    expect(res.placed).toBe(0);
    expect(res.skipped).toBe(bp.items.length);
  });
});
