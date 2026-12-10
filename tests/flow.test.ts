import { describe, expect, it } from 'vitest';
import { tickWorld } from '../src/sim/simulation';
import { buildMegaFactory, fuelPresses } from './factory';
import { flatWorld } from './helpers';

describe('material flow analytics', () => {
  it('flow edges are measured and agree with per-item consumption rates', () => {
    const w = flatWorld(64, 'sandbox');
    buildMegaFactory(w, 2, 2);
    for (let i = 0; i < 60 * 120; i++) {
      if (i % 600 === 0) fuelPresses(w);
      tickWorld(w);
    }
    const flows = w.stats.flowRates();
    const edge = (a: string, b: string) => flows.find((f) => f.from === a && f.to === b)?.perMin ?? 0;
    expect(edge('@mine', 'iron_ore')).toBeGreaterThan(0);
    expect(edge('iron_ore', 'iron_ingot')).toBeGreaterThan(0);
    expect(edge('iron_ingot', 'iron_plate')).toBeGreaterThan(0);
    expect(edge('coal', '@fuel')).toBeGreaterThan(0);
    expect(edge('iron_plate', '@market')).toBeGreaterThan(0);
    // every unit consumed is attributed to exactly one edge
    for (const item of ['iron_ore', 'coal', 'iron_ingot', 'iron_plate']) {
      const out = flows.filter((f) => f.from === item).reduce((a, f) => a + f.perMin, 0);
      expect(out).toBeCloseTo(w.stats.rate(item, 'cons'), 6);
    }
    // mined edges equal drill production of raw ore
    expect(edge('@mine', 'iron_ore')).toBeCloseTo(w.stats.rate('iron_ore', 'prod'), 6);
  });
});
