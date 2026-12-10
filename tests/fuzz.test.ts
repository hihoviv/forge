import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { BUILDINGS } from '../src/data/buildings';
import { History } from '../src/sim/commands';
import { tickWorld } from '../src/sim/simulation';
import { deserializeWorld, serializeWorld } from '../src/sim/serialize';
import { addDeposit, census, conservationErrors, flatWorld } from './helpers';
import type { Dir } from '../src/core/types';
import { H_WATER } from '../src/sim/constants';

/**
 * Random construction fuzz: build / demolish / rotate / recipe / undo / redo while the factory runs.
 * Invariants: no exceptions, exact item conservation, grid ↔ transforms consistent, save/load preserves state.
 */
describe('fuzz', () => {
  for (const seed of [1, 2, 3]) {
    it(`random construction keeps the world consistent (seed ${seed})`, () => {
      const rng = new Rng(seed * 9973);
      const w = flatWorld(40, 'sandbox');
      for (const r of ['logistics', 'electrification', 'assembly', 'fluid_handling', 'petrochemistry', 'process_control', 'fast_belts', 'express_belts']) w.research.done.add(r);
      addDeposit(w, 'iron', 2, 2, 8, 8, 5000);
      addDeposit(w, 'coal', 12, 2, 8, 8, 5000);
      addDeposit(w, 'copper', 2, 12, 8, 8, 5000);
      addDeposit(w, 'stone', 12, 12, 6, 6, 5000);
      for (let y = 30; y < 40; y++) for (let x = 0; x < 6; x++) w.terrain.height[w.idx(x, y)] = H_WATER;
      const h = new History(w);
      const kinds = BUILDINGS.filter((b) => b.id !== 'terminal').map((b) => b.id);
      const weighted = [...kinds, 'belt', 'belt', 'belt', 'belt', 'belt', 'belt', 'drill', 'furnace', 'pipe', 'pipe'];
      for (let step = 0; step < 1500; step++) {
        const roll = rng.next();
        const x = rng.int(0, 39), y = rng.int(0, 39), d = rng.int(0, 3) as Dir;
        if (roll < 0.55) h.build(rng.pick(weighted), x, y, d);
        else if (roll < 0.65) {
          const e = w.entityAt(x, y);
          if (e) h.demolish(e);
        } else if (roll < 0.72) {
          const e = w.entityAt(x, y);
          if (e) h.rotate(e, d);
        } else if (roll < 0.76) {
          const e = w.entityAt(x, y);
          if (e && w.crafters.has(e)) {
            const ids = ['smelt_iron', 'smelt_copper', 'press_iron_plate', 'asm_gear', 'mix_concrete', 'refine_plastic'];
            h.setRecipe(e, rng.pick(ids));
          }
        } else if (roll < 0.8) h.undo();
        else if (roll < 0.83) h.redo();
        for (let t = 0; t < 10; t++) tickWorld(w);
        if (step % 250 === 0) {
          // grid and transforms agree
          for (const [e, t] of w.tf.entries())
            for (let dy = 0; dy < t.h; dy++) for (let dx = 0; dx < t.w; dx++) expect(w.entityAt(t.x + dx, t.y + dy)).toBe(e);
          for (let i = 0; i < w.grid.length; i++) if (w.grid[i]) expect(w.tf.has(w.grid[i])).toBe(true);
        }
      }
      for (let t = 0; t < 600; t++) tickWorld(w);
      expect(conservationErrors(w)).toEqual([]);
      expect(w.tf.size).toBeGreaterThan(20);
      // a save/load round trip of the messy world keeps every item
      const w2 = deserializeWorld(JSON.parse(JSON.stringify(serializeWorld(w, 'fuzz'))), w.terrain);
      expect(census(w2)).toEqual(census(w));
      for (let t = 0; t < 300; t++) {
        tickWorld(w);
        tickWorld(w2);
      }
      expect(census(w2)).toEqual(census(w));
    }, 60_000);
  }
});
