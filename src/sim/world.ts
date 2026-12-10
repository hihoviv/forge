import { MEGA_STAGES, newMegaState, type MegaState } from '../data/megaproject';
import { eventMult, newEventState, type EventState } from './events';
import { Registry } from '../core/ecs';
import { DX, DY, NO_ENTITY, type Dir, type Entity } from '../core/types';
import { BUILDING } from '../data/buildings';
import { ITEM } from '../data/items';
import { RECIPE } from '../data/recipes';
import { RESOURCE_BY_INDEX } from '../data/resources';
import { LOCKED_BUILDINGS, LOCKED_RECIPES, RESEARCH_BY_ID, researchFor } from '../data/research';
import type { ScenarioState } from './scenario';
import { fluidsTouching, netFor, newFluidState, oilUnder, rebuildFluids, returnFluid, type FluidC, type FluidState } from './systems/fluids';
import type { BeltC, CrafterC, DrillC, GeneratorC, InserterC, PoleC, SellerC, SplitterC, StorageC, Transform, TunnelC, SensorC } from './components';
import type { PowerState } from './systems/power';
import { newContractState, type ContractState } from './contracts';
import { newUtil } from './components';
import { DAY_TICKS, EXPLORE_RADIUS, H_MOUNTAIN, H_WATER, LEVEL_COST, STARTING_CREDITS, TICK_RATE, TREE_CLEAR_COST } from './constants';
import { footprint, worldPorts } from './geometry';
import { Stats } from './stats';
import type { TerrainData } from './worldgen';

export type GameMode = 'career' | 'sandbox';

export type WorldEvent =
  | { type: 'built'; e: Entity }
  | { type: 'removed'; e: Entity; kind: string; x: number; y: number; w: number; h: number }
  | { type: 'changed'; e: Entity }
  | { type: 'trees'; tiles: number[] }
  | { type: 'explored'; x0: number; y0: number; x1: number; y1: number }
  | { type: 'resource'; tile: number }
  | { type: 'terrain'; x0: number; y0: number; x1: number; y1: number }
  | { type: 'notify'; level: 'info' | 'warn' | 'good'; text: string; x?: number; y?: number }
  | { type: 'milestone'; id: string }
  | { type: 'power' }
  | { type: 'research'; id: string; done: boolean }
  | { type: 'scenario'; result: 'won' | 'lost' }
  | { type: 'mega'; stage: number; done: boolean };

export interface PlacementCheck {
  ok: boolean;
  reason: string;
  cost: number;
  trees: number;
  /** terrain preparation: target level and number of tiles that must be raised/lowered */
  level: number;
  leveled: number;
  /** tiles of the footprint with their individual validity (for the preview overlay) */
  tiles: { x: number; y: number; ok: boolean }[];
}

/** fractional price drop per unit sold */
export const MARKET_IMPACT = 0.0004;
/** per-second recovery toward base price (time constant 150 s) */
export const MARKET_RECOVERY = 1 - Math.exp(-1 / 150);
export const MARKET_FLOOR = 0.35;

/** Depletion visual thresholds — the renderer is told when a tile crosses one. */
const RESOURCE_TIERS = [0, 150, 500];

export class World {
  readonly size: number;
  readonly terrain: TerrainData;
  readonly explored: Uint8Array;
  /** tile → entity id occupying it (spatial index) */
  readonly grid: Int32Array;

  readonly reg = new Registry();
  readonly tf = this.reg.store<Transform>('transform');
  readonly belts = this.reg.store<BeltC>('belt');
  readonly crafters = this.reg.store<CrafterC>('crafter');
  readonly drills = this.reg.store<DrillC>('drill');
  readonly storages = this.reg.store<StorageC>('storage');
  readonly inserters = this.reg.store<InserterC>('inserter');
  readonly sellers = this.reg.store<SellerC>('seller');
  readonly generators = this.reg.store<GeneratorC>('generator');
  readonly poles = this.reg.store<PoleC>('pole');
  readonly splitters = this.reg.store<SplitterC>('splitter');
  readonly tunnels = this.reg.store<TunnelC>('tunnel');
  readonly sensors = this.reg.store<SensorC>('sensor');
  readonly fluids = this.reg.store<FluidC>('fluid');

  credits: number;
  tick = 0;
  readonly stats = new Stats();
  readonly milestonesDone = new Set<string>();
  /** count of buildings ever constructed, per kind (milestones) */
  builtTotal: Record<string, number> = {};

  /** belts in downstream-first processing order */
  beltOrder: Entity[] = [];
  topologyDirty = true;
  /** electric networks, rebuilt when poles or powered buildings change */
  power: PowerState = { networks: [], netOf: new Map(), wires: [] };
  powerDirty = true;

  /** research progress (career); sandbox has everything unlocked */
  research = { done: new Set<string>(), active: null as string | null, delivered: {} as Record<string, number> };
  /** market saturation multiplier per item (1 = base price) */
  market: Record<string, number> = {};
  /** the Grand Observatory megaproject (one per world) */
  mega: MegaState = newMegaState();
  /** timed price swings (career) */
  events: EventState = newEventState();
  contracts: ContractState = newContractState();
  /** active challenge scenario (career rules), or null */
  scenario: ScenarioState | null = null;
  /** machines switched off by the player */
  disabled = new Set<Entity>();
  fluidNet: FluidState = newFluidState();
  fluidDirty = false;
  /** machines currently held by a logic sensor (recomputed by sensorSystem) */
  logicOff = new Set<Entity>();

  /** switched off by the player or held by a sensor */
  isOff(e: Entity): boolean {
    return this.disabled.has(e) || this.logicOff.has(e);
  }

  private listeners: ((e: WorldEvent) => void)[] = [];

  constructor(terrain: TerrainData, readonly mode: GameMode = 'career') {
    this.terrain = terrain;
    this.size = terrain.size;
    this.explored = new Uint8Array(this.size * this.size);
    this.grid = new Int32Array(this.size * this.size);
    this.credits = mode === 'sandbox' ? Infinity : STARTING_CREDITS;
    // sandbox is for building freely: the whole map starts surveyed
    if (mode === 'sandbox') this.explored.fill(1);
    else this.explore(terrain.spawnX, terrain.spawnY, 30);
  }

  get seed(): number {
    return this.terrain.seed;
  }

  // ---------------------------------------------------------------- events
  on(fn: (e: WorldEvent) => void): () => void {
    this.listeners.push(fn);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== fn);
    };
  }
  emit(ev: WorldEvent): void {
    for (const l of this.listeners) l(ev);
  }
  notify(level: 'info' | 'warn' | 'good', text: string, x?: number, y?: number): void {
    this.emit({ type: 'notify', level, text, x, y });
  }

  // ---------------------------------------------------------------- tiles
  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.size && y < this.size;
  }
  isWater(x: number, y: number): boolean {
    return this.terrain.height[this.idx(x, y)] === H_WATER;
  }
  idx(x: number, y: number): number {
    return y * this.size + x;
  }
  entityAt(x: number, y: number): Entity {
    return this.inBounds(x, y) ? this.grid[y * this.size + x] : NO_ENTITY;
  }
  heightAt(x: number, y: number): number {
    return this.inBounds(x, y) ? this.terrain.height[y * this.size + x] : 0;
  }

  /** fraction of the day 0..1 (0.5 = noon) */
  get timeOfDay(): number {
    return ((this.tick / DAY_TICKS) + 0.3) % 1;
  }
  get seconds(): number {
    return this.tick / TICK_RATE;
  }

  explore(cx: number, cy: number, r: number): void {
    const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(this.size - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(this.size - 1, Math.ceil(cy + r));
    let changed = false;
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const i = y * this.size + x;
        if (!this.explored[i] && (x - cx) ** 2 + (y - cy) ** 2 <= r * r) {
          this.explored[i] = 1;
          changed = true;
        }
      }
    if (changed) this.emit({ type: 'explored', x0, y0, x1, y1 });
  }

  canAfford(cost: number): boolean {
    return this.mode === 'sandbox' || this.credits >= cost;
  }
  spend(cost: number): void {
    if (this.mode === 'sandbox' || cost === 0) return;
    this.credits -= cost;
    this.stats.expense(cost);
  }
  earn(value: number): void {
    if (this.mode === 'sandbox') return;
    this.credits += value;
  }
  private debtWarnedAt = -Infinity;
  /** running costs may take the balance below zero; construction is then blocked until it recovers */
  payUpkeep(value: number): void {
    if (this.mode === 'sandbox' || value <= 0) return;
    const was = this.credits;
    this.credits -= value;
    this.stats.upkeep(value);
    if (was >= 0 && this.credits < 0 && this.tick - this.debtWarnedAt > 60 * TICK_RATE) {
      this.debtWarnedAt = this.tick;
      this.notify('warn', 'In debt: running costs exceed income. Sell goods or demolish idle machines (full refund) to recover.');
    }
  }
  /** return previously spent credits (demolition, cancelled research) */
  earnRefund(value: number): void {
    if (this.mode === 'sandbox') return;
    this.credits += value;
    this.stats.refund(value);
  }

  // ---------------------------------------------------------------- placement
  checkPlacement(kind: string, x: number, y: number, rot: Dir, ignore: Entity = NO_ENTITY): PlacementCheck {
    const def = BUILDING[kind];
    const { w, h } = footprint(def, rot);
    const tiles: PlacementCheck['tiles'] = [];
    let reason = '';
    if (!this.isBuildingUnlocked(kind)) reason = `Requires research: ${researchFor('building', kind)?.name}`;
    if (BUILDING[kind]?.mega && [...this.tf.values()].some((t) => BUILDING[t.kind].mega)) reason ||= 'Only one Grand Observatory can be built';
    let trees = 0;
    let ore = 0;
    const levelCount = [0, 0, 0, 0, 0];
    for (let dy = 0; dy < h; dy++)
      for (let dx = 0; dx < w; dx++) {
        const tx = x + dx, ty = y + dy;
        let ok = true;
        if (!this.inBounds(tx, ty)) {
          ok = false;
          reason ||= 'Outside the map';
        } else {
          const i = this.idx(tx, ty);
          const ht = this.terrain.height[i];
          if (!this.explored[i]) { ok = false; reason ||= 'Unexplored territory — build nearby to survey it'; }
          else if (ht === H_WATER) { ok = false; reason ||= 'Cannot build on water'; }
          else if (ht === H_MOUNTAIN) { ok = false; reason ||= 'Mountain terrain is too steep'; }
          else if (this.grid[i] !== NO_ENTITY && this.grid[i] !== ignore) { ok = false; reason ||= 'Tile is occupied'; }
          if (ht >= 1 && ht <= 3) levelCount[ht]++;
          if (this.terrain.tree[i]) trees++;
          const r = this.terrain.resource[i];
          if (r && RESOURCE_BY_INDEX[r]?.item && this.terrain.amount[i] > 0) ore++;
        }
        tiles.push({ x: tx, y: ty, ok });
      }
    // terrain preparation: level uneven ground to the most common height (ties → higher)
    let level = 0;
    for (let l = 1; l <= 3; l++) if (levelCount[l] >= levelCount[level] && levelCount[l] > 0) level = l;
    const leveled = levelCount.reduce((a, n, l) => (l >= 1 && l <= 3 && l !== level ? a + n : a), 0);
    if (leveled > 0 && ignore !== NO_ENTITY) {
      // rotating in place never re-levels terrain
      reason ||= 'Footprint spans uneven ground';
      for (const t of tiles) if (this.inBounds(t.x, t.y) && this.terrain.height[this.idx(t.x, t.y)] !== level) t.ok = false;
    }
    if (!reason && def.drill && ore === 0) {
      reason = 'No mineable deposit under the drill';
      for (const t of tiles) t.ok = false;
    }
    if (!reason && def.fluid) {
      const blockAll = (why: string) => {
        reason = why;
        for (const t of tiles) t.ok = false;
      };
      if (def.fluid.role === 'pumpjack' && oilUnder(this, x, y, w, h) === 0) blockAll('Place the pumpjack over a crude oil seep');
      else if (def.fluid.role === 'pump') {
        let wet = false;
        for (let dy = -1; dy <= h; dy++)
          for (let dx = -1; dx <= w; dx++)
            if ((dx < 0 || dx >= w) !== (dy < 0 || dy >= h) && this.inBounds(x + dx, y + dy) && this.isWater(x + dx, y + dy)) wet = true;
        if (!wet) blockAll('An offshore pump must touch water');
      }
      if (!reason) {
        const touching = fluidsTouching(this, tiles, ignore);
        const names = [...touching].map((f) => ITEM[f].name);
        if (touching.size > 1) blockAll(`Would mix ${names.join(' and ')} — keep the networks apart`);
        else if (def.fluid.output && touching.size === 1 && !touching.has(def.fluid.output)) blockAll(`That pipe network already holds ${names[0]}`);
      }
    }
    const cost = def.cost + trees * TREE_CLEAR_COST + leveled * LEVEL_COST;
    if (!reason && !this.canAfford(cost)) reason = `Insufficient credits (need ¢${cost.toLocaleString()})`;
    return { ok: reason === '', reason, cost, trees, level, leveled, tiles };
  }

  /** Build without validation or payment (used by placement after checks, and by save loading). */
  spawnBuilding(kind: string, x: number, y: number, rot: Dir, id?: Entity): Entity {
    const def = BUILDING[kind];
    const { w, h } = footprint(def, rot);
    const e = this.reg.create(id);
    this.tf.set(e, {
      kind,
      x,
      y,
      rot,
      w,
      h,
      inPorts: worldPorts(kind, x, y, rot, 'inputs'),
      outPorts: worldPorts(kind, x, y, rot, 'outputs'),
      builtAt: this.tick,
    });
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) this.grid[this.idx(x + dx, y + dy)] = e;
    if (def.belt) {
      this.belts.set(e, { dir: rot, speed: def.belt.speed, items: [], pos: [], shape: 'straight', movedAcc: 0, moved: 0, blockedAcc: 0, blocked: 0 });
      this.topologyDirty = true;
    }
    if (def.crafter) {
      this.crafters.set(e, {
        recipe: null,
        auto: def.crafter.categories.includes('smelting'),
        inputs: {},
        outputs: {},
        working: false,
        progress: 0,
        fuelItem: null,
        fuelCount: 0,
        energy: 0,
        status: 'no_recipe',
        missing: [],
        crafted: 0,
        outCursor: 0,
        util: newUtil(),
        power: 0,
      });
      if (def.crafter.electric) this.powerDirty = true;
    }
    if (def.generator) {
      this.generators.set(e, { fuelItem: null, fuelCount: 0, energy: 0, loadKW: 0, status: 'unconnected', supplied: 0, util: newUtil() });
      this.powerDirty = true;
    }
    if (def.tunnel) {
      this.tunnels.set(e, { dir: rot, mode: 'in', partner: 0, items: [], pos: [] });
      // when restoring a save (explicit id) the saved pairing is applied instead
      if (id === undefined) this.pairTunnel(e);
    }
    if (def.fluid) {
      this.fluids.set(e, { fluid: null, amount: 0, acc: 0, status: 'idle', produced: 0, busy: 0 });
      this.fluidDirty = true;
    }
    if (def.sensor) this.sensors.set(e, { dir: rot, item: null, op: '<', threshold: 50, value: 0, out: true });
    if (def.splitter) this.splitters.set(e, { dir: rot, buf: [], cursor: 0, filter: null, movedAcc: 0, moved: 0, lastMove: -1e9 });
    if (def.pole) {
      this.poles.set(e, { net: -1 });
      this.powerDirty = true;
    }
    if (def.drill) this.drills.set(e, { progress: 0, out: [], cursor: 0, status: 'working', mined: 0, util: newUtil() });
    if (def.storage) this.storages.set(e, { items: {} });
    if (def.inserter) this.inserters.set(e, { dir: rot, arm: 0, held: null, state: 'to_pick', status: 'waiting', moved: 0, filter: null, limit: null });
    if (def.seller) this.sellers.set(e, { sold: {}, revenue: 0 });
    // neighbours' belt shapes may change
    this.topologyDirty = true;
    return e;
  }

  /** Validated, paid construction. Returns the new entity or null. */
  build(kind: string, x: number, y: number, rot: Dir): Entity | null {
    const chk = this.checkPlacement(kind, x, y, rot);
    if (!chk.ok) return null;
    const def = BUILDING[kind];
    const { w, h } = footprint(def, rot);
    const removed: number[] = [];
    for (let dy = 0; dy < h; dy++)
      for (let dx = 0; dx < w; dx++) {
        const i = this.idx(x + dx, y + dy);
        if (this.terrain.tree[i]) {
          this.terrain.tree[i] = 0;
          removed.push(i);
        }
      }
    if (removed.length) this.emit({ type: 'trees', tiles: removed });
    if (chk.leveled > 0) {
      for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) this.terrain.height[this.idx(x + dx, y + dy)] = chk.level;
      this.emit({ type: 'terrain', x0: x - 1, y0: y - 1, x1: x + w, y1: y + h });
    }
    this.spend(chk.cost);
    const e = this.spawnBuilding(kind, x, y, rot);
    this.builtTotal[kind] = (this.builtTotal[kind] ?? 0) + 1;
    this.explore(x + w / 2, y + h / 2, EXPLORE_RADIUS + Math.max(w, h));
    this.emit({ type: 'built', e });
    return e;
  }

  /** Items currently held inside an entity (destroyed on demolition). */
  contents(e: Entity): Record<string, number> {
    const out: Record<string, number> = {};
    const add = (k: string, n: number) => {
      if (n > 0) out[k] = (out[k] ?? 0) + n;
    };
    const b = this.belts.get(e);
    if (b) for (const it of b.items) add(it, 1);
    const c = this.crafters.get(e);
    if (c) {
      for (const [k, n] of Object.entries(c.inputs)) add(k, n);
      for (const [k, n] of Object.entries(c.outputs)) add(k, n);
      if (c.fuelItem) add(c.fuelItem, c.fuelCount);
    }
    const d = this.drills.get(e);
    if (d) for (const it of d.out) add(it, 1);
    const g = this.generators.get(e);
    if (g?.fuelItem) add(g.fuelItem, g.fuelCount);
    const sp = this.splitters.get(e);
    if (sp) for (const it of sp.buf) add(it, 1);
    const tn = this.tunnels.get(e);
    if (tn) for (const it of tn.items) add(it, 1);
    const s = this.storages.get(e);
    if (s) for (const [k, n] of Object.entries(s.items)) add(k, n);
    const ins = this.inserters.get(e);
    if (ins?.held) add(ins.held, 1);
    // a network's pool is reported once, by its lowest-id member
    if (this.fluids.has(e)) {
      if (this.fluidDirty) rebuildFluids(this);
      const net = netFor(this, e);
      if (net && net.members[0] === e && net.fluid) add(net.fluid, net.amount);
    }
    return out;
  }

  demolish(e: Entity, refund = true): boolean {
    const t = this.tf.get(e);
    if (!t) return false;
    const def = BUILDING[t.kind];
    for (const [item, n] of Object.entries(this.contents(e))) this.stats.destroyed(item, n);
    for (let dy = 0; dy < t.h; dy++) for (let dx = 0; dx < t.w; dx++) this.grid[this.idx(t.x + dx, t.y + dy)] = NO_ENTITY;
    if (refund) this.earnRefund(def.cost);
    const tu = this.tunnels.get(e);
    if (tu?.partner) {
      const pt = this.tunnels.get(tu.partner);
      if (pt) {
        // items underground live on the entrance; if the exit goes, they are destroyed with it
        if (pt.mode === 'in') {
          for (const it of pt.items) this.stats.destroyed(it, 1);
          pt.items = [];
          pt.pos = [];
        }
        pt.partner = 0;
        pt.mode = 'in';
        this.emit({ type: 'changed', e: tu.partner });
      }
    }
    const { kind, x, y, w, h } = t;
    if (this.fluids.has(e)) {
      // the building's share of its network's fluid is lost with it
      if (this.fluidDirty) rebuildFluids(this);
      const net = netFor(this, e);
      if (net && net.fluid && net.amount > 0) {
        const share = Math.floor((net.amount * BUILDING[kind].fluid!.cap) / net.cap);
        if (share > 0) {
          this.stats.destroyed(net.fluid, share);
          net.amount -= share;
        }
      }
      this.fluidDirty = true;
    }
    this.disabled.delete(e);
    this.logicOff.delete(e);
    this.reg.destroy(e);
    this.topologyDirty = true;
    this.powerDirty = true;
    this.emit({ type: 'removed', e, kind, x, y, w, h });
    return true;
  }

  /** Rotate in place, keeping contents. Fails if the rotated footprint is blocked. */
  rotate(e: Entity, rot: Dir): boolean {
    const t = this.tf.get(e);
    if (!t) return false;
    // tunnel pairs are directional: demolish and rebuild instead
    if (this.tunnels.has(e)) return false;
    const def = BUILDING[t.kind];
    const fp = footprint(def, rot);
    // free the old footprint temporarily so the check ignores ourselves
    const chk = this.checkPlacement(t.kind, t.x, t.y, rot, e);
    const okIgnoringCost = chk.tiles.every((tt) => tt.ok);
    if (!okIgnoringCost) return false;
    for (let dy = 0; dy < t.h; dy++) for (let dx = 0; dx < t.w; dx++) this.grid[this.idx(t.x + dx, t.y + dy)] = NO_ENTITY;
    t.rot = rot;
    t.w = fp.w;
    t.h = fp.h;
    t.inPorts = worldPorts(t.kind, t.x, t.y, rot, 'inputs');
    t.outPorts = worldPorts(t.kind, t.x, t.y, rot, 'outputs');
    for (let dy = 0; dy < t.h; dy++) for (let dx = 0; dx < t.w; dx++) this.grid[this.idx(t.x + dx, t.y + dy)] = e;
    const b = this.belts.get(e);
    if (b) b.dir = rot;
    const ins = this.inserters.get(e);
    if (ins) ins.dir = rot;
    const sn = this.sensors.get(e);
    if (sn) sn.dir = rot;
    if (this.fluids.has(e)) this.fluidDirty = true;
    const sp = this.splitters.get(e);
    if (sp) sp.dir = rot;
    this.topologyDirty = true;
    this.powerDirty = true;
    this.emit({ type: 'changed', e });
    return true;
  }

  // ------------------------------------------------------------- research
  isBuildingUnlocked(kind: string): boolean {
    if (this.mode === 'sandbox' || !LOCKED_BUILDINGS.has(kind)) return true;
    return this.research.done.has(researchFor('building', kind)!.id);
  }
  isRecipeUnlocked(id: string): boolean {
    if (this.mode === 'sandbox' || !LOCKED_RECIPES.has(id)) return true;
    return this.research.done.has(researchFor('recipe', id)!.id);
  }
  canStartResearch(id: string): string {
    const r = RESEARCH_BY_ID[id];
    if (!r) return 'Unknown project';
    if (this.research.done.has(id)) return 'Already researched';
    if (this.research.active) return 'Another project is in progress';
    const missing = r.requires.filter((q) => !this.research.done.has(q));
    if (missing.length) return `Requires ${missing.map((m) => RESEARCH_BY_ID[m].name).join(', ')}`;
    if (!this.canAfford(r.credits)) return `Needs ¢${r.credits.toLocaleString()}`;
    return '';
  }
  startResearch(id: string): boolean {
    if (this.canStartResearch(id)) return false;
    this.spend(RESEARCH_BY_ID[id].credits);
    this.research.active = id;
    this.research.delivered = {};
    this.emit({ type: 'research', id, done: false });
    return true;
  }
  /** Abandon the active project. Credits are refunded; delivered samples are spent. */
  cancelResearch(): void {
    const id = this.research.active;
    if (!id) return;
    this.earnRefund(RESEARCH_BY_ID[id].credits);
    this.research.active = null;
    this.research.delivered = {};
    this.emit({ type: 'research', id, done: false });
  }
  /** Lab intake: does the active project still need this item? */
  labWants(item: string): boolean {
    const id = this.research.active;
    if (!id) return false;
    const need = RESEARCH_BY_ID[id].samples[item] ?? 0;
    return (this.research.delivered[item] ?? 0) < need;
  }
  megaWants(item: string): boolean {
    const st = MEGA_STAGES[this.mega.stage];
    return !!st && (this.mega.delivered[item] ?? 0) < (st.needs[item] ?? 0);
  }
  megaDeliver(item: string): void {
    const st = MEGA_STAGES[this.mega.stage];
    this.mega.delivered[item] = (this.mega.delivered[item] ?? 0) + 1;
    this.stats.consumed(item, 1, '@project');
    if (Object.entries(st.needs).every(([k, n]) => (this.mega.delivered[k] ?? 0) >= n)) {
      this.mega.stage++;
      this.mega.delivered = {};
      if (this.mode === 'career') {
        this.earn(st.reward);
        this.stats.reward(st.reward);
      }
      const last = this.mega.stage >= MEGA_STAGES.length;
      if (last) this.mega.completedAt = this.tick;
      this.emit({ type: 'mega', stage: this.mega.stage, done: last });
      this.notify('good', last ? 'The Grand Observatory is complete!' : `Observatory stage complete: ${st.name}${this.mode === 'career' ? ` (+¢${st.reward.toLocaleString()})` : ''}`);
    }
  }
  labDeliver(item: string): void {
    const id = this.research.active!;
    this.research.delivered[item] = (this.research.delivered[item] ?? 0) + 1;
    this.stats.consumed(item, 1, '@research');
    const r = RESEARCH_BY_ID[id];
    if (Object.entries(r.samples).every(([k, n]) => (this.research.delivered[k] ?? 0) >= n)) {
      this.research.done.add(id);
      this.research.active = null;
      this.research.delivered = {};
      this.emit({ type: 'research', id, done: true });
      this.notify('good', `Research complete: ${r.name}`);
    }
  }
  bonus(kind: 'miningSpeed' | 'craftSpeed'): number {
    let m = 1;
    for (const id of this.research.done) m *= RESEARCH_BY_ID[id]?.bonus?.[kind] ?? 1;
    return m;
  }

  /** Find an unpaired entrance behind a new tunnel piece; if found, this piece becomes its exit. */
  pairTunnel(e: Entity): void {
    const t = this.tf.get(e)!;
    const tu = this.tunnels.get(e)!;
    const o = this.findTunnelEntrance(t.x, t.y, tu.dir, e);
    if (!o) return;
    const ot = this.tunnels.get(o)!;
    ot.partner = e;
    tu.partner = o;
    tu.mode = 'out';
    this.emit({ type: 'changed', e: o });
  }

  /** The unpaired entrance a tunnel piece at (x,y) facing `dir` would pair with (0 if none). */
  findTunnelEntrance(x: number, y: number, dir: Dir, self: Entity = NO_ENTITY): Entity {
    const gap = BUILDING.tunnel.tunnel!.maxGap;
    for (let k = 1; k <= gap + 1; k++) {
      const o = this.entityAt(x - DX[dir] * k, y - DY[dir] * k);
      if (o === self) continue;
      const ot = this.tunnels.get(o);
      if (!ot || ot.dir !== dir) continue;
      // the nearest same-direction tunnel decides
      return ot.mode === 'in' && !ot.partner ? o : NO_ENTITY;
    }
    return NO_ENTITY;
  }

  /** underground length in tiles between an entrance and its exit */
  tunnelLength(e: Entity): number {
    const tu = this.tunnels.get(e)!;
    const a = this.tf.get(e)!, b = this.tf.get(tu.partner);
    return b ? Math.abs(a.x - b.x) + Math.abs(a.y - b.y) : 0;
  }

  /** Why a belt cannot be swapped to another tier in place (null = it can). */
  beltSwapBlocked(e: Entity, kind: string): string | null {
    const t = this.tf.get(e);
    const def = BUILDING[kind];
    if (!t || !this.belts.has(e) || !def?.belt) return 'Not a belt';
    if (t.kind === kind) return 'Already that belt';
    if (!this.isBuildingUnlocked(kind)) return `Requires research: ${researchFor('building', kind)!.name}`;
    const diff = def.cost - BUILDING[t.kind].cost;
    if (diff > 0 && !this.canAfford(diff)) return `Insufficient credits (need ¢${diff.toLocaleString()})`;
    return null;
  }

  /** Swap a belt to another tier in place: keeps direction and the items on it; pays/refunds the cost difference. */
  setBeltKind(e: Entity, kind: string): boolean {
    if (this.beltSwapBlocked(e, kind)) return false;
    const t = this.tf.get(e)!;
    const diff = BUILDING[kind].cost - BUILDING[t.kind].cost;
    if (diff > 0) this.spend(diff);
    else if (diff < 0) this.earnRefund(-diff);
    t.kind = kind;
    this.belts.get(e)!.speed = BUILDING[kind].belt!.speed;
    this.emit({ type: 'changed', e });
    return true;
  }

  setEnabled(e: Entity, on: boolean): void {
    if (on === !this.disabled.has(e)) return;
    if (on) this.disabled.delete(e);
    else this.disabled.add(e);
    this.emit({ type: 'changed', e });
  }

  setFilter(e: Entity, item: string | null): void {
    const sp = this.splitters.get(e);
    if (!sp || sp.filter === item) return;
    sp.filter = item;
    this.emit({ type: 'changed', e });
  }

  setRecipe(e: Entity, recipe: string | null): void {
    const c = this.crafters.get(e);
    if (!c || c.recipe === recipe) return;
    if (recipe && !this.isRecipeUnlocked(recipe)) return;
    // ingredients of the old recipe are returned to the output buffer so they are not lost
    for (const [k, n] of Object.entries(c.inputs)) if (n > 0) c.outputs[k] = (c.outputs[k] ?? 0) + n;
    if (c.working) {
      // abandon the in-progress craft: refund its ingredients too
      const old = c.recipe ? RECIPE[c.recipe] : null;
      if (old) {
        for (const s of old.inputs) {
          c.outputs[s.item] = (c.outputs[s.item] ?? 0) + s.amount;
          this.stats.unconsumed(s.item, s.amount, old.outputs[0].item);
        }
        if (old.fluidIn) {
          // fluid goes back into the pipes if there is room; whatever does not fit is vented
          const back = returnFluid(this, e, old.fluidIn.item, old.fluidIn.amount);
          if (back > 0) this.stats.unconsumed(old.fluidIn.item, back, old.outputs[0].item);
          if (back < old.fluidIn.amount) {
            this.stats.unconsumed(old.fluidIn.item, old.fluidIn.amount - back, old.outputs[0].item);
            this.stats.destroyed(old.fluidIn.item, old.fluidIn.amount - back);
          }
        }
      }
    }
    c.inputs = {};
    c.working = false;
    c.progress = 0;
    c.recipe = recipe;
    this.emit({ type: 'changed', e });
  }

  /** Decrement a resource tile; emits a render event when a visual tier is crossed. */
  mineTile(i: number): string | null {
    const r = RESOURCE_BY_INDEX[this.terrain.resource[i]];
    if (!r?.item || this.terrain.amount[i] <= 0) return null;
    const before = this.terrain.amount[i];
    const after = before - 1;
    this.terrain.amount[i] = after;
    for (const tier of RESOURCE_TIERS) if (before > tier && after <= tier) this.emit({ type: 'resource', tile: i });
    return r.item;
  }

  /** current market price: base price × saturation (selling a lot of one item depresses its price) */
  itemPrice(item: string): number {
    return (ITEM[item]?.price ?? 0) * (this.market[item] ?? 1) * eventMult(this, item);
  }
  /** called for every unit sold */
  marketSold(item: string): void {
    this.market[item] = Math.max(MARKET_FLOOR, (this.market[item] ?? 1) * (1 - MARKET_IMPACT));
  }
  /** once per second: prices recover toward base */
  marketSecond(): void {
    for (const k of Object.keys(this.market)) {
      const m = this.market[k] + (1 - this.market[k]) * MARKET_RECOVERY;
      if (m > 0.9995) delete this.market[k];
      else this.market[k] = m;
    }
  }
}
