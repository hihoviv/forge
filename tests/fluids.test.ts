import { describe, expect, it } from 'vitest';
import { BUILDING } from '../src/data/buildings';
import { RECIPE } from '../src/data/recipes';
import { netFor } from '../src/sim/systems/fluids';
import { H_WATER } from '../src/sim/constants';
import { generateTerrain } from '../src/sim/worldgen';
import { World } from '../src/sim/world';
import { deserializeWorld, serializeWorld } from '../src/sim/serialize';
import { census, conservationErrors, flatWorld, must, run } from './helpers';
import type { World as W } from '../src/sim/world';

/** a lake along x < 4 */
function lakeWorld(size = 48): W {
  const w = flatWorld(size, 'sandbox');
  for (let y = 0; y < size; y++) for (let x = 0; x < 4; x++) w.terrain.height[w.idx(x, y)] = H_WATER;
  return w;
}

function addOil(w: W, x: number, y: number, amount: number): void {
  for (let dy = 0; dy < 2; dy++)
    for (let dx = 0; dx < 2; dx++) {
      const i = w.idx(x + dx, y + dy);
      w.terrain.resource[i] = 9;
      w.terrain.amount[i] = amount;
    }
}

function powered(w: W, x: number, y: number): void {
  const g = must(w.build('generator', x, y, 0));
  Object.assign(w.generators.get(g)!, { fuelItem: 'coal', fuelCount: 50 });
  must(w.build('pole', x + 2, y + 1, 0));
}

describe('fluids', () => {
  it('a pump fills its network at its rated speed and stops when full', () => {
    const w = lakeWorld();
    const p = must(w.build('pump', 4, 10, 0));
    for (let x = 5; x < 10; x++) must(w.build('pipe', x, 10, 0));
    run(w, 60 * 25);
    const net = netFor(w, p)!;
    expect(net.fluid).toBe('water');
    expect(net.cap).toBe(100 + 5 * 100);
    expect(net.amount).toBe(net.cap); // 30/s × 25 s > 600
    expect(w.fluids.get(p)!.status).toBe('full');
    expect(conservationErrors(w)).toEqual([]);
    // rate: a fresh network fills at exactly 30 units/s
    const w2 = lakeWorld();
    const p2 = must(w2.build('pump', 4, 10, 0));
    must(w2.build('tank', 5, 10, 0));
    run(w2, 60 * 10);
    expect(netFor(w2, p2)!.amount).toBe(300);
  });

  it('pumps must touch water; pumpjacks must sit on oil', () => {
    const w = lakeWorld();
    expect(w.checkPlacement('pump', 10, 10, 0).reason).toMatch(/touch water/);
    expect(w.checkPlacement('pump', 4, 10, 0).ok).toBe(true);
    expect(w.checkPlacement('pumpjack', 20, 20, 0).reason).toMatch(/oil seep/);
    addOil(w, 20, 20, 100);
    expect(w.checkPlacement('pumpjack', 20, 20, 0).ok).toBe(true);
  });

  it('refuses to connect two networks holding different fluids', () => {
    const w = lakeWorld();
    must(w.build('pump', 4, 10, 0));
    must(w.build('pipe', 5, 10, 0));
    addOil(w, 20, 10, 1000);
    must(w.build('pumpjack', 20, 10, 0));
    must(w.build('pipe', 19, 10, 0));
    run(w, 120);
    for (let x = 6; x < 18; x++) must(w.build('pipe', x, 10, 0));
    // the last tile would join water and crude oil
    expect(w.checkPlacement('pipe', 18, 10, 0).reason).toMatch(/Would mix/);
    // and a pumpjack may not feed a water network
    addOil(w, 6, 12, 100);
    expect(w.checkPlacement('pumpjack', 6, 11, 0).reason).toMatch(/already holds Water|Would mix/);
  });

  it('a pumpjack drains the seep unit for unit and reports depletion', () => {
    const w = lakeWorld();
    addOil(w, 20, 20, 25); // 100 units in 4 tiles
    const j = must(w.build('pumpjack', 20, 20, 0));
    must(w.build('tank', 22, 20, 0));
    run(w, 60 * 20);
    expect(w.fluids.get(j)!.produced).toBe(100);
    expect(w.fluids.get(j)!.status).toBe('depleted');
    expect(netFor(w, j)!.amount).toBe(100);
    expect(conservationErrors(w)).toEqual([]);
  });

  it('a refinery turns crude oil + coal into plastic and conserves everything', () => {
    const w = lakeWorld(64);
    addOil(w, 10, 20, 100000);
    must(w.build('pumpjack', 10, 20, 0));
    for (let x = 12; x < 15; x++) must(w.build('pipe', x, 21, 0));
    const r = must(w.build('refinery', 15, 20, 0));
    w.setRecipe(r, 'refine_plastic');
    powered(w, 15, 24);
    const c = w.crafters.get(r)!;
    c.inputs.coal = 10;
    run(w, 60 * 40);
    expect(w.stats.producedTotal.plastic).toBeGreaterThanOrEqual(10);
    expect(w.stats.consumedTotal.crude_oil).toBe(40 * (w.stats.producedTotal.plastic / 2 + (c.working ? 1 : 0)));
    expect(conservationErrors(w, { coal: 10 + 50 })).toEqual([]);
  });

  it('demolishing a pipe vents its share; splitting keeps the rest', () => {
    const w = lakeWorld();
    const p = must(w.build('pump', 4, 10, 0));
    const pipes = [];
    for (let x = 5; x < 10; x++) pipes.push(must(w.build('pipe', x, 10, 0)));
    run(w, 60 * 30);
    w.setEnabled(p, false);
    void p;
    run(w, 30);
    const before = census(w).water;
    expect(before).toBe(600);
    w.demolish(pipes[2]); // splits 2 pipes + pump from 2 pipes
    run(w, 1);
    expect(w.stats.destroyedTotal.water).toBe(100);
    expect(census(w).water).toBe(500);
    expect(w.fluidNet.networks.length).toBe(2);
    expect(conservationErrors(w)).toEqual([]);
  });

  it('abandoning a refinery craft returns its fluid', () => {
    const w = lakeWorld(64);
    const p = must(w.build('pump', 4, 21, 0));
    for (let x = 5; x < 15; x++) must(w.build('pipe', x, 21, 0));
    const r = must(w.build('refinery', 15, 20, 0));
    w.setRecipe(r, 'mix_concrete');
    powered(w, 15, 24);
    Object.assign(w.crafters.get(r)!.inputs, { stone: 2, sand: 1 });
    run(w, 60 * 2);
    expect(w.crafters.get(r)!.working).toBe(true);
    w.setEnabled(p, false);
    w.setRecipe(r, null);
    run(w, 1);
    expect(conservationErrors(w, { stone: 2, sand: 1, coal: 50 })).toEqual([]);
    void RECIPE;
  });

  it('fluid survives save/load', () => {
    const w = new World(generateTerrain(4242, 128), 'sandbox');
    // find a straight 4-tile shoreline run: land tile with water to its west
    let sx = -1, sy = -1;
    for (let y = 2; y < 120 && sx < 0; y++)
      for (let x = 2; x < 120; x++) {
        if (!w.isWater(x - 1, y) || w.checkPlacement('pump', x, y, 0).ok === false) continue;
        if ([1, 2, 3].every((k) => w.checkPlacement('pipe', x + k, y, 0).ok)) {
          sx = x;
          sy = y;
          break;
        }
      }
    expect(sx).toBeGreaterThan(0);
    w.explored.fill(1);
    const p = must(w.build('pump', sx, sy, 0));
    for (let k = 1; k <= 3; k++) must(w.build('pipe', sx + k, sy, 0));
    run(w, 60 * 5);
    const amount = netFor(w, p)!.amount;
    expect(amount).toBeGreaterThan(0);
    const w2 = deserializeWorld(JSON.parse(JSON.stringify(serializeWorld(w, 't'))));
    expect(census(w2).water).toBe(amount);
    expect(BUILDING.pump.fluid!.rate).toBe(30);
  });
});
