import { describe, expect, it } from 'vitest';
import { feedProblem } from '../src/sim/transfer';
import { addDeposit, flatWorld, must } from './helpers';

describe('belt feed check', () => {
  it('flags belts that point into a machine away from its inputs', () => {
    const w = flatWorld(32, 'sandbox');
    must(w.build('furnace', 10, 10, 0)); // 2x3, inputs on the west side at (10,10) and (10,12)
    expect(feedProblem(w, 9, 10, 0)).toBeNull(); // west of the input, moving east: fine
    expect(feedProblem(w, 10, 13, 3)).toMatch(/Not an input.*West/); // from below into the side
    expect(feedProblem(w, 12, 11, 2)).toMatch(/Not an input/); // into the output side
    expect(feedProblem(w, 0, 0, 0)).toBeNull(); // open ground
    addDeposit(w, 'iron', 20, 20, 3, 3, 100);
    must(w.build('drill', 20, 20, 0));
    expect(feedProblem(w, 19, 21, 0)).toMatch(/no inputs/);
    must(w.build('storage', 4, 20, 0));
    expect(feedProblem(w, 4, 19, 1)).toBeNull(); // storage accepts any side
  });
});
