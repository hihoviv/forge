import { describe, expect, it } from 'vitest';
import { BUILDING } from '../src/data/buildings';
import { addDeposit, beltLine, flatWorld, must, run } from './helpers';

describe('running costs', () => {
  it('a working drill is charged its upkeep rate; an idle one costs nothing', () => {
    const w = flatWorld(48, 'career');
    addDeposit(w, 'iron', 5, 5, 3, 3, 100000);
    must(w.build('drill', 5, 5, 0));
    beltLine(w, 8, 6, 3, 0);
    must(w.build('terminal', 11, 5, 0));
    run(w, 60 * 5); // settle
    const before = w.stats.upkeepTotal;
    run(w, 60 * 60);
    const perMin = w.stats.upkeepTotal - before;
    // a never-blocked drill works every tick
    expect(perMin).toBeCloseTo(BUILDING.drill.upkeep!, 5);
    expect(w.stats.upkeepPerMin()).toBeCloseTo(BUILDING.drill.upkeep!, 5);

    // a drill on exhausted ground does no work and so costs nothing
    const w2 = flatWorld(48, 'career');
    addDeposit(w2, 'iron', 5, 5, 3, 3, 1);
    must(w2.build('drill', 5, 5, 0));
    run(w2, 60 * 120);
    const settled = w2.stats.upkeepTotal;
    run(w2, 60 * 60);
    expect(w2.stats.upkeepTotal).toBe(settled);
  });

  it('credits fall by exactly the upkeep charged; sandbox pays nothing', () => {
    const w = flatWorld(48, 'career');
    addDeposit(w, 'iron', 5, 5, 3, 3, 100000);
    must(w.build('drill', 5, 5, 0));
    // no output: the drill fills its buffer and blocks, so it only works briefly
    run(w, 120); // lets the 'Break Ground' milestone pay out first
    const c0 = w.credits, u0 = w.stats.upkeepTotal;
    run(w, 60 * 60);
    expect(w.credits).toBeCloseTo(c0 - (w.stats.upkeepTotal - u0), 6);
    expect(w.stats.upkeepTotal).toBeGreaterThan(0);
    expect(w.stats.upkeepTotal).toBeLessThan(BUILDING.drill.upkeep!);

    const s = flatWorld(48, 'sandbox');
    addDeposit(s, 'iron', 5, 5, 3, 3, 100000);
    must(s.build('drill', 5, 5, 0));
    run(s, 60 * 60);
    expect(s.stats.upkeepTotal).toBe(0);
  });
});
