import { describe, expect, it } from 'vitest';
import { SCENARIO_BY_ID, SCENARIOS } from '../src/data/scenarios';
import { ITEM } from '../src/data/items';
import { RESEARCH_BY_ID } from '../src/data/research';
import { scenarioProgress, scenarioTimeLeft } from '../src/sim/scenario';
import { generateTerrain } from '../src/sim/worldgen';
import { World } from '../src/sim/world';
import { deserializeWorld, serializeWorld } from '../src/sim/serialize';
import { flatWorld, run } from './helpers';

describe('scenarios', () => {
  it('scenario data references real items and research', () => {
    for (const s of SCENARIOS) {
      if (s.goal.type === 'produce') expect(ITEM[s.goal.item]).toBeDefined();
      for (const r of s.research ?? []) expect(RESEARCH_BY_ID[r]).toBeDefined();
      expect(s.timeLimit).toBeGreaterThan(0);
    }
  });

  it('wins as soon as the measured goal is met', () => {
    const w = flatWorld(32, 'career');
    w.scenario = { id: 'first_shift', start: 0, result: null, endTick: null };
    const events: string[] = [];
    w.on((ev) => ev.type === 'scenario' && events.push(ev.result));
    run(w, 120);
    expect(w.scenario.result).toBeNull();
    w.stats.produced('iron_plate', 300);
    run(w, 60);
    expect(w.scenario.result).toBe('won');
    expect(events).toEqual(['won']);
    // the clock stops at the win
    const left = scenarioTimeLeft(w);
    run(w, 600);
    expect(scenarioTimeLeft(w)).toBe(left);
  });

  it('loses when the time limit runs out', () => {
    const w = flatWorld(32, 'career');
    w.scenario = { id: 'first_shift', start: 0, result: null, endTick: null };
    w.stats.produced('iron_plate', 299);
    run(w, SCENARIO_BY_ID.first_shift.timeLimit * 60 + 60);
    expect(w.scenario.result).toBe('lost');
    expect(scenarioProgress(w)!.value).toBe(299);
  });

  it('scenario state survives save/load', () => {
    const w = new World(generateTerrain(1207, 96), 'career');
    w.scenario = { id: 'first_shift', start: 0, result: null, endTick: null };
    run(w, 600);
    const w2 = deserializeWorld(JSON.parse(JSON.stringify(serializeWorld(w, 't'))));
    expect(w2.scenario).toEqual(w.scenario);
    expect(scenarioTimeLeft(w2)).toBe(scenarioTimeLeft(w));
  });
});
