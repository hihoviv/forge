import { MILESTONES } from '../data/milestones';
import { milestoneProgress } from '../sim/simulation';
import { SCENARIO_BY_ID } from '../data/scenarios';
import { generateTerrain, type TerrainData } from '../sim/worldgen';
import { World, type GameMode } from '../sim/world';
import { deserializeWorld, type SaveFile } from '../sim/serialize';
import { MAP_SIZE } from '../sim/constants';

/** Generate terrain in a Web Worker (falls back to the main thread if workers fail). */
export function generateInWorker(seed: number, size = MAP_SIZE): Promise<{ terrain: TerrainData; ms: number }> {
  return new Promise((resolve) => {
    try {
      const worker = new Worker(new URL('../sim/worldgen.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (ev: MessageEvent<{ terrain: TerrainData; ms: number }>) => {
        worker.terminate();
        resolve(ev.data);
      };
      worker.onerror = () => {
        worker.terminate();
        const t0 = performance.now();
        resolve({ terrain: generateTerrain(seed, size), ms: performance.now() - t0 });
      };
      worker.postMessage({ seed, size });
    } catch {
      const t0 = performance.now();
      resolve({ terrain: generateTerrain(seed, size), ms: performance.now() - t0 });
    }
  });
}

export async function createWorld(seed: number, mode: GameMode, scenarioId?: string): Promise<World> {
  const sc = scenarioId ? SCENARIO_BY_ID[scenarioId] : undefined;
  const { terrain } = await generateInWorker(sc ? sc.seed : seed);
  const w = new World(terrain, sc ? 'career' : mode);
  if (sc) {
    w.credits = sc.credits;
    for (const r of sc.research ?? []) w.research.done.add(r);
    w.scenario = { id: sc.id, start: 0, result: null, endTick: null };
    // objectives the scenario's head start already satisfies are pre-completed, without paying their reward
    for (const m of MILESTONES) if (milestoneProgress(w, m.id) >= 1) w.milestonesDone.add(m.id);
  }
  // every company starts with a freight terminal next to the spawn clearing
  const { spawnX: sx, spawnY: sy } = terrain;
  outer: for (let r = 0; r < 12; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = sx + dx - 1, y = sy + dy - 1;
        const chk = w.checkPlacement('terminal', x, y, 0);
        if (chk.tiles.every((t) => t.ok) && chk.trees === 0) {
          w.spawnBuilding('terminal', x, y, 0);
          break outer;
        }
      }
  return w;
}

export async function loadWorld(save: SaveFile): Promise<World> {
  const { terrain } = await generateInWorker(save.seed, save.size);
  return deserializeWorld(save, terrain);
}
