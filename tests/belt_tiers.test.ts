import { describe, expect, it } from 'vitest';
import { beltAccept } from '../src/sim/transfer';
import { BELT_SPACING, TICK_RATE } from '../src/sim/constants';
import { BUILDING } from '../src/data/buildings';
import { History } from '../src/sim/commands';
import { beltLine, census, conservationErrors, flatWorld, must, run } from './helpers';

function throughput(kind: string): number {
  const w = flatWorld();
  const belts = beltLine(w, 2, 10, 12, 0);
  for (const b of belts) must(w.setBeltKind(b, kind) || kind === 'belt' ? b : null);
  must(w.build('terminal', 14, 9, 0));
  const first = w.belts.get(belts[0])!;
  const feed = (ticks: number) => {
    for (let t = 0; t < ticks; t++) {
      beltAccept(first, 'iron_plate', 0, 0, false);
      run(w, 1);
    }
  };
  feed(TICK_RATE * 20);
  const before = w.stats.soldTotal.iron_plate ?? 0;
  feed(TICK_RATE * 30);
  return ((w.stats.soldTotal.iron_plate ?? 0) - before) / 30;
}

describe('belt tiers', () => {
  for (const kind of ['belt', 'belt_fast', 'belt_express'])
    it(`${kind} carries speed / spacing items per second`, () => {
      const expected = BUILDING[kind].belt!.speed / BELT_SPACING;
      const rate = throughput(kind);
      expect(rate).toBeGreaterThan(expected * 0.97);
      expect(rate).toBeLessThanOrEqual(expected * 1.01);
    });

  it('upgrading in place keeps items, charges the difference, and undo refunds it', () => {
    const w = flatWorld(48, 'career');
    w.credits = 10000;
    w.research.done.add('fast_belts');
    const belts = beltLine(w, 2, 10, 8, 0);
    const first = w.belts.get(belts[0])!;
    for (let t = 0; t < 600; t++) {
      beltAccept(first, 'coal', 0, 0, false);
      run(w, 1);
    }
    const before = census(w);
    const credits = w.credits;
    const h = new History(w);
    h.begin();
    for (const b of belts) expect(h.setBeltKind(b, 'belt_fast')).toBe(true);
    h.end();
    expect(w.credits).toBe(credits - 8 * (BUILDING.belt_fast.cost - BUILDING.belt.cost));
    expect(census(w)).toEqual(before);
    expect(w.belts.get(belts[3])!.speed).toBe(BUILDING.belt_fast.belt!.speed);
    h.undo();
    expect(w.credits).toBe(credits);
    expect(w.tf.get(belts[3])!.kind).toBe('belt');
    expect(w.belts.get(belts[3])!.speed).toBe(BUILDING.belt.belt!.speed);
    expect(census(w)).toEqual(before);
  });

  it('mixed tiers hand items across without loss', () => {
    const w = flatWorld();
    const belts = beltLine(w, 2, 10, 12, 0);
    belts.slice(4, 8).forEach((b) => w.setBeltKind(b, 'belt_express'));
    must(w.build('terminal', 14, 9, 0));
    const first = w.belts.get(belts[0])!;
    let injected = 0;
    for (let t = 0; t < TICK_RATE * 30; t++) {
      if (beltAccept(first, 'iron_plate', 0, 0, false)) injected++;
      run(w, 1);
    }
    expect(conservationErrors(w, { iron_plate: injected })).toEqual([]);
    // the slow tail limits the line to the standard rate
    expect((w.stats.soldTotal.iron_plate ?? 0) / 30).toBeLessThan(7.6);
  });

  it('locked tiers cannot be swapped to in career', () => {
    const w = flatWorld(32, 'career');
    const [b] = beltLine(w, 2, 2, 1, 0);
    expect(w.beltSwapBlocked(b, 'belt_express')).toMatch(/Requires research/);
  });
});
