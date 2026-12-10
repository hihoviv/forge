import { describe, expect, it } from 'vitest';
import { acceptItem } from '../src/sim/transfer';
import { TICK_RATE } from '../src/sim/constants';
import { RECIPE } from '../src/data/recipes';
import { BUILDING } from '../src/data/buildings';
import { ITEM } from '../src/data/items';
import { addDeposit, beltLine, conservationErrors, flatWorld, must, run } from './helpers';

function feed(w: ReturnType<typeof flatWorld>, e: number, item: string, injected: Record<string, number>): void {
  while (acceptItem(w, e, item, false)) injected[item] = (injected[item] ?? 0) + 1;
}

describe('production ratios', () => {
  it('furnace smelts iron at exactly 1 ingot per 3.2 s while fuelled', () => {
    const w = flatWorld();
    const f = must(w.build('furnace', 10, 10, 0));
    const inj: Record<string, number> = {};
    const c = w.crafters.get(f)!;
    for (let s = 0; s < 64 * TICK_RATE; s++) {
      feed(w, f, 'iron_ore', inj);
      feed(w, f, 'coal', inj);
      // drain output so the machine never blocks
      if (c.outputs['iron_ingot']) {
        w.stats.consumed('iron_ingot', c.outputs['iron_ingot']);
        delete c.outputs['iron_ingot'];
      }
      run(w, 1);
    }
    expect(c.recipe).toBe('smelt_iron');
    const made = w.stats.producedTotal['iron_ingot'];
    expect(made).toBeGreaterThanOrEqual(19);
    expect(made).toBeLessThanOrEqual(20);
    expect(conservationErrors(w, inj)).toEqual([]);
  });

  it('burns fuel according to power draw and fuel value', () => {
    const w = flatWorld();
    const f = must(w.build('furnace', 10, 10, 0));
    const inj: Record<string, number> = {};
    const seconds = 200;
    const c = w.crafters.get(f)!;
    for (let s = 0; s < seconds * TICK_RATE; s++) {
      feed(w, f, 'iron_ore', inj);
      feed(w, f, 'coal', inj);
      if (c.outputs['iron_ingot']) {
        w.stats.consumed('iron_ingot', c.outputs['iron_ingot']);
        delete c.outputs['iron_ingot'];
      }
      run(w, 1);
    }
    const joules = BUILDING.furnace.crafter!.powerKW * 1000 * seconds;
    const expected = joules / ITEM.coal.fuel!;
    const burned = w.stats.consumedTotal['coal'];
    expect(Math.abs(burned - expected)).toBeLessThanOrEqual(1.01);
  });

  it('machine stops without fuel and reports why', () => {
    const w = flatWorld();
    const f = must(w.build('furnace', 10, 10, 0));
    acceptItem(w, f, 'iron_ore', false);
    run(w, 30);
    expect(w.crafters.get(f)!.status).toBe('no_fuel');
    expect(w.stats.producedTotal['iron_ingot'] ?? 0).toBe(0);
  });

  it('machine blocks when its output buffer is full', () => {
    const w = flatWorld();
    const p = must(w.build('press', 10, 10, 0));
    w.setRecipe(p, 'press_iron_plate');
    const inj: Record<string, number> = {};
    for (let s = 0; s < 60 * TICK_RATE; s++) {
      feed(w, p, 'iron_ingot', inj);
      feed(w, p, 'coal', inj);
      run(w, 1);
    }
    const c = w.crafters.get(p)!;
    expect(c.status).toBe('blocked');
    expect(c.outputs['iron_plate']).toBe(BUILDING.press.crafter!.outCap);
    expect(conservationErrors(w, inj)).toEqual([]);
  });

  it('press consumes inputs in recipe ratio (2 plates → 1 gear)', () => {
    const w = flatWorld();
    const p = must(w.build('press', 10, 10, 0));
    w.setRecipe(p, 'press_gear');
    const inj: Record<string, number> = {};
    const c = w.crafters.get(p)!;
    for (let s = 0; s < 50 * TICK_RATE; s++) {
      feed(w, p, 'iron_plate', inj);
      feed(w, p, 'coal', inj);
      if (c.outputs['iron_gear']) {
        w.stats.consumed('iron_gear', c.outputs['iron_gear']);
        delete c.outputs['iron_gear'];
      }
      run(w, 1);
    }
    const gears = w.stats.producedTotal['iron_gear'];
    expect(gears).toBe(Math.floor(50 / RECIPE.press_gear.time));
    // plates consumed = 2 × gears started (the in-progress craft has already taken its plates)
    const consumed = w.stats.consumedTotal['iron_plate'];
    expect(consumed === gears * 2 || consumed === (gears + 1) * 2).toBe(true);
  });

  it('drill mines at 0.5/s, depletes the deposit, and reports exhaustion', () => {
    const w = flatWorld();
    addDeposit(w, 'iron', 5, 5, 3, 3, 4); // 36 units total
    const d = must(w.build('drill', 5, 5, 0));
    beltLine(w, 8, 6, 4, 0);
    must(w.build('terminal', 12, 5, 0));
    run(w, 30 * TICK_RATE);
    expect(w.stats.producedTotal['iron_ore']).toBe(15);
    run(w, 60 * TICK_RATE);
    expect(w.stats.producedTotal['iron_ore']).toBe(36);
    expect(w.drills.get(d)!.status).toBe('depleted');
    expect(w.stats.soldTotal['iron_ore']).toBe(36);
  });
});

describe('inventory conservation', () => {
  it('a complete mine → smelt → press → ship factory never creates or destroys items', () => {
    const w = flatWorld(64);
    const inj: Record<string, number> = {};
    addDeposit(w, 'iron', 2, 10, 3, 3, 5000);
    addDeposit(w, 'coal', 2, 20, 3, 3, 5000);
    must(w.build('drill', 2, 10, 0)); // out port (4,11) → (5,11)
    must(w.build('drill', 2, 20, 0)); // out port (4,21) → (5,21)
    // iron belt east to furnace back port at (10,10)
    beltLine(w, 5, 11, 2, 0);
    beltLine(w, 7, 11, 1, 3); // (7,11) north → (7,10)
    beltLine(w, 7, 10, 3, 0); // (7..9,10) east into furnace (10,10) back port
    // coal: north along x=6 then east into the furnace lower back port (10,12)
    beltLine(w, 5, 21, 1, 0);
    beltLine(w, 6, 21, 9, 3); // (6,21)..(6,13) north
    beltLine(w, 6, 12, 4, 0); // (6..9,12) east → (10,12)
    const furnace = must(w.build('furnace', 10, 10, 0)); // 2x3: x10-11, y10-12; out (11,11)→(12,11)
    beltLine(w, 12, 11, 2, 0); // into press back port? press at (14,10): ports (14,10) & (14,12)
    beltLine(w, 14, 11, 0, 0);
    // route ingots: (12,11),(13,11) east → (14,11) is press middle (not a port) — so go up a lane
    w.demolish(w.entityAt(13, 11));
    must(w.build('belt', 13, 11, 3)); // north to (13,10)
    must(w.build('belt', 13, 10, 0)); // east into press port (14,10)
    const press = must(w.build('press', 14, 10, 0));
    w.setRecipe(press, 'press_iron_plate');
    // coal for the press: an arm takes coal from a storage silo fed by hand
    const silo = must(w.build('storage', 14, 14, 0));
    for (let i = 0; i < 40; i++) {
      w.storages.get(silo)!.items.coal = (w.storages.get(silo)!.items.coal ?? 0) + 1;
      inj.coal = (inj.coal ?? 0) + 1;
    }
    must(w.build('inserter', 14, 13, 3)); // picks (14,14) silo, drops (14,12) press
    beltLine(w, 16, 11, 3, 0); // press out (15,11)→(16,11)
    must(w.build('terminal', 19, 10, 0));
    run(w, 180 * TICK_RATE);
    expect(conservationErrors(w, inj)).toEqual([]);
    expect(w.stats.producedTotal['iron_ingot']).toBeGreaterThan(20);
    expect(w.stats.soldTotal['iron_plate']).toBeGreaterThan(10);
    expect(w.crafters.get(furnace)!.crafted).toBe(w.stats.producedTotal['iron_ingot']);
    // demolishing accounts the contents as destroyed
    w.demolish(furnace);
    expect(conservationErrors(w, inj)).toEqual([]);
  });

  it('switching recipe keeps unused ingredients', () => {
    const w = flatWorld();
    const p = must(w.build('press', 10, 10, 0));
    w.setRecipe(p, 'press_gear');
    const inj: Record<string, number> = {};
    feed(w, p, 'iron_plate', inj);
    feed(w, p, 'coal', inj);
    run(w, 10);
    w.setRecipe(p, 'press_wire');
    expect(conservationErrors(w, inj)).toEqual([]);
  });
});
