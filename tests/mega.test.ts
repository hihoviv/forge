import { describe, expect, it } from 'vitest';
import { MEGA_STAGES } from '../src/data/megaproject';
import { ITEM } from '../src/data/items';
import { RECIPES } from '../src/data/recipes';
import { acceptItem } from '../src/sim/transfer';
import { deserializeWorld, serializeWorld } from '../src/sim/serialize';
import { beltLine, conservationErrors, flatWorld, must, run } from './helpers';

describe('Grand Observatory', () => {
  it('needs only craftable goods and is locked behind Robotics in career', () => {
    for (const st of MEGA_STAGES)
      for (const item of Object.keys(st.needs)) {
        expect(ITEM[item], item).toBeTruthy();
        expect(RECIPES.some((r) => r.outputs.some((o) => o.item === item)), item).toBe(true);
      }
    const w = flatWorld(32, 'career');
    w.credits = 1e6;
    expect(w.checkPlacement('observatory', 2, 2, 0).reason).toMatch(/Robotics/);
    w.research.done.add('robotics');
    expect(w.checkPlacement('observatory', 2, 2, 0).ok).toBe(true);
  });

  it('accepts only the current stage, pays each stage, completes, and only one can exist', () => {
    const w = flatWorld(32, 'career');
    w.credits = 1e6;
    w.research.done.add('robotics');
    const e = must(w.build('observatory', 10, 10, 0));
    expect(w.checkPlacement('observatory', 20, 20, 0).reason).toMatch(/Only one/);
    expect(acceptItem(w, e, 'robot', true)).toBe(false); // stage 4 item, not wanted yet
    expect(acceptItem(w, e, 'iron_plate', true)).toBe(false);
    for (let s = 0; s < MEGA_STAGES.length; s++) {
      const before = w.credits;
      for (const [item, n] of Object.entries(MEGA_STAGES[s].needs)) {
        for (let k = 0; k < n; k++) {
          expect(acceptItem(w, e, item, false)).toBe(true);
          w.stats.produced(item, 1); // account the injected goods as produced
        }
      }
      expect(w.mega.stage).toBe(s + 1);
      expect(w.credits).toBe(before + MEGA_STAGES[s].reward);
    }
    expect(w.mega.completedAt).toBe(w.tick);
    expect(acceptItem(w, e, 'robot', true)).toBe(false);
    expect(conservationErrors(w)).toEqual([]);
  });

  it('takes goods from a belt and survives save/load mid-stage', () => {
    const w = flatWorld(32, 'sandbox');
    must(w.build('observatory', 10, 10, 0));
    const belts = beltLine(w, 2, 12, 8, 0); // ends at (9,12), pointing into the observatory's west side
    const b = w.belts.get(belts[0])!;
    let fed = 0;
    for (let i = 0; i < 40; i++) {
      if (b.items.length === 0 || b.pos[b.pos.length - 1] > 0.3) {
        b.items.push('concrete');
        b.pos.push(0);
        fed++;
      }
      run(w, 6);
    }
    run(w, 600);
    expect(w.mega.delivered.concrete).toBe(fed);
    expect(conservationErrors(w, { concrete: fed })).toEqual([]);
    const w2 = deserializeWorld(JSON.parse(JSON.stringify(serializeWorld(w, 'm'))));
    expect(w2.mega).toEqual(w.mega);
  });
});

describe('reward accounting', () => {
  it('observatory stage rewards show in stats.rewardsTotal and survive save/load', () => {
    const w = flatWorld(32, 'career');
    w.credits = 1e6;
    w.research.done.add('robotics');
    const e = must(w.build('observatory', 10, 10, 0));
    for (const [item, n] of Object.entries(MEGA_STAGES[0].needs)) for (let k = 0; k < n; k++) acceptItem(w, e, item, false);
    expect(w.stats.rewardsTotal).toBe(MEGA_STAGES[0].reward);
    const w2 = deserializeWorld(JSON.parse(JSON.stringify(serializeWorld(w, 'r'))));
    expect(w2.stats.rewardsTotal).toBe(MEGA_STAGES[0].reward);
  });
});
