import { describe, expect, it } from 'vitest';
import { History } from '../src/sim/commands';
import { addDeposit, beltLine, conservationErrors, flatWorld, must, run } from './helpers';

describe('automation controls', () => {
  it('a switched-off drill stops, keeps its contents, and resumes', () => {
    const w = flatWorld(48);
    addDeposit(w, 'iron', 5, 5, 3, 3, 1000);
    const d = must(w.build('drill', 5, 5, 0));
    beltLine(w, 8, 6, 3, 0);
    must(w.build('terminal', 11, 5, 0));
    run(w, 600);
    const before = w.stats.producedTotal.iron_ore;
    const h = new History(w);
    h.setEnabled(d, false);
    run(w, 600);
    expect(w.stats.producedTotal.iron_ore).toBe(before);
    expect(w.drills.get(d)!.status).toBe('off');
    h.undo();
    expect(w.disabled.has(d)).toBe(false);
    run(w, 600);
    expect(w.stats.producedTotal.iron_ore).toBeGreaterThan(before);
  });

  it('a switched-off assembler draws no power', () => {
    const w = flatWorld(48);
    const g = must(w.build('generator', 4, 10, 0));
    const gen = w.generators.get(g)!;
    gen.fuelItem = 'coal';
    gen.fuelCount = 10;
    must(w.build('pole', 7, 11, 0));
    const a = must(w.build('assembler', 9, 10, 0));
    w.setRecipe(a, 'asm_circuit');
    const c = w.crafters.get(a)!;
    c.inputs = { iron_plate: 3, copper_wire: 9 };
    run(w, 60);
    w.setEnabled(a, false);
    const supplied = gen.supplied;
    run(w, 600);
    expect(gen.supplied).toBe(supplied);
    expect(w.power.networks[0].demandKW).toBe(0);
  });

  it('arm filter moves only the chosen item; stock limit keeps the target at N', () => {
    const w = flatWorld(48);
    const src = must(w.build('storage', 10, 10, 0));
    w.storages.get(src)!.items = { coal: 40, iron_ore: 40 };
    const arm = must(w.build('inserter', 12, 10, 0));
    const dst = must(w.build('storage', 13, 10, 0));
    const ins = w.inserters.get(arm)!;
    ins.filter = 'coal';
    ins.limit = 7;
    run(w, 60 * 30);
    expect(w.storages.get(dst)!.items).toEqual({ coal: 7 });
    expect(ins.status).toBe('stocked');
    // consuming from the target lets the arm top it back up
    w.storages.get(dst)!.items.coal = 2;
    w.stats.consumed('coal', 5);
    run(w, 60 * 10);
    expect(w.storages.get(dst)!.items.coal).toBe(7);
    expect(conservationErrors(w, { coal: 40, iron_ore: 40 })).toEqual([]);
  });
});
