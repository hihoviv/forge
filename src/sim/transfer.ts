import { DIR_NAMES, DX, DY, opposite, type Dir, type Entity } from '../core/types';
import { BUILDING } from '../data/buildings';
import { ITEM } from '../data/items';
import { RECIPE, recipesFor } from '../data/recipes';
import { BELT_SPACING, DT } from './constants';
import type { BeltC, CrafterC, StorageC } from './components';
import type { World } from './world';
import { tunnelAccept } from './systems/tunnels';
import { contractDeliver } from './contracts';

/**
 * Item hand-off rules. Every transfer between two entities goes through here so that
 * conservation is guaranteed: an item is either accepted (and removed by the caller)
 * or refused (and stays where it was).
 */

export function inputCap(amount: number): number {
  return amount * 3;
}

function crafterAccept(w: World, e: Entity, c: CrafterC, item: string, simulate: boolean): boolean {
  const def = BUILDING[w.tf.get(e)!.kind].crafter!;
  const recipe = c.recipe ? RECIPE[c.recipe] : null;
  if (recipe) {
    const inp = recipe.inputs.find((s) => s.item === item);
    if (inp) {
      if ((c.inputs[item] ?? 0) >= inputCap(inp.amount)) return false;
      if (!simulate) c.inputs[item] = (c.inputs[item] ?? 0) + 1;
      return true;
    }
  }
  const idef = ITEM[item];
  if (idef?.fuel && def.fuelSlots > 0) {
    if (c.fuelCount >= def.fuelSlots || (c.fuelItem !== null && c.fuelItem !== item)) return false;
    if (!simulate) {
      c.fuelItem = item;
      c.fuelCount++;
    }
    return true;
  }
  if (c.auto && !c.working && Object.values(c.inputs).every((n) => n === 0)) {
    const r = recipesFor(def.categories).find((x) => w.isRecipeUnlocked(x.id) && x.inputs.some((s) => s.item === item));
    if (r) {
      if (!simulate) {
        if (c.recipe !== r.id) {
          c.recipe = r.id;
          w.emit({ type: 'changed', e });
        }
        c.inputs = { [item]: 1 };
      }
      return true;
    }
  }
  return false;
}

export function storageUsedSlots(s: StorageC): number {
  let used = 0;
  for (const [k, n] of Object.entries(s.items)) if (n > 0) used += Math.ceil(n / (ITEM[k]?.stack ?? 50));
  return used;
}

function storageAccept(w: World, e: Entity, s: StorageC, item: string, simulate: boolean): boolean {
  const slots = BUILDING[w.tf.get(e)!.kind].storage!.slots;
  const n = s.items[item] ?? 0;
  const stack = ITEM[item]?.stack ?? 50;
  if (n % stack === 0 && storageUsedSlots(s) >= slots) return false;
  if (!simulate) s.items[item] = n + 1;
  return true;
}

function splitterAccept(w: World, e: Entity, item: string, simulate: boolean): boolean {
  const sp = w.splitters.get(e)!;
  if (sp.buf.length >= BUILDING[w.tf.get(e)!.kind].splitter!.buffer) return false;
  if (!simulate) sp.buf.push(item);
  return true;
}

/** Accept an item into a building, ignoring port geometry (robotic arms use this). */
export function acceptItem(w: World, e: Entity, item: string, simulate: boolean): boolean {
  const c = w.crafters.get(e);
  if (c) return crafterAccept(w, e, c, item, simulate);
  const s = w.storages.get(e);
  if (s) return storageAccept(w, e, s, item, simulate);
  if (w.splitters.has(e)) return splitterAccept(w, e, item, simulate);
  if (BUILDING[w.tf.get(e)!.kind].mega) {
    if (!w.megaWants(item)) return false;
    if (!simulate) w.megaDeliver(item);
    return true;
  }
  if (BUILDING[w.tf.get(e)!.kind].lab) {
    if (!w.labWants(item)) return false;
    if (!simulate) w.labDeliver(item);
    return true;
  }
  const g = w.generators.get(e);
  if (g) {
    const slots = BUILDING[w.tf.get(e)!.kind].generator!.fuelSlots;
    if (!ITEM[item]?.fuel || g.fuelCount >= slots || (g.fuelItem !== null && g.fuelItem !== item)) return false;
    if (!simulate) {
      g.fuelItem = item;
      g.fuelCount++;
    }
    return true;
  }
  const sel = w.sellers.get(e);
  if (sel) {
    if (contractDeliver(w, item, simulate)) {
      if (!simulate) sel.sold[item] = (sel.sold[item] ?? 0) + 1;
      return true;
    }
    const price = w.itemPrice(item);
    if (price <= 0) return false;
    if (!simulate) {
      sel.sold[item] = (sel.sold[item] ?? 0) + 1;
      sel.revenue += price;
      w.stats.sold(item, 1, price);
      w.earn(price);
      w.marketSold(item);
    }
    return true;
  }
  return false;
}

/** Item travelling from (fx,fy) in direction `dir` enters building `e` through a port. */
export function insertViaPort(w: World, e: Entity, item: string, fx: number, fy: number, dir: Dir, simulate: boolean): boolean {
  const t = w.tf.get(e)!;
  const tx = fx + DX[dir], ty = fy + DY[dir];
  if (!BUILDING[t.kind].acceptsAnySide) {
    const back = opposite(dir);
    if (!t.inPorts.some((p) => p.x === tx && p.y === ty && p.dir === back)) return false;
  }
  return acceptItem(w, e, item, simulate);
}

/** Insert at an arbitrary position of a belt if there is a gap. */
export function beltInsertAt(b: BeltC, item: string, pos: number, simulate: boolean): boolean {
  let at = b.items.length;
  for (let i = 0; i < b.pos.length; i++) {
    if (Math.abs(b.pos[i] - pos) < BELT_SPACING - 1e-9) return false;
    if (b.pos[i] < pos && at === b.items.length) at = i;
  }
  if (!simulate) {
    b.items.splice(at, 0, item);
    b.pos.splice(at, 0, pos);
  }
  return true;
}

/** Does an item travelling in `dir` enter belt `b` at its start (straight on, or the open end of a curve)? */
export function entersStart(b: BeltC, dir: Dir): boolean {
  return b.dir === dir || (b.shape === 'left' && dir === ((b.dir + 1) & 3)) || (b.shape === 'right' && dir === ((b.dir + 3) & 3));
}

/**
 * Item travelling in `dir` arrives at belt `b`.
 * Straight-on (or into the open end of a curve) → enters at the start (with `overflow` carry-over).
 * From the side → side-loads at the midpoint.
 */
export function beltAccept(b: BeltC, item: string, dir: Dir, overflow: number, simulate: boolean): boolean {
  if (b.dir === opposite(dir)) return false;
  if (entersStart(b, dir)) {
    const n = b.pos.length;
    let p = Math.max(0, overflow);
    if (n > 0) p = Math.min(p, b.pos[n - 1] - BELT_SPACING);
    // sub-tick entry: an item may join up to one tick of travel "early" (slightly behind the tile start),
    // exactly as a belt-to-belt seam carries overflow — otherwise entry rounds up to whole ticks and a
    // fast belt fed from a single point would fall short of speed / spacing
    if (p < -b.speed * DT - 1e-9) return false;
    if (!simulate) {
      b.items.push(item);
      b.pos.push(p);
    }
    return true;
  }
  return beltInsertAt(b, item, 0.5, simulate);
}

/** Push an item from tile (fx,fy) in `dir` into whatever is on the neighbouring tile. */
export function pushToTile(w: World, item: string, fx: number, fy: number, dir: Dir, overflow: number, simulate: boolean): boolean {
  const tx = fx + DX[dir], ty = fy + DY[dir];
  const e = w.entityAt(tx, ty);
  if (!e) return false;
  const b = w.belts.get(e);
  if (b) return beltAccept(b, item, dir, overflow, simulate);
  if (w.inserters.has(e)) return false;
  const sp = w.splitters.get(e);
  if (sp) return sp.dir === dir && splitterAccept(w, e, item, simulate);
  if (w.tunnels.has(e)) return tunnelAccept(w, e, item, dir, overflow, simulate);
  return insertViaPort(w, e, item, fx, fy, dir, simulate);
}

/**
 * Why a belt at (x,y) moving `dir` cannot hand items to the building in front of it, or null if it can
 * (or if what is in front is not a building: open ground, another belt, an arm).
 */
export function feedProblem(w: World, x: number, y: number, dir: Dir): string | null {
  const tx = x + DX[dir], ty = y + DY[dir];
  if (!w.inBounds(tx, ty)) return null;
  const e = w.entityAt(tx, ty);
  if (!e || w.belts.has(e) || w.inserters.has(e) || w.tunnels.has(e)) return null;
  const t = w.tf.get(e)!;
  const def = BUILDING[t.kind];
  if (w.splitters.has(e)) return w.splitters.get(e)!.dir === dir ? null : `${def.name} only takes items entering from its back`;
  if (def.acceptsAnySide) return null;
  const back = opposite(dir);
  if (t.inPorts.some((p) => p.x === tx && p.y === ty && p.dir === back)) return null;
  if (!t.inPorts.length) return `${def.name} has no inputs — items cannot enter it`;
  const sides = [...new Set(t.inPorts.map((p) => DIR_NAMES[p.dir]))].join(' / ');
  return `Not an input: ${def.name} only accepts at the orange arrows (${sides} side)`;
}
