import { DX, DY, type Entity } from '../../core/types';
import { BUILDING } from '../../data/buildings';
import { RESOURCE_BY_INDEX } from '../../data/resources';
import { DT } from '../constants';
import type { World } from '../world';

/**
 * Fluid networks. Pipes and fluid buildings that touch (4-neighbour, any side) form one network
 * holding one fluid in a shared pool. This is a pooled model: pressure and pipe length are not
 * simulated; a network's capacity is the sum of its members' capacities. All amounts are whole
 * units so the conservation tests stay exact.
 */
export interface FluidNetwork {
  fluid: string | null;
  amount: number;
  cap: number;
  members: Entity[];
  /** units produced / consumed since the last second, and per-second history (newest last) */
  prodAcc: number;
  consAcc: number;
  hist: { prod: number; cons: number }[];
}

export interface FluidState {
  networks: FluidNetwork[];
  netOf: Map<Entity, number>;
}

export interface FluidC {
  /** this member's share of its network (only authoritative between rebuilds and in saves) */
  fluid: string | null;
  amount: number;
  /** pumps / pumpjacks: fractional production carried between ticks */
  acc: number;
  status: 'working' | 'idle' | 'full' | 'mixed' | 'no_water' | 'depleted' | 'off';
  produced: number;
  /** ticks spent producing since the last second (running costs) */
  busy: number;
}

export function newFluidState(): FluidState {
  return { networks: [], netOf: new Map() };
}

/** Fluid entities adjacent to `e`'s footprint. */
export function fluidNeighbours(w: World, e: Entity): Entity[] {
  const t = w.tf.get(e)!;
  const out = new Set<Entity>();
  for (let dy = 0; dy < t.h; dy++)
    for (let dx = 0; dx < t.w; dx++)
      for (let d = 0; d < 4; d++) {
        const n = w.entityAt(t.x + dx + DX[d], t.y + dy + DY[d]);
        if (n && n !== e && w.fluids.has(n)) out.add(n);
      }
  return [...out];
}

/**
 * The fluids present in the networks a building at the given tiles would join; used to refuse
 * placements that would connect two networks holding different fluids.
 */
export function fluidsTouching(w: World, tiles: { x: number; y: number }[], self = 0): Set<string> {
  if (w.fluidDirty) rebuildFluids(w);
  const found = new Set<string>();
  const inFoot = new Set(tiles.map((p) => `${p.x},${p.y}`));
  for (const p of tiles)
    for (let d = 0; d < 4; d++) {
      const x = p.x + DX[d], y = p.y + DY[d];
      if (inFoot.has(`${x},${y}`)) continue;
      const n = w.entityAt(x, y);
      if (!n || n === self || !w.fluids.has(n)) continue;
      const net = w.fluidNet.networks[w.fluidNet.netOf.get(n) ?? -1];
      if (net?.fluid && net.amount > 0) found.add(net.fluid);
    }
  return found;
}

/** Write the pools back into members' shares (before saving). */
export function syncFluidShares(w: World): void {
  if (w.fluidDirty) rebuildFluids(w);
  distribute(w);
}

/** Write each network's pool back into its members (proportional to capacity, whole units). */
function distribute(w: World): void {
  for (const n of w.fluidNet.networks) {
    // members may have been demolished since the network was built: share over the survivors only
    const live = n.members.filter((m) => w.fluids.has(m));
    const capLive = live.reduce((a, m) => a + BUILDING[w.tf.get(m)!.kind].fluid!.cap, 0);
    let left = n.amount;
    live.forEach((m, i) => {
      const f = w.fluids.get(m)!;
      const cap = BUILDING[w.tf.get(m)!.kind].fluid!.cap;
      const share = i === live.length - 1 ? left : Math.min(left, Math.floor((n.amount * cap) / capLive));
      f.amount = share;
      f.fluid = share > 0 ? n.fluid : null;
      left -= share;
    });
    if (!live.length && n.amount > 0 && n.fluid) w.stats.destroyed(n.fluid, n.amount);
  }
}

/** Rebuild networks from adjacency, conserving every unit of fluid. */
export function rebuildFluids(w: World): void {
  distribute(w);
  const st = w.fluidNet;
  const oldHist = new Map<Entity, FluidNetwork['hist']>();
  for (const n of st.networks) for (const m of n.members) oldHist.set(m, n.hist);
  st.networks = [];
  st.netOf.clear();
  for (const e of w.fluids.keys()) {
    if (st.netOf.has(e)) continue;
    const net: FluidNetwork = { fluid: null, amount: 0, cap: 0, members: [], prodAcc: 0, consAcc: 0, hist: oldHist.get(e) ?? [] };
    const idx = st.networks.length;
    st.networks.push(net);
    const stack = [e];
    st.netOf.set(e, idx);
    while (stack.length) {
      const m = stack.pop()!;
      net.members.push(m);
      net.cap += BUILDING[w.tf.get(m)!.kind].fluid!.cap;
      for (const n of fluidNeighbours(w, m))
        if (!st.netOf.has(n)) {
          st.netOf.set(n, idx);
          stack.push(n);
        }
    }
    net.members.sort((a, b) => a - b);
    for (const m of net.members) {
      const f = w.fluids.get(m)!;
      if (f.amount <= 0) continue;
      if (net.fluid && f.fluid !== net.fluid) {
        // placement refuses mixing; if it happens anyway (e.g. an old save) the minority fluid is vented
        w.stats.destroyed(f.fluid!, f.amount);
        continue;
      }
      net.fluid = f.fluid;
      net.amount += f.amount;
    }
    // a demolition can shrink capacity below the pool: vent the excess, honestly accounted
    if (net.amount > net.cap) {
      w.stats.destroyed(net.fluid!, net.amount - net.cap);
      net.amount = net.cap;
    }
    if (net.amount === 0) net.fluid = null;
  }
  w.fluidDirty = false;
}

export function netFor(w: World, e: Entity): FluidNetwork | null {
  const i = w.fluidNet.netOf.get(e);
  return i === undefined ? null : w.fluidNet.networks[i];
}

/** Take `n` units of `fluid` from the network `e` belongs to. */
export function drawFluid(w: World, e: Entity, fluid: string, n: number, simulate: boolean): boolean {
  const net = netFor(w, e);
  if (!net || net.fluid !== fluid || net.amount < n) return false;
  if (!simulate) {
    net.amount -= n;
    net.consAcc += n;
    if (net.amount === 0) net.fluid = null;
  }
  return true;
}

/** Put `n` units back (an abandoned craft); returns how many fit. */
export function returnFluid(w: World, e: Entity, fluid: string, n: number): number {
  const net = netFor(w, e);
  if (!net || (net.fluid && net.fluid !== fluid)) return 0;
  const k = Math.min(n, net.cap - net.amount);
  if (k > 0) {
    net.fluid = fluid;
    net.amount += k;
  }
  return k;
}

function touchesWater(w: World, e: Entity): boolean {
  const t = w.tf.get(e)!;
  for (let dy = -1; dy <= t.h; dy++)
    for (let dx = -1; dx <= t.w; dx++) {
      const x = t.x + dx, y = t.y + dy;
      if ((dx < 0 || dx >= t.w) !== (dy < 0 || dy >= t.h) && w.inBounds(x, y) && w.isWater(x, y)) return true;
    }
  return false;
}

/** Producers push fluid into their networks. */
export function fluidSystem(w: World): void {
  if (w.fluidDirty) rebuildFluids(w);
  for (const [e, f] of w.fluids.entries()) {
    const t = w.tf.get(e)!;
    const def = BUILDING[t.kind].fluid!;
    if (def.role !== 'pump' && def.role !== 'pumpjack') continue;
    if (w.isOff(e)) {
      f.status = 'off';
      continue;
    }
    const net = netFor(w, e)!;
    const out = def.output!;
    if (net.fluid && net.fluid !== out && net.amount > 0) {
      f.status = 'mixed';
      continue;
    }
    if (def.role === 'pump' && !touchesWater(w, e)) {
      f.status = 'no_water';
      continue;
    }
    if (def.role === 'pumpjack' && oilUnder(w, t.x, t.y, t.w, t.h) === 0) {
      f.status = 'depleted';
      f.acc = 0;
      continue;
    }
    if (net.amount >= net.cap) {
      f.status = 'full';
      continue;
    }
    f.acc += def.rate! * DT;
    let units = Math.floor(f.acc);
    if (units <= 0) {
      f.status = 'working';
      f.busy++;
      continue;
    }
    units = Math.min(units, net.cap - net.amount);
    if (def.role === 'pumpjack') units = Math.min(units, drainOil(w, e, units));
    if (units <= 0) {
      f.status = 'depleted';
      f.acc = 0;
      continue;
    }
    f.acc -= units;
    net.fluid = out;
    net.amount += units;
    net.prodAcc += units;
    f.produced += units;
    f.busy++;
    w.stats.produced(out, units);
    w.stats.flow('@mine', out, units);
    f.status = 'working';
  }
}

/** Remove up to n units from the oil tiles under a pumpjack; returns what was available. */
function drainOil(w: World, e: Entity, n: number): number {
  const t = w.tf.get(e)!;
  let got = 0;
  for (let dy = 0; dy < t.h && got < n; dy++)
    for (let dx = 0; dx < t.w && got < n; dx++) {
      const i = w.idx(t.x + dx, t.y + dy);
      if (RESOURCE_BY_INDEX[w.terrain.resource[i]]?.id !== 'oil') continue;
      const k = Math.min(n - got, w.terrain.amount[i]);
      if (k <= 0) continue;
      w.terrain.amount[i] -= k;
      got += k;
      if (w.terrain.amount[i] === 0) w.emit({ type: 'resource', tile: i });
    }
  return got;
}

export function fluidSecond(w: World): void {
  for (const n of w.fluidNet.networks) {
    n.hist.push({ prod: n.prodAcc, cons: n.consAcc });
    if (n.hist.length > 60) n.hist.shift();
    n.prodAcc = 0;
    n.consAcc = 0;
  }
}

/** Oil remaining under a footprint (pumpjack placement / inspector). */
export function oilUnder(w: World, x: number, y: number, wd: number, ht: number): number {
  let s = 0;
  for (let dy = 0; dy < ht; dy++)
    for (let dx = 0; dx < wd; dx++) {
      if (!w.inBounds(x + dx, y + dy)) continue;
      const i = w.idx(x + dx, y + dy);
      if (RESOURCE_BY_INDEX[w.terrain.resource[i]]?.id === 'oil') s += w.terrain.amount[i];
    }
  return s;
}
