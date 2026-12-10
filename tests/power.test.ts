import { describe, expect, it } from 'vitest';
import { serializeWorld, deserializeWorld } from '../src/sim/serialize';
import { flatWorld, must, run, conservationErrors } from './helpers';
import type { World } from '../src/sim/world';

/** keep an assembler supplied with circuit ingredients by direct injection */
function feedCircuit(w: World, e: number): void {
  const c = w.crafters.get(e)!;
  c.inputs.iron_plate = 3;
  c.inputs.copper_wire = 9;
  c.outputs = {};
}

function fuel(w: World, g: number, n: number): void {
  const gen = w.generators.get(g)!;
  gen.fuelItem = 'coal';
  gen.fuelCount = n;
}

describe('electric grid', () => {
  it('wires poles within reach into one network and attaches overlapping machines', () => {
    const w = flatWorld(64);
    const g = must(w.build('generator', 4, 4, 0));
    must(w.build('pole', 7, 5, 0));
    must(w.build('pole', 15, 5, 0)); // 8 tiles away → linked
    must(w.build('pole', 40, 5, 0)); // far → separate network
    const a = must(w.build('assembler', 17, 4, 0));
    w.setRecipe(a, 'asm_circuit');
    run(w, 1);
    expect(w.power.networks.length).toBe(2);
    expect(w.power.netOf.get(g)).toBe(w.power.netOf.get(a));
    expect(w.power.wires.length).toBe(1);
  });

  it('an unpowered assembler reports no_power and makes no progress', () => {
    const w = flatWorld(48);
    const a = must(w.build('assembler', 10, 10, 0));
    w.setRecipe(a, 'asm_circuit');
    feedCircuit(w, a);
    run(w, 300);
    expect(w.crafters.get(a)!.status).toBe('no_power');
    expect(w.crafters.get(a)!.crafted).toBe(0);
  });

  it('powered assembler crafts at recipe speed and the generator burns fuel for exactly the energy drawn', () => {
    const w = flatWorld(48);
    const g = must(w.build('generator', 4, 10, 0));
    must(w.build('pole', 7, 11, 0));
    const a = must(w.build('assembler', 9, 10, 0));
    w.setRecipe(a, 'asm_circuit');
    fuel(w, g, 10);
    const seconds = 120;
    for (let i = 0; i < seconds * 60; i++) {
      feedCircuit(w, a);
      run(w, 1);
    }
    const crafted = w.crafters.get(a)!.crafted;
    // 4 s per circuit, ~1 tick start latency per craft
    expect(crafted).toBeGreaterThanOrEqual(29);
    expect(crafted).toBeLessThanOrEqual(30);
    const gen = w.generators.get(g)!;
    // 150 kW → exactly the energy supplied, 4 MJ per coal
    // energy is drawn only while progressing: supplied = 150 kW × total craft-seconds
    const c = w.crafters.get(a)!;
    const expectedJ = 150_000 * (c.crafted * 4 + c.progress);
    expect(Math.abs(gen.supplied - expectedJ)).toBeLessThan(150_000 / 60 + 1);
    const burned = w.stats.consumedTotal.coal ?? 0;
    expect(burned).toBe(Math.ceil(gen.supplied / 4_000_000 - 1e-9));
  });

  it('brownout: demand above capacity slows every machine proportionally', () => {
    const w = flatWorld(96);
    const g = must(w.build('generator', 2, 2, 0));
    fuel(w, g, 10);
    const asm: number[] = [];
    // 9 assemblers × 150 kW = 1350 kW > 900 kW
    for (let i = 0; i < 9; i++) {
      must(w.build('pole', 5 + i * 4, 3, 0));
      const a = must(w.build('assembler', 4 + i * 4, 5, 0));
      w.setRecipe(a, 'asm_circuit');
      asm.push(a);
    }
    for (let i = 0; i < 60 * 60; i++) {
      for (const a of asm) feedCircuit(w, a);
      if (w.generators.get(g)!.fuelCount < 5) fuel(w, g, 10);
      run(w, 1);
    }
    const n = w.power.networks[0];
    expect(n.consumers.length).toBe(9);
    expect(n.satisfaction).toBeCloseTo(900 / 1350, 3);
    const total = asm.reduce((s, a) => s + w.crafters.get(a)!.crafted, 0);
    // 9 machines × 15 crafts/min × 2/3 ≈ 90
    expect(total).toBeGreaterThanOrEqual(81); // 6 s crafts + 1 tick start latency → 9 complete per machine
    expect(total).toBeLessThanOrEqual(91);
  });

  it('generator with no fuel leaves the network dark', () => {
    const w = flatWorld(48);
    must(w.build('generator', 4, 10, 0));
    must(w.build('pole', 7, 11, 0));
    const a = must(w.build('assembler', 9, 10, 0));
    w.setRecipe(a, 'asm_circuit');
    feedCircuit(w, a);
    run(w, 120);
    expect(w.crafters.get(a)!.status).toBe('no_power');
    expect(w.power.networks[0].capacityKW).toBe(0);
  });

  it('coal delivered by belt fuels the generator; items are conserved', () => {
    const w = flatWorld(48);
    const g = must(w.build('generator', 10, 10, 0));
    must(w.build('pole', 12, 9, 0));
    const a = must(w.build('assembler', 13, 10, 0));
    w.setRecipe(a, 'asm_circuit');
    for (let x = 4; x < 10; x++) must(w.build('belt', x, 10, 0));
    const b0 = w.belts.get(w.entityAt(4, 10))!;
    let injected = 0;
    for (let i = 0; i < 600; i++) {
      if (b0.items.length === 0) {
        b0.items.push('coal');
        b0.pos.push(0);
        injected++;
      }
      run(w, 1);
    }
    expect(w.generators.get(g)!.fuelCount).toBe(10);
    expect(conservationErrors(w, { coal: injected })).toEqual([]);
  });

  it('save/load preserves generator fuel and network state', () => {
    const w = flatWorld(48);
    const g = must(w.build('generator', 4, 10, 0));
    must(w.build('pole', 7, 11, 0));
    const a = must(w.build('assembler', 9, 10, 0));
    w.setRecipe(a, 'asm_circuit');
    fuel(w, g, 7);
    for (let i = 0; i < 600; i++) {
      feedCircuit(w, a);
      run(w, 1);
    }
    const s = serializeWorld(w, 't');
    const w2 = deserializeWorld(JSON.parse(JSON.stringify(s)), w.terrain);
    const g2 = w2.generators.get(g)!;
    expect(g2.fuelCount).toBe(w.generators.get(g)!.fuelCount);
    expect(g2.energy).toBeCloseTo(w.generators.get(g)!.energy, 6);
    for (let i = 0; i < 300; i++) {
      feedCircuit(w, a);
      feedCircuit(w2, a);
      run(w, 1);
      run(w2, 1);
    }
    expect(w2.crafters.get(a)!.crafted).toBe(w.crafters.get(a)!.crafted);
    expect(w2.generators.get(g)!.supplied).toBeCloseTo(w.generators.get(g)!.supplied, 3);
  });
});
