import { describe, expect, it } from 'vitest';
import { makePlan } from '../src/sim/planner';
import { RECIPE } from '../src/data/recipes';
import { flatWorld, must, run } from './helpers';

describe('production planner', () => {
  it('matches a real furnace: ingots per minute, ore in, coal burned', () => {
    const w = flatWorld(32, 'sandbox');
    const r = RECIPE.smelt_iron;
    const perMachine = (60 * r.outputs[0].amount) / r.time;
    const plan = makePlan(w, 'iron_ingot', perMachine);
    const step = plan.steps[0];
    expect(step.machine).toBe('furnace');
    expect(step.machines).toBeCloseTo(1, 6);
    expect(plan.raw.iron_ore).toBeCloseTo(perMachine * (r.inputs[0].amount / r.outputs[0].amount), 6);

    // run one furnace flat out for 10 minutes and compare
    const f = must(w.build('furnace', 10, 10, 0));
    w.setRecipe(f, 'smelt_iron');
    const c = w.crafters.get(f)!;
    let coalIn = 0;
    for (let s = 0; s < 600; s++) {
      c.inputs.iron_ore = 30;
      if (c.fuelCount < 3) {
        coalIn += 5 - c.fuelCount;
        c.fuelItem = 'coal';
        c.fuelCount = 5;
      }
      c.outputs = {};
      run(w, 60);
    }
    const made = w.stats.producedTotal.iron_ingot ?? 0;
    expect(made / 10).toBeGreaterThan(perMachine * 0.97);
    expect(made / 10).toBeLessThanOrEqual(perMachine * 1.01);
    const burned = w.stats.consumedTotal.coal ?? 0;
    expect(burned / 10).toBeGreaterThan(plan.fuel * 0.9);
    expect(burned / 10).toBeLessThan(plan.fuel * 1.1);
    void coalIn;
  });

  it('expands a deep chain into raw ores, drills, fuel and power', () => {
    const w = flatWorld(32, 'sandbox');
    const plan = makePlan(w, 'circuit', 10);
    const items = plan.steps.map((s) => s.item);
    expect(items[0]).toBe('circuit');
    expect(items).toContain('copper_ingot');
    expect(plan.powerKW).toBeGreaterThan(0); // assemblers are electric
    expect(plan.fuel).toBeGreaterThan(0); // furnaces burn coal
    expect(plan.drills.copper_ore).toBeGreaterThan(0);
    expect(plan.fuel / plan.drillRate).toBeGreaterThan(0);
    for (const s of plan.steps) expect(s.machines).toBeGreaterThan(0);
    // doubling the target doubles everything
    const p2 = makePlan(w, 'circuit', 20);
    expect(p2.raw.copper_ore).toBeCloseTo(plan.raw.copper_ore * 2, 6);
    expect(p2.powerKW).toBeCloseTo(plan.powerKW * 2, 6);
  });
});

describe('planner economics', () => {
  it('every product repays its build cost at base prices', async () => {
    const { planEconomics } = await import('../src/sim/planner');
    const { ITEMS } = await import('../src/data/items');
    const w = flatWorld(16, 'career');
    for (const i of ITEMS) {
      if (i.fluid) continue;
      const p = makePlan(w, i.id, 60);
      if (!p.steps.length) continue;
      const e = planEconomics(w, p, i.id, 60);
      expect(e.buildCost, i.id).toBeGreaterThan(0);
      expect(e.payback, i.id).toBeLessThan(120);
    }
  });
});
