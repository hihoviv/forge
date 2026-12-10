import { describe, expect, it } from 'vitest';
import { beltLine, conservationErrors, flatWorld, must, run } from './helpers';

let fed = 0;
function feed(w: ReturnType<typeof flatWorld>, x: number, y: number, items: string[]): number {
  const b = w.belts.get(w.entityAt(x, y))!;
  if (b.items.length && b.pos[b.pos.length - 1] < 0.25) return 0;
  b.items.push(items[fed++ % items.length]);
  b.pos.push(0);
  return 1;
}

describe('belt splitter', () => {
  it('splits a full belt evenly three ways and conserves items', () => {
    const w = flatWorld(48);
    beltLine(w, 5, 20, 6, 0); // → into splitter at (11,20)
    must(w.build('splitter', 11, 20, 0));
    const front = beltLine(w, 12, 20, 8, 0);
    const left = beltLine(w, 11, 19, 8, 3); // north
    const right = beltLine(w, 11, 21, 8, 1); // south
    // sinks: terminals at the ends
    must(w.build('terminal', 20, 19, 0));
    must(w.build('terminal', 10, 9, 0));
    must(w.build('terminal', 10, 29, 0));
    let injected = 0;
    for (let i = 0; i < 60 * 60; i++) {
      injected += feed(w, 5, 20, ['iron_plate']);
      run(w, 1);
    }
    const counts = [...w.sellers.values()].map((s) => s.sold.iron_plate ?? 0);
    const total = counts.reduce((a, b) => a + b, 0);
    expect(total).toBeGreaterThan(385); // 450 fed − ~56 on 14 tiles of belt
    for (const c of counts) expect(Math.abs(c - total / 3)).toBeLessThanOrEqual(2);
    expect(front.length + left.length + right.length).toBe(24);
    expect(conservationErrors(w, { iron_plate: injected })).toEqual([]);
  });

  it('with a filter, matching items go straight and others to the sides', () => {
    const w = flatWorld(48);
    beltLine(w, 5, 20, 6, 0);
    const sp = must(w.build('splitter', 11, 20, 0));
    w.setFilter(sp, 'coal');
    beltLine(w, 12, 20, 4, 0);
    beltLine(w, 11, 19, 4, 3);
    beltLine(w, 11, 21, 4, 1);
    const tf = must(w.build('terminal', 16, 19, 0));
    const tl = must(w.build('terminal', 10, 13, 0));
    const tr = must(w.build('terminal', 10, 25, 0));
    for (let i = 0; i < 60 * 30; i++) {
      feed(w, 5, 20, ['coal', 'iron_ore']);
      run(w, 1);
    }
    const sf = w.sellers.get(tf)!.sold, sl = w.sellers.get(tl)!.sold, sr = w.sellers.get(tr)!.sold;
    expect(sf.coal ?? 0).toBeGreaterThan(50);
    expect(sf.iron_ore ?? 0).toBe(0);
    expect(sl.coal ?? 0).toBe(0);
    expect(sr.coal ?? 0).toBe(0);
    expect((sl.iron_ore ?? 0) + (sr.iron_ore ?? 0)).toBeGreaterThan(50);
  });

  it('skips a blocked exit instead of stalling', () => {
    const w = flatWorld(48);
    beltLine(w, 5, 20, 6, 0);
    must(w.build('splitter', 11, 20, 0));
    beltLine(w, 12, 20, 3, 0); // dead end: fills up
    beltLine(w, 11, 21, 4, 1);
    const t = must(w.build('terminal', 10, 25, 0));
    for (let i = 0; i < 60 * 40; i++) {
      feed(w, 5, 20, ['iron_ore']);
      run(w, 1);
    }
    // after the dead end fills (~12 items), everything flows right at full belt rate
    expect(w.sellers.get(t)!.sold.iron_ore).toBeGreaterThan(235); // 300 fed − 13 held − ~40 in transit
  });
});
