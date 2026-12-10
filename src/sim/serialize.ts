import type { MegaState } from '../data/megaproject';
import type { EventState } from './events';
import { syncFluidShares } from './systems/fluids';
import type { Dir } from '../core/types';
import type { BeltC, CrafterC, DrillC, GeneratorC, InserterC, SensorC, SellerC, SplitterC, StorageC, TunnelC } from './components';
import { generateTerrain, type TerrainData } from './worldgen';
import { World, type GameMode } from './world';

export const SAVE_VERSION = 1;

export interface SaveEntity {
  id: number;
  kind: string;
  x: number;
  y: number;
  rot: Dir;
  belt?: Pick<BeltC, 'items' | 'pos'>;
  crafter?: Omit<CrafterC, 'status' | 'missing' | 'util'>;
  drill?: Omit<DrillC, 'status' | 'util'>;
  storage?: StorageC;
  inserter?: Pick<InserterC, 'arm' | 'held' | 'state' | 'moved'> & Partial<Pick<InserterC, 'filter' | 'limit'>>;
  off?: true;
  fluid?: { fluid: string | null; amount: number; acc: number; produced: number };
  sensor?: Pick<SensorC, 'item' | 'op' | 'threshold'>;
  seller?: SellerC;
  tunnel?: Pick<TunnelC, 'mode' | 'partner' | 'items' | 'pos'>;
  splitter?: Pick<SplitterC, 'buf' | 'cursor' | 'filter'>;
  generator?: Pick<GeneratorC, 'fuelItem' | 'fuelCount' | 'energy' | 'supplied'>;
}

export interface SaveFile {
  version: number;
  name: string;
  savedAt: number;
  seed: number;
  size: number;
  mode: GameMode;
  credits: number | null;
  tick: number;
  nextId: number;
  /** tiles whose tree was cleared */
  treesCleared: number[];
  /** [tile, height] for tiles levelled by terrain preparation */
  heights?: [number, number][];
  /** [tile, amount] for every resource tile whose amount changed */
  resources: [number, number][];
  explored: string;
  entities: SaveEntity[];
  stats: ReturnType<World['stats']['serialize']>;
  milestones: string[];
  builtTotal: Record<string, number>;
  /** interface state that belongs to this factory (optional; older saves lack it) */
  ui?: { tutorialStep?: number; megaAck?: boolean };
  research?: { done: string[]; active: string | null; delivered: Record<string, number> };
  market?: Record<string, number>;
  events?: EventState;
  mega?: MegaState;
  contracts?: import('./contracts').ContractState;
  scenario?: import('./scenario').ScenarioState | null;
}

function packBits(a: Uint8Array): string {
  const bytes = new Uint8Array(Math.ceil(a.length / 8));
  for (let i = 0; i < a.length; i++) if (a[i]) bytes[i >> 3] |= 1 << (i & 7);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function unpackBits(str: string, out: Uint8Array): void {
  const s = atob(str);
  for (let i = 0; i < out.length; i++) out[i] = (s.charCodeAt(i >> 3) >> (i & 7)) & 1;
}

export function serializeWorld(w: World, name: string): SaveFile {
  // fluid lives in network pools; write each member's share so the save is per-entity
  syncFluidShares(w);
  const base = generateTerrain(w.seed, w.size);
  const treesCleared: number[] = [];
  const resources: [number, number][] = [];
  const heights: [number, number][] = [];
  const t = w.terrain;
  for (let i = 0; i < t.tree.length; i++) {
    if (base.height[i] !== t.height[i]) heights.push([i, t.height[i]]);
    if (base.tree[i] && !t.tree[i]) treesCleared.push(i);
    if (t.resource[i] && base.amount[i] !== t.amount[i]) resources.push([i, t.amount[i]]);
  }
  const clone = <T>(o: T): T => JSON.parse(JSON.stringify(o));
  const entities: SaveEntity[] = [];
  for (const [id, tf] of w.tf.entries()) {
    const se: SaveEntity = { id, kind: tf.kind, x: tf.x, y: tf.y, rot: tf.rot };
    const b = w.belts.get(id);
    if (b) se.belt = { items: [...b.items], pos: [...b.pos] };
    const c = w.crafters.get(id);
    if (c) {
      const { status: _s, missing: _m, util: _u, ...rest } = c;
      se.crafter = clone(rest);
    }
    const d = w.drills.get(id);
    if (d) {
      const { status: _s, util: _u, ...rest } = d;
      se.drill = clone(rest);
    }
    const s = w.storages.get(id);
    if (s) se.storage = clone(s);
    const ins = w.inserters.get(id);
    if (ins) se.inserter = { arm: ins.arm, held: ins.held, state: ins.state, moved: ins.moved, filter: ins.filter, limit: ins.limit };
    if (w.disabled.has(id)) se.off = true;
    const fl = w.fluids.get(id);
    if (fl) se.fluid = { fluid: fl.fluid, amount: fl.amount, acc: fl.acc, produced: fl.produced };
    const sn = w.sensors.get(id);
    if (sn) se.sensor = { item: sn.item, op: sn.op, threshold: sn.threshold };
    const sel = w.sellers.get(id);
    if (sel) se.seller = clone(sel);
    const tn = w.tunnels.get(id);
    if (tn) se.tunnel = { mode: tn.mode, partner: tn.partner, items: [...tn.items], pos: [...tn.pos] };
    const sp = w.splitters.get(id);
    if (sp) se.splitter = { buf: [...sp.buf], cursor: sp.cursor, filter: sp.filter };
    const g = w.generators.get(id);
    if (g) se.generator = { fuelItem: g.fuelItem, fuelCount: g.fuelCount, energy: g.energy, supplied: g.supplied };
    entities.push(se);
  }
  return {
    version: SAVE_VERSION,
    name,
    savedAt: Date.now(),
    seed: w.seed,
    size: w.size,
    mode: w.mode,
    credits: w.mode === 'sandbox' ? null : w.credits,
    tick: w.tick,
    nextId: w.reg.peekNextId,
    treesCleared,
    heights,
    resources,
    explored: packBits(w.explored),
    entities,
    stats: clone(w.stats.serialize()),
    milestones: [...w.milestonesDone],
    builtTotal: { ...w.builtTotal },
    research: { done: [...w.research.done], active: w.research.active, delivered: { ...w.research.delivered } },
    market: { ...w.market },
    events: structuredClone(w.events),
    mega: structuredClone(w.mega),
    contracts: clone(w.contracts),
    scenario: w.scenario ? { ...w.scenario } : null,
  };
}

/** Rebuild a world from a save. `terrain` may be supplied (e.g. generated in a worker). */
export function deserializeWorld(save: SaveFile, terrain?: TerrainData): World {
  if (save.version !== SAVE_VERSION) throw new Error(`Unsupported save version ${save.version}`);
  const t = terrain ?? generateTerrain(save.seed, save.size);
  for (const i of save.treesCleared) t.tree[i] = 0;
  for (const [i, a] of save.resources) t.amount[i] = a;
  for (const [i, hh] of save.heights ?? []) t.height[i] = hh;
  const w = new World(t, save.mode);
  unpackBits(save.explored, w.explored);
  w.credits = save.mode === 'sandbox' ? Infinity : (save.credits ?? 0);
  w.tick = save.tick;
  for (const se of save.entities) {
    const e = w.spawnBuilding(se.kind, se.x, se.y, se.rot, se.id);
    const tf = w.tf.get(e)!;
    tf.builtAt = -1000;
    if (se.belt) Object.assign(w.belts.get(e)!, { items: [...se.belt.items], pos: [...se.belt.pos] });
    if (se.crafter) Object.assign(w.crafters.get(e)!, se.crafter);
    if (se.drill) Object.assign(w.drills.get(e)!, se.drill);
    if (se.storage) Object.assign(w.storages.get(e)!, se.storage);
    if (se.inserter) Object.assign(w.inserters.get(e)!, { filter: null, limit: null, ...se.inserter });
    if (se.off) w.disabled.add(e);
    if (se.fluid) Object.assign(w.fluids.get(e)!, se.fluid);
    if (se.sensor) Object.assign(w.sensors.get(e)!, se.sensor);
    if (se.seller) Object.assign(w.sellers.get(e)!, se.seller);
    if (se.tunnel) Object.assign(w.tunnels.get(e)!, { mode: se.tunnel.mode, partner: se.tunnel.partner, items: [...se.tunnel.items], pos: [...se.tunnel.pos] });
    if (se.splitter) Object.assign(w.splitters.get(e)!, { buf: [...se.splitter.buf], cursor: se.splitter.cursor, filter: se.splitter.filter });
    if (se.generator) Object.assign(w.generators.get(e)!, se.generator);
  }
  w.reg.peekNextId = Math.max(w.reg.peekNextId, save.nextId);
  w.stats.load(save.stats);
  for (const m of save.milestones) w.milestonesDone.add(m);
  w.builtTotal = { ...save.builtTotal };
  if (save.research) w.research = { done: new Set(save.research.done), active: save.research.active, delivered: { ...save.research.delivered } };
  w.market = { ...(save.market ?? {}) };
  if (save.events) w.events = structuredClone(save.events);
  if (save.mega) w.mega = structuredClone(save.mega);
  if (save.contracts) w.contracts = JSON.parse(JSON.stringify(save.contracts));
  if (save.scenario) w.scenario = { ...save.scenario };
  return w;
}
