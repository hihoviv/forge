import { describe, expect, it } from 'vitest';
import { generateTerrain } from '../src/sim/worldgen';
import { World } from '../src/sim/world';
import { History } from '../src/sim/commands';
import { deserializeWorld, serializeWorld } from '../src/sim/serialize';
import { RESOURCE_BY_ID } from '../src/data/resources';
import { tickWorld } from '../src/sim/simulation';
import { census, conservationErrors, flatWorld, must, run } from './helpers';
import type { Dir } from '../src/core/types';

describe('world generation', () => {
  it('is deterministic per seed and differs between seeds', () => {
    const a = generateTerrain(1234, 128), b = generateTerrain(1234, 128), c = generateTerrain(999, 128);
    expect(a.height).toEqual(b.height);
    expect(a.resource).toEqual(b.resource);
    expect(a.amount).toEqual(b.amount);
    expect([a.spawnX, a.spawnY]).toEqual([b.spawnX, b.spawnY]);
    expect(a.height).not.toEqual(c.height);
  });

  it('guarantees starter deposits of iron, coal, copper and stone near spawn', () => {
    for (const seed of [1, 42, 777, 2024, 31337]) {
      const t = generateTerrain(seed, 256);
      for (const id of ['iron', 'coal', 'copper', 'stone']) {
        const idx = RESOURCE_BY_ID[id].index;
        let n = 0;
        for (let y = t.spawnY - 26; y <= t.spawnY + 26; y++)
          for (let x = t.spawnX - 26; x <= t.spawnX + 26; x++) if (t.resource[y * t.size + x] === idx) n++;
        expect(n, `${id} near spawn for seed ${seed}`).toBeGreaterThan(12);
      }
      const h = t.height[t.spawnY * t.size + t.spawnX];
      expect(h).toBeGreaterThanOrEqual(1);
      expect(h).toBeLessThanOrEqual(3);
    }
  });

  it('contains every terrain feature', () => {
    const t = generateTerrain(42, 256);
    const heights = new Set(t.height);
    for (const h of [0, 1, 2, 3, 4]) expect(heights.has(h)).toBe(true);
    expect(t.tree.some((v) => v > 0)).toBe(true);
    const res = new Set(t.resource);
    for (let r = 1; r <= 9; r++) expect(res.has(r), `resource ${r}`).toBe(true);
  });
});

/** Build a small working factory on a real generated map near spawn. */
function buildRealFactory(w: World): void {
  const t = w.terrain;
  const iron = RESOURCE_BY_ID.iron.index;
  // find a 3x3 iron patch with clear ground to the east
  for (let y = t.spawnY - 25; y < t.spawnY + 25; y++)
    for (let x = t.spawnX - 25; x < t.spawnX + 25; x++) {
      if (t.resource[w.idx(x, y)] !== iron) continue;
      if (!w.checkPlacement('drill', x, y, 0).ok) continue;
      // belts east then a terminal
      let ok = true;
      for (let k = 0; k < 3 && ok; k++) ok = w.checkPlacement('belt', x + 3 + k, y + 1, 0).ok;
      if (!ok || !w.checkPlacement('terminal', x + 6, y, 0).ok) continue;
      must(w.build('drill', x, y, 0));
      for (let k = 0; k < 3; k++) must(w.build('belt', x + 3 + k, y + 1, 0));
      must(w.build('terminal', x + 6, y, 0));
      return;
    }
  throw new Error('no site found');
}

describe('save / load', () => {
  it('round-trips a running factory and continues identically', () => {
    const w = new World(generateTerrain(4242, 256), 'career');
    buildRealFactory(w);
    for (let i = 0; i < 1500; i++) tickWorld(w);
    const save = serializeWorld(w, 'test');
    const json = JSON.parse(JSON.stringify(save));
    const w2 = deserializeWorld(json);
    expect(w2.tick).toBe(w.tick);
    expect(w2.credits).toBe(w.credits);
    expect(census(w2)).toEqual(census(w));
    expect(w2.tf.size).toBe(w.tf.size);
    expect([...w2.explored]).toEqual([...w.explored]);
    for (let i = 0; i < 1200; i++) {
      tickWorld(w);
      tickWorld(w2);
    }
    expect(census(w2)).toEqual(census(w));
    expect(w2.credits).toBe(w.credits);
    expect(w2.stats.producedTotal).toEqual(w.stats.producedTotal);
    expect(Array.from(w2.terrain.amount)).toEqual(Array.from(w.terrain.amount));
    expect(conservationErrors(w2)).toEqual([]);
  });
});

describe('construction', () => {
  it('rejects overlapping, unexplored, water and drill-without-ore placements', () => {
    const w = flatWorld(32, 'career');
    must(w.build('furnace', 5, 5, 0));
    expect(w.checkPlacement('belt', 5, 6, 0).ok).toBe(false);
    expect(w.checkPlacement('drill', 12, 12, 0).reason).toMatch(/deposit/);
    w.terrain.height[w.idx(20, 20)] = 0;
    expect(w.checkPlacement('belt', 20, 20, 0).reason).toMatch(/water/);
    w.explored[w.idx(25, 25)] = 0;
    expect(w.checkPlacement('belt', 25, 25, 0).reason).toMatch(/Unexplored/);
  });

  it('charges, refunds and clears trees', () => {
    const w = flatWorld(32, 'career');
    const c0 = w.credits;
    w.terrain.tree[w.idx(10, 10)] = 2;
    const chk = w.checkPlacement('storage', 10, 10, 0);
    expect(chk.trees).toBe(1);
    const e = must(w.build('storage', 10, 10, 0));
    expect(w.credits).toBe(c0 - chk.cost);
    expect(w.terrain.tree[w.idx(10, 10)]).toBe(0);
    w.demolish(e);
    expect(w.credits).toBe(c0 - chk.cost + 250);
  });

  it('levels uneven ground for a fee and saves the new heights', () => {
    const w = flatWorld(32, 'career');
    w.terrain.height[w.idx(10, 10)] = 2;
    const chk = w.checkPlacement('storage', 10, 10, 0);
    expect(chk.ok).toBe(true);
    expect(chk.leveled).toBe(1);
    expect(chk.level).toBe(1);
    must(w.build('storage', 10, 10, 0));
    expect(w.terrain.height[w.idx(10, 10)]).toBe(1);
  });

  it('undo / redo restore construction', () => {
    const w = flatWorld(32);
    const h = new History(w);
    h.begin();
    for (let i = 0; i < 5; i++) h.build('belt', 4 + i, 4, 0);
    h.end();
    const f = must(h.build('furnace', 10, 10, 0));
    h.rotate(f, 2 as Dir);
    expect(w.belts.size).toBe(5);
    h.undo(); // rotate
    expect(w.tf.get(w.entityAt(10, 10))!.rot).toBe(0);
    h.undo(); // furnace
    expect(w.crafters.size).toBe(0);
    h.undo(); // belt run
    expect(w.belts.size).toBe(0);
    h.redo();
    expect(w.belts.size).toBe(5);
    h.redo();
    expect(w.crafters.size).toBe(1);
    const e = w.entityAt(4, 4);
    h.demolish(e);
    expect(w.belts.size).toBe(4);
    h.undo();
    expect(w.belts.size).toBe(5);
    run(w, 10);
  });

  it('rotating a 2x3 machine swaps its footprint and ports', () => {
    const w = flatWorld(32);
    const f = must(w.build('furnace', 10, 10, 0));
    expect(w.rotate(f, 1)).toBe(true);
    const t = w.tf.get(f)!;
    expect([t.w, t.h]).toEqual([3, 2]);
    // facing south: output port on the south edge, centre column
    expect(t.outPorts[0]).toEqual({ x: 11, y: 11, dir: 1 });
    expect(t.inPorts.every((p) => p.dir === 3 && p.y === 10)).toBe(true);
  });
});
