import { describe, expect, it } from 'vitest';
import { explain } from '../src/ui/explain';
import { beltLine, flatWorld, must, run } from './helpers';

describe('stuck belt explanations', () => {
  it('names the item a machine does not use in its recipe', () => {
    const w = flatWorld(32, 'sandbox');
    const a = must(w.build('assembler', 10, 10, 0));
    w.setRecipe(a, 'asm_circuit');
    const port = w.tf.get(a)!.inPorts.find((p) => p.dir === 2)!; // a west-facing input
    const belts = beltLine(w, port.x - 6, port.y, 6, 0); // eastward, ending next to the port
    const b = w.belts.get(belts[0])!;
    for (let i = 0; i < 40; i++) {
      if (!b.items.length || b.pos[b.pos.length - 1] > 0.3) { b.items.push('copper_ore'); b.pos.push(0); }
      run(w, 6);
    }
    run(w, 300);
    const ex = explain(w, belts[belts.length - 1]);
    expect(ex.label).toBe('Backed up');
    expect(ex.detail).toMatch(/Circuit Board\) does not use Copper Ore/);
  });

  it('tells which observatory materials are needed', () => {
    const w = flatWorld(32, 'sandbox');
    must(w.build('observatory', 10, 10, 0));
    const belts = beltLine(w, 2, 12, 8, 0);
    const b = w.belts.get(belts[0])!;
    for (let i = 0; i < 40; i++) {
      if (!b.items.length || b.pos[b.pos.length - 1] > 0.3) { b.items.push('iron_plate'); b.pos.push(0); }
      run(w, 6);
    }
    run(w, 300);
    const ex = explain(w, belts[belts.length - 1]);
    expect(ex.detail).toMatch(/Foundations stage does not need Iron Plate. It needs Concrete Block, Steel Plate/);
  });
});
