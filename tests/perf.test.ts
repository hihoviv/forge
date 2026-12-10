import { describe, expect, it } from 'vitest';
import { tickWorld } from '../src/sim/simulation';
import { buildMegaFactory, fuelPresses } from './factory';
import { conservationErrors, flatWorld } from './helpers';

describe('performance', () => {
  it('a 200-cell factory (~3,000 entities) ticks well inside the 60 Hz budget', () => {
    const w = flatWorld(256, 'sandbox');
    const n = buildMegaFactory(w, 13, 16);
    // warm up until the lines are saturated
    let coal = 0;
    for (let i = 0; i < 60 * 40; i++) {
      if (i % 600 === 0) coal += fuelPresses(w);
      tickWorld(w);
    }
    coal += fuelPresses(w);
    const ticks = 600;
    const t0 = performance.now();
    for (let i = 0; i < ticks; i++) tickWorld(w);
    const ms = (performance.now() - t0) / ticks;
    const items = [...w.belts.values()].reduce((a, b) => a + b.items.length, 0);
    console.log(`[perf] ${n} entities, ${w.belts.size} belts, ${items} items on belts: ${ms.toFixed(3)} ms/tick (${(16.67 / ms).toFixed(0)}× real-time headroom)`);
    expect(w.stats.producedTotal.iron_plate).toBeGreaterThan(1000);
    expect(conservationErrors(w, { coal })).toEqual([]);
    // 10× game speed needs 10 ticks per 16.7 ms frame
    expect(ms).toBeLessThan(1.5);
  });
});
