import { describe, expect, it } from 'vitest';
import { beltAccept } from '../src/sim/transfer';
import { BELT_SPACING, TICK_RATE } from '../src/sim/constants';
import { beltLine, flatWorld, must, run } from './helpers';

describe('conveyor belts', () => {
  it('saturated belt delivers speed/spacing items per second into a terminal', () => {
    const w = flatWorld();
    const belts = beltLine(w, 2, 10, 12, 0);
    must(w.build('terminal', 14, 9, 0));
    const first = w.belts.get(belts[0])!;
    let injected = 0;
    // a perfect source: keep the head of the line full
    for (let t = 0; t < TICK_RATE * 40; t++) {
      if (beltAccept(first, 'iron_plate', 0, 0, false)) injected++;
      run(w, 1);
    }
    const sold = w.stats.soldTotal['iron_plate'] ?? 0;
    // measure steady-state over the last 30 s
    const before = sold;
    for (let t = 0; t < TICK_RATE * 30; t++) {
      beltAccept(first, 'iron_plate', 0, 0, false);
      run(w, 1);
    }
    const rate = ((w.stats.soldTotal['iron_plate'] ?? 0) - before) / 30;
    const expected = 1.875 / BELT_SPACING;
    expect(rate).toBeGreaterThan(expected * 0.97);
    expect(rate).toBeLessThanOrEqual(expected * 1.01);
    expect(injected).toBeGreaterThan(0);
  });

  it('items never overlap and a blocked belt compresses without loss', () => {
    const w = flatWorld();
    const belts = beltLine(w, 2, 5, 6, 0); // ends in the open: blocked
    const first = w.belts.get(belts[0])!;
    let injected = 0;
    for (let t = 0; t < 1200; t++) {
      if (beltAccept(first, 'coal', 0, 0, false)) injected++;
      run(w, 1);
    }
    let total = 0;
    for (const e of belts) {
      const b = w.belts.get(e)!;
      total += b.items.length;
      for (let i = 1; i < b.pos.length; i++) expect(b.pos[i - 1] - b.pos[i]).toBeGreaterThanOrEqual(BELT_SPACING - 1e-9);
    }
    // spacing across tile seams
    for (let k = 0; k + 1 < belts.length; k++) {
      const a = w.belts.get(belts[k])!, n = w.belts.get(belts[k + 1])!;
      if (a.pos.length && n.pos.length) expect(1 - a.pos[0] + n.pos[n.pos.length - 1]).toBeGreaterThanOrEqual(BELT_SPACING - 1e-9);
    }
    expect(total).toBe(injected);
    expect(total).toBe(6 * 4 + 1); // 4 per tile plus one sitting at the open entry edge
  });

  it('turns corners and side-loads onto another belt', () => {
    const w = flatWorld();
    // main line going east, a feeder coming south into its side
    const main = beltLine(w, 2, 10, 8, 0);
    const feeder = beltLine(w, 5, 6, 4, 1); // ends at (5,9) pointing into (5,10)
    must(w.build('terminal', 10, 9, 0));
    run(w, 1);
    const fb = w.belts.get(feeder[0])!;
    const mb = w.belts.get(main[0])!;
    let a = 0, b = 0;
    for (let t = 0; t < 600; t++) {
      if (beltAccept(fb, 'iron_ore', 1, 0, false)) a++;
      if (t % 4 === 0 && beltAccept(mb, 'coal', 0, 0, false)) b++;
      run(w, 1);
    }
    run(w, 600);
    expect(w.stats.soldTotal['iron_ore']).toBe(a);
    expect(w.stats.soldTotal['coal']).toBe(b);
    // a lone side feed makes a curve
    const w2 = flatWorld();
    beltLine(w2, 2, 2, 3, 0);
    const down = must(w2.build('belt', 5, 2, 1));
    run(w2, 1);
    expect(w2.belts.get(down)!.shape).toBe('right');
  });

  it('head-on belts do not exchange items', () => {
    const w = flatWorld();
    const a = must(w.build('belt', 5, 5, 0));
    must(w.build('belt', 6, 5, 2));
    const ba = w.belts.get(a)!;
    beltAccept(ba, 'stone', 0, 0, false);
    run(w, 300);
    expect(ba.items.length).toBe(1);
    expect(ba.pos[0]).toBe(1);
  });
});
