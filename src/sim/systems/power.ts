import type { Entity } from '../../core/types';
import { BUILDING } from '../../data/buildings';
import { ITEM } from '../../data/items';
import { DT } from '../constants';
import type { World } from '../world';

/**
 * Electric grid.
 *
 * Poles within `reach` of each other are wired into one network (union–find).
 * A generator or electric machine joins a network when its footprint overlaps the
 * supply area of any of that network's poles. Every tick, before crafters run:
 *   demand   = Σ powerKW of electric crafters that are mid-craft
 *   capacity = Σ maxKW of generators that have (or can load) fuel
 *   satisfaction = min(1, capacity / demand)
 * Machines then progress at speed × satisfaction and generators burn exactly the
 * energy delivered (shared in proportion to their capacity), so fuel use is tied
 * to real consumption.
 */
export interface PowerNetwork {
  id: number;
  poles: Entity[];
  generators: Entity[];
  consumers: Entity[];
  demandKW: number;
  capacityKW: number;
  deliveredKW: number;
  satisfaction: number;
  /** last 60 s of delivered / demanded kW (one sample per second) */
  hist: { delivered: number; demand: number; capacity: number }[];
  /** per-second accumulators */
  acc: { delivered: number; demand: number; capacity: number };
}

export interface PowerState {
  networks: PowerNetwork[];
  /** generator / consumer / pole → network id */
  netOf: Map<Entity, number>;
  /** pole-to-pole wires for the renderer */
  wires: [Entity, Entity][];
}

export function poleReach(kind: string): number {
  return BUILDING[kind].pole?.reach ?? 0;
}

/** Can two poles at these tile coordinates be wired? (Euclidean, tile centres) */
export function poleLinked(ax: number, ay: number, bx: number, by: number, reach: number): boolean {
  const dx = ax - bx, dy = ay - by;
  return dx * dx + dy * dy <= reach * reach;
}

export function rebuildPower(w: World): void {
  const poles = [...w.poles.keys()];
  const parent = new Map<Entity, Entity>(poles.map((p) => [p, p]));
  const find = (a: Entity): Entity => {
    let r = a;
    while (parent.get(r) !== r) r = parent.get(r)!;
    let c = a;
    while (parent.get(c) !== r) {
      const n = parent.get(c)!;
      parent.set(c, r);
      c = n;
    }
    return r;
  };
  const wires: [Entity, Entity][] = [];
  for (let i = 0; i < poles.length; i++) {
    const a = w.tf.get(poles[i])!;
    const ra = poleReach(a.kind);
    for (let j = i + 1; j < poles.length; j++) {
      const b = w.tf.get(poles[j])!;
      if (!poleLinked(a.x, a.y, b.x, b.y, Math.min(ra, poleReach(b.kind)))) continue;
      wires.push([poles[i], poles[j]]);
      const r1 = find(poles[i]), r2 = find(poles[j]);
      if (r1 !== r2) parent.set(r1, r2);
    }
  }
  // keep histories of networks that survive (matched by any shared pole)
  const oldHist = new Map<Entity, PowerNetwork>();
  for (const n of w.power.networks) for (const p of n.poles) oldHist.set(p, n);

  const byRoot = new Map<Entity, PowerNetwork>();
  const networks: PowerNetwork[] = [];
  const netOf = new Map<Entity, number>();
  for (const p of poles) {
    const r = find(p);
    let n = byRoot.get(r);
    if (!n) {
      n = { id: networks.length, poles: [], generators: [], consumers: [], demandKW: 0, capacityKW: 0, deliveredKW: 0, satisfaction: 0, hist: [], acc: { delivered: 0, demand: 0, capacity: 0 } };
      const prev = oldHist.get(p);
      if (prev) n.hist = prev.hist;
      byRoot.set(r, n);
      networks.push(n);
    }
    n.poles.push(p);
    netOf.set(p, n.id);
    w.poles.get(p)!.net = n.id;
  }
  // attach machines: first pole (lowest id network) whose supply area overlaps the footprint
  const attach = (e: Entity, list: 'generators' | 'consumers') => {
    const t = w.tf.get(e)!;
    for (const p of poles) {
      const pt = w.tf.get(p)!;
      const s = BUILDING[pt.kind].pole!.supply;
      if (pt.x + s < t.x || pt.x - s > t.x + t.w - 1 || pt.y + s < t.y || pt.y - s > t.y + t.h - 1) continue;
      const n = networks[netOf.get(p)!];
      n[list].push(e);
      netOf.set(e, n.id);
      return;
    }
  };
  for (const e of w.generators.keys()) attach(e, 'generators');
  for (const [e] of w.crafters.entries()) if (BUILDING[w.tf.get(e)!.kind].crafter!.electric) attach(e, 'consumers');
  w.power = { networks, netOf, wires };
  w.powerDirty = false;
  w.emit({ type: 'power' });
}

function canGenerate(w: World, e: Entity): boolean {
  if (w.disabled.has(e)) return false;
  const g = w.generators.get(e)!;
  return g.energy > 0 || g.fuelCount > 0;
}

export function powerSystem(w: World): void {
  if (w.powerDirty) rebuildPower(w);
  // unconnected machines get nothing
  for (const [e, c] of w.crafters.entries()) if (!w.power.netOf.has(e) && BUILDING[w.tf.get(e)!.kind].crafter!.electric) c.power = 0;
  for (const [e, g] of w.generators.entries()) {
    if (!w.power.netOf.has(e)) {
      g.status = 'unconnected';
      g.loadKW = 0;
    }
  }
  for (const n of w.power.networks) {
    let demand = 0;
    for (const e of n.consumers) {
      const c = w.crafters.get(e)!;
      if (c.working && !w.disabled.has(e)) demand += BUILDING[w.tf.get(e)!.kind].crafter!.powerKW;
    }
    let capacity = 0;
    for (const e of n.generators) if (canGenerate(w, e)) capacity += BUILDING[w.tf.get(e)!.kind].generator!.maxKW;
    const sat = demand > 0 ? Math.min(1, capacity / demand) : capacity > 0 ? 1 : 0;
    const delivered = Math.min(demand, capacity);
    n.demandKW = demand;
    n.capacityKW = capacity;
    n.deliveredKW = delivered;
    n.satisfaction = sat;
    n.acc.delivered += delivered;
    n.acc.demand += demand;
    n.acc.capacity += capacity;
    for (const e of n.consumers) {
      const c = w.crafters.get(e)!;
      c.power = c.working && !w.disabled.has(e) ? sat : 0;
    }
    // burn fuel for exactly the energy delivered
    for (const e of n.generators) {
      const g = w.generators.get(e)!;
      if (!canGenerate(w, e)) {
        g.status = w.disabled.has(e) ? 'off' : 'no_fuel';
        g.loadKW = 0;
        continue;
      }
      const max = BUILDING[w.tf.get(e)!.kind].generator!.maxKW;
      const kw = capacity > 0 ? (delivered * max) / capacity : 0;
      g.loadKW = kw;
      g.status = kw > 0 ? 'working' : 'idle';
      let need = kw * 1000 * DT;
      g.supplied += need;
      if (kw > 0) g.util.acc += kw / max;
      while (need > 0) {
        if (g.energy <= 0) {
          if (!g.fuelItem || g.fuelCount <= 0) break;
          g.fuelCount--;
          g.energy += ITEM[g.fuelItem].fuel!;
          w.stats.consumed(g.fuelItem, 1);
          if (g.fuelCount === 0) g.fuelItem = null;
        }
        const take = Math.min(need, g.energy);
        g.energy -= take;
        need -= take;
      }
    }
  }
}

export function powerSecond(w: World, ticksPerSecond: number): void {
  for (const n of w.power.networks) {
    n.hist.push({ delivered: n.acc.delivered / ticksPerSecond, demand: n.acc.demand / ticksPerSecond, capacity: n.acc.capacity / ticksPerSecond });
    if (n.hist.length > 60) n.hist.shift();
    n.acc = { delivered: 0, demand: 0, capacity: 0 };
  }
  for (const g of w.generators.values()) {
    g.util.hist.push(g.util.acc / ticksPerSecond);
    if (g.util.hist.length > 60) g.util.hist.shift();
    g.util.acc = 0;
  }
}
