import type { Dir } from '../src/core/types';
import { tickWorld } from '../src/sim/simulation';
import type { TerrainData } from '../src/sim/worldgen';
import { World } from '../src/sim/world';
import { RESOURCE_BY_ID } from '../src/data/resources';

/** A flat, fully explored grassland for deterministic unit tests. */
export function flatWorld(size = 48, mode: 'career' | 'sandbox' = 'sandbox'): World {
  const N = size * size;
  const t: TerrainData = {
    size,
    seed: 1,
    height: new Uint8Array(N).fill(1),
    ground: new Uint8Array(N),
    tree: new Uint8Array(N),
    resource: new Uint8Array(N),
    amount: new Int32Array(N),
    spawnX: size >> 1,
    spawnY: size >> 1,
  };
  const w = new World(t, mode);
  w.explored.fill(1);
  return w;
}

export function addDeposit(w: World, res: string, x: number, y: number, wdt: number, hgt: number, amount: number): void {
  for (let dy = 0; dy < hgt; dy++)
    for (let dx = 0; dx < wdt; dx++) {
      const i = w.idx(x + dx, y + dy);
      w.terrain.resource[i] = RESOURCE_BY_ID[res].index;
      w.terrain.amount[i] = amount;
    }
}

export function run(w: World, ticks: number): void {
  for (let i = 0; i < ticks; i++) tickWorld(w);
}

export function must(e: number | null): number {
  if (!e) throw new Error('placement failed');
  return e;
}

export function beltLine(w: World, x0: number, y0: number, len: number, dir: Dir): number[] {
  const dx = [1, 0, -1, 0][dir], dy = [0, 1, 0, -1][dir];
  const out: number[] = [];
  for (let i = 0; i < len; i++) out.push(must(w.build('belt', x0 + dx * i, y0 + dy * i, dir)));
  return out;
}

/** Every item physically present anywhere in the factory. */
export function census(w: World): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of w.tf.keys()) for (const [k, n] of Object.entries(w.contents(e))) out[k] = (out[k] ?? 0) + n;
  return out;
}

/** produced + injected == consumed + present + destroyed, for every item */
export function conservationErrors(w: World, injected: Record<string, number> = {}): string[] {
  const present = census(w);
  const s = w.stats;
  const items = new Set([...Object.keys(present), ...Object.keys(s.producedTotal), ...Object.keys(s.consumedTotal), ...Object.keys(injected)]);
  const errs: string[] = [];
  for (const it of items) {
    const lhs = (s.producedTotal[it] ?? 0) + (injected[it] ?? 0);
    const rhs = (s.consumedTotal[it] ?? 0) + (present[it] ?? 0) + (s.destroyedTotal[it] ?? 0);
    if (lhs !== rhs) errs.push(`${it}: in=${lhs} out=${rhs}`);
  }
  return errs;
}
