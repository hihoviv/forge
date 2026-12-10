import type { Entity } from '../../core/types';
import { BUILDING } from '../../data/buildings';
import { ITEM } from '../../data/items';
import { RECIPE, type RecipeDef } from '../../data/recipes';
import { RESOURCE_BY_INDEX } from '../../data/resources';
import { DT } from '../constants';
import type { CrafterC, UtilTracker } from '../components';
import { pushToTile } from '../transfer';
import { drawFluid } from './fluids';
import type { World } from '../world';

const UTIL_WINDOW = 60;

function rollUtil(u: UtilTracker, ticksPerSecond: number): void {
  u.hist.push(u.acc / ticksPerSecond);
  if (u.hist.length > UTIL_WINDOW) u.hist.shift();
  u.acc = 0;
}

export function utilisation(u: UtilTracker): number {
  if (!u.hist.length) return 0;
  return u.hist.reduce((a, b) => a + b, 0) / u.hist.length;
}

export function drillSystem(w: World): void {
  for (const [e, d] of w.drills.entries()) {
    if (w.isOff(e)) {
      d.status = 'off';
      continue;
    }
    const t = w.tf.get(e)!;
    const def = BUILDING[t.kind].drill!;
    if (d.out.length >= def.outCap) {
      d.status = 'blocked';
      continue;
    }
    // find next non-empty tile, round-robin over the footprint
    const n = t.w * t.h;
    let tile = -1;
    for (let k = 0; k < n; k++) {
      const c = (d.cursor + k) % n;
      const i = w.idx(t.x + (c % t.w), t.y + Math.floor(c / t.w));
      const r = w.terrain.resource[i];
      if (r && w.terrain.amount[i] > 0 && RESOURCE_BY_INDEX[r]?.item) {
        tile = i;
        d.cursor = c;
        break;
      }
    }
    if (tile < 0) {
      if (d.status !== 'depleted') w.notify('warn', 'Excavator Drill: deposit exhausted', t.x + 1, t.y + 1);
      d.status = 'depleted';
      continue;
    }
    d.status = 'working';
    d.util.acc++;
    d.progress += DT * w.bonus('miningSpeed');
    if (d.progress >= def.miningTime - 1e-9) {
      d.progress -= def.miningTime;
      const item = w.mineTile(tile);
      if (item) {
        d.out.push(item);
        d.mined++;
        w.stats.produced(item, 1);
        w.stats.flow('@mine', item, 1);
      }
      d.cursor = (d.cursor + 1) % n;
    }
  }
}

export function crafterSystem(w: World): void {
  for (const [e, c] of w.crafters.entries()) {
    if (w.isOff(e)) {
      c.status = 'off';
      continue;
    }
    const def = BUILDING[w.tf.get(e)!.kind].crafter!;
    const recipe = c.recipe ? RECIPE[c.recipe] : null;
    if (!recipe) {
      c.status = 'no_recipe';
      c.missing = [];
      continue;
    }
    let started = false;
    if (!c.working) {
      const blocked = recipe.outputs.some((o) => (c.outputs[o.item] ?? 0) + o.amount > def.outCap);
      if (blocked) {
        c.status = 'blocked';
        continue;
      }
      const missing = recipe.inputs.filter((s) => (c.inputs[s.item] ?? 0) < s.amount).map((s) => s.item);
      if (recipe.fluidIn && !drawFluid(w, e, recipe.fluidIn.item, recipe.fluidIn.amount, true)) missing.push(recipe.fluidIn.item);
      c.missing = missing;
      if (missing.length) {
        c.status = 'starved';
        continue;
      }
      for (const s of recipe.inputs) {
        c.inputs[s.item] -= s.amount;
        w.stats.consumed(s.item, s.amount, recipe.outputs[0].item);
      }
      if (recipe.fluidIn) {
        drawFluid(w, e, recipe.fluidIn.item, recipe.fluidIn.amount, false);
        w.stats.consumed(recipe.fluidIn.item, recipe.fluidIn.amount, recipe.outputs[0].item);
      }
      c.working = true;
      c.progress = 0;
      started = true;
    }
    if (def.electric) {
      // power was allocated before crafters ran; a craft started this tick draws from the next tick
      if (started) {
        c.status = 'working';
        continue;
      }
      if (c.power <= 0) {
        c.status = 'no_power';
        continue;
      }
      c.status = 'working';
      c.util.acc += c.power;
      c.progress += DT * def.speed * c.power * w.bonus('craftSpeed');
      if (c.progress >= recipe.time - 1e-9) finishCraft(w, c, recipe);
      continue;
    }
    // burner: draw energy from the firebox
    const need = def.powerKW * 1000 * DT;
    if (c.energy < need) {
      if (c.fuelItem && c.fuelCount > 0) {
        c.fuelCount--;
        c.energy += ITEM[c.fuelItem].fuel!;
        w.stats.consumed(c.fuelItem, 1, '@fuel');
        if (c.fuelCount === 0) c.fuelItem = null;
      }
    }
    if (c.energy < need) {
      c.status = 'no_fuel';
      continue;
    }
    c.energy -= need;
    c.status = 'working';
    c.util.acc++;
    c.progress += DT * def.speed * w.bonus('craftSpeed');
    if (c.progress >= recipe.time - 1e-9) finishCraft(w, c, recipe);
  }
}

function finishCraft(w: World, c: CrafterC, recipe: RecipeDef): void {
  for (const o of recipe.outputs) {
    c.outputs[o.item] = (c.outputs[o.item] ?? 0) + o.amount;
    w.stats.produced(o.item, o.amount);
  }
  c.crafted++;
  c.working = false;
  c.progress = 0;
}

/** Machines push finished goods out of their output ports onto belts or straight into neighbouring machines. */
export function outputSystem(w: World): void {
  for (const [e, d] of w.drills.entries()) {
    if (!d.out.length) continue;
    const t = w.tf.get(e)!;
    for (const p of t.outPorts) {
      if (!d.out.length) break;
      if (pushToTile(w, d.out[0], p.x, p.y, p.dir, 0, false)) d.out.shift();
    }
  }
  for (const [e, c] of w.crafters.entries()) {
    const t = w.tf.get(e)!;
    const keys = Object.keys(c.outputs).filter((k) => c.outputs[k] > 0);
    if (!keys.length) continue;
    for (const p of t.outPorts) {
      for (let k = 0; k < keys.length; k++) {
        const item = keys[(c.outCursor + k) % keys.length];
        if (c.outputs[item] <= 0) continue;
        if (pushToTile(w, item, p.x, p.y, p.dir, 0, false)) {
          c.outputs[item]--;
          if (c.outputs[item] === 0) delete c.outputs[item];
          c.outCursor++;
          break;
        }
      }
    }
  }
}

export function machineSecond(w: World, ticksPerSecond: number): void {
  for (const d of w.drills.values()) rollUtil(d.util, ticksPerSecond);
  for (const c of w.crafters.values()) rollUtil(c.util, ticksPerSecond);
}

export function isMachine(w: World, e: Entity): boolean {
  return w.drills.has(e) || w.crafters.has(e) || w.generators.has(e);
}
