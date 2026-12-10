import { describe, expect, it } from 'vitest';
import { addDeposit, conservationErrors, flatWorld, must, run } from './helpers';
import { generateTerrain } from '../src/sim/worldgen';
import { World } from '../src/sim/world';
import { deserializeWorld, serializeWorld } from '../src/sim/serialize';

describe('logic sensor', () => {
  it('stops a drill once storage holds the threshold, and restarts it when stock is used', () => {
    const w = flatWorld(48, 'sandbox');
    addDeposit(w, 'iron', 5, 5, 3, 3, 10000);
    const drill = must(w.build('drill', 5, 5, 0));
    // drill output (east side, middle) → arm → storage
    const arm = must(w.build('inserter', 8, 6, 0));
    const box = must(w.build('storage', 9, 6, 0));
    // sensor sits east of the storage, facing east (reads the tile behind = storage)
    const s = must(w.build('sensor', 11, 6, 0));
    const sn = w.sensors.get(s)!;
    sn.item = 'iron_ore';
    sn.op = '<';
    sn.threshold = 10;
    run(w, 60 * 120);
    const held = w.storages.get(box)!.items.iron_ore;
    // stops at the threshold (+ whatever was already in the drill/arm pipeline)
    expect(held).toBeGreaterThanOrEqual(10);
    expect(held).toBeLessThanOrEqual(13);
    expect(sn.out).toBe(false);
    expect(w.logicOff.has(drill)).toBe(true);
    expect(w.drills.get(drill)!.status).toBe('off');
    expect(w.isOff(arm)).toBe(true);
    // use up stock → the sensor releases the line
    w.storages.get(box)!.items.iron_ore = 0;
    w.stats.consumed('iron_ore', held);
    run(w, 60 * 10);
    expect(w.logicOff.has(drill)).toBe(false);
    expect(w.storages.get(box)!.items.iron_ore ?? 0).toBeGreaterThan(0);
    expect(conservationErrors(w)).toEqual([]);
  });

  it('an unconfigured sensor holds nothing; settings survive save/load', () => {
    const w = flatWorld(32, 'sandbox');
    must(w.build('sensor', 10, 10, 1));
    addDeposit(w, 'coal', 11, 11, 3, 3, 500);
    must(w.build('drill', 11, 11, 0));
    run(w, 60);
    expect(w.logicOff.size).toBe(0);
    const r = new World(generateTerrain(4242, 128), 'sandbox');
    let rs = 0;
    for (let d = 2; !rs && d < 40; d++) if (r.checkPlacement('sensor', r.terrain.spawnX + d, r.terrain.spawnY, 1).ok) rs = must(r.build('sensor', r.terrain.spawnX + d, r.terrain.spawnY, 1));
    Object.assign(r.sensors.get(rs)!, { item: 'coal', op: '>', threshold: 7 });
    const w2 = deserializeWorld(JSON.parse(JSON.stringify(serializeWorld(r, 't'))));
    const s2 = [...w2.sensors.values()][0];
    expect(s2).toMatchObject({ item: 'coal', op: '>', threshold: 7, dir: 1 });
  });
});
