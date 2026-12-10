import { describe, expect, it } from 'vitest';
import { RESEARCH_BY_ID } from '../src/data/research';
import { deserializeWorld, serializeWorld } from '../src/sim/serialize';
import { MARKET_FLOOR } from '../src/sim/world';
import { addDeposit, beltLine, conservationErrors, flatWorld, must, run } from './helpers';

describe('research', () => {
  it('locks buildings and recipes in career mode until researched', () => {
    const w = flatWorld(48, 'career');
    w.credits = 1e6;
    expect(w.checkPlacement('splitter', 5, 5, 0).reason).toMatch(/Requires research/);
    expect(w.isRecipeUnlocked('smelt_steel')).toBe(false);
    const sandbox = flatWorld(48, 'sandbox');
    expect(sandbox.checkPlacement('splitter', 5, 5, 0).ok).toBe(true);
  });

  it('a project costs credits, consumes delivered samples, and unlocks on completion', () => {
    const w = flatWorld(48, 'career');
    w.credits = 10000;
    const lab = must(w.build('lab', 20, 10, 0));
    expect(w.canStartResearch('electrification')).toMatch(/Requires Belt Logistics/);
    expect(w.startResearch('logistics')).toBe(true);
    expect(w.credits).toBe(10000 - 1200 - 1500);
    beltLine(w, 10, 10, 10, 0);
    const b0 = w.belts.get(w.entityAt(10, 10))!;
    let injected = 0;
    for (let i = 0; i < 60 * 30; i++) {
      if (injected < 40 && (!b0.items.length || b0.pos[b0.pos.length - 1] >= 0.25)) {
        b0.items.push('iron_plate');
        b0.pos.push(0);
        injected++;
      }
      run(w, 1);
    }
    expect(w.research.done.has('logistics')).toBe(true);
    expect(w.research.active).toBeNull();
    expect(w.checkPlacement('splitter', 5, 5, 0).ok).toBe(true);
    // the lab took exactly 30 samples; 10 plates are left backed up on the belt
    expect(w.stats.consumedTotal.iron_plate).toBe(RESEARCH_BY_ID.logistics.samples.iron_plate);
    expect(w.contents(lab)).toEqual({});
    expect(conservationErrors(w, { iron_plate: injected })).toEqual([]);
  });

  it('cancelling refunds credits', () => {
    const w = flatWorld(48, 'career');
    w.credits = 5000;
    w.startResearch('masonry');
    w.cancelResearch();
    expect(w.credits).toBe(5000);
    expect(w.research.active).toBeNull();
  });

  it('drill bits research makes drills 25% faster', () => {
    const mk = (bits: boolean) => {
      const w = flatWorld(48, 'sandbox');
      if (bits) w.research.done.add('drill_bits');
      addDeposit(w, 'iron', 5, 5, 3, 3, 1000);
      must(w.build('drill', 5, 5, 0));
      beltLine(w, 8, 6, 3, 0);
      must(w.build('terminal', 11, 5, 0));
      run(w, 60 * 120);
      return w.stats.producedTotal.iron_ore ?? 0;
    };
    const base = mk(false), fast = mk(true);
    expect(base).toBe(60);
    expect(fast).toBe(75);
  });

  it('research state survives save/load', () => {
    const w = flatWorld(48, 'career');
    w.credits = 10000;
    w.research.done.add('logistics');
    w.startResearch('electrification');
    w.research.delivered.copper_wire = 12;
    const w2 = deserializeWorld(JSON.parse(JSON.stringify(serializeWorld(w, 's'))), w.terrain);
    expect([...w2.research.done]).toEqual(['logistics']);
    expect(w2.research.active).toBe('electrification');
    expect(w2.research.delivered.copper_wire).toBe(12);
  });
});

describe('market', () => {
  it('selling depresses an item price and it recovers over time', () => {
    const w = flatWorld(48, 'career');
    const base = w.itemPrice('iron_plate');
    for (let i = 0; i < 500; i++) w.marketSold('iron_plate');
    const low = w.itemPrice('iron_plate');
    expect(low).toBeLessThan(base * 0.85);
    expect(low).toBeGreaterThanOrEqual(base * MARKET_FLOOR);
    expect(w.itemPrice('copper_plate')).toBe(8);
    run(w, 60 * 300);
    expect(w.itemPrice('iron_plate')).toBeGreaterThan(base * 0.95);
  });

  it('revenue equals the sum of prices at the moment of each sale', () => {
    const w = flatWorld(48, 'career');
    w.credits = 1e5;
    const t = must(w.build('terminal', 20, 10, 0));
    beltLine(w, 10, 11, 10, 0);
    w.credits = 0;
    const b0 = w.belts.get(w.entityAt(10, 11))!;
    let expected = 0;
    for (let i = 0; i < 60 * 60; i++) {
      if (!b0.items.length || b0.pos[b0.pos.length - 1] >= 0.25) {
        b0.items.push('iron_gear');
        b0.pos.push(0);
      }
      const before = w.sellers.get(t)!.sold.iron_gear ?? 0;
      const price = w.itemPrice('iron_gear');
      run(w, 1);
      const after = w.sellers.get(t)!.sold.iron_gear ?? 0;
      expected += (after - before) * price;
    }
    // (credits also include milestone rewards, so compare sales revenue)
    expect(w.stats.revenueTotal).toBeCloseTo(expected, 6);
  });
});
