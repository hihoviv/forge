import { describe, expect, it } from 'vitest';
import { generateTerrain } from '../src/sim/worldgen';
import { World } from '../src/sim/world';
import { RESOURCES } from '../src/data/resources';

/** surveyed tiles of each resource at the start of a career game */
function startResources(seed: number): Record<string, number> {
  const w = new World(generateTerrain(seed, 256), 'career');
  const out: Record<string, number> = {};
  for (let i = 0; i < w.explored.length; i++) {
    if (!w.explored[i] || !w.terrain.resource[i] || w.terrain.amount[i] <= 0) continue;
    const r = RESOURCES.find((d) => d.index === w.terrain.resource[i])!.id;
    out[r] = (out[r] ?? 0) + 1;
  }
  return out;
}

describe('starting area', () => {
  it('always shows iron, copper, coal and stone within the first survey', () => {
    const missing: string[] = [];
    for (let seed = 1; seed <= 15; seed++) {
      const r = startResources(seed * 7919);
      for (const need of ['iron', 'copper', 'coal', 'stone']) if ((r[need] ?? 0) < 9) missing.push(`seed ${seed * 7919}: ${need}`);
    }
    expect(missing).toEqual([]);
  }, 30_000);
});
