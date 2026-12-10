import type { Entity } from '../core/types';
import { DIR_NAMES } from '../core/types';
import { BUILDING } from '../data/buildings';
import { itemName } from '../data/items';
import { RECIPE } from '../data/recipes';
import type { World } from '../sim/world';

export type Tone = 'good' | 'warn' | 'bad' | 'idle';

export interface Explanation {
  label: string;
  tone: Tone;
  detail: string;
}

/** Human-readable reason for a building's current state, derived from simulation state only. */
export function explain(w: World, e: Entity): Explanation {
  const t = w.tf.get(e);
  if (!t) return { label: 'Removed', tone: 'idle', detail: '' };
  const def = BUILDING[t.kind];
  const c = w.crafters.get(e);
  if (c) {
    const r = c.recipe ? RECIPE[c.recipe] : null;
    switch (c.status) {
      case 'working':
        return { label: 'Working', tone: 'good', detail: `Producing ${r?.name}.` };
      case 'no_recipe':
        return c.auto
          ? { label: 'Idle', tone: 'idle', detail: 'Waiting for ore. The furnace selects its recipe from the first ore delivered to an input port (orange).' }
          : { label: 'No recipe', tone: 'warn', detail: 'Choose what to produce in the recipe list below.' };
      case 'starved':
        return {
          label: 'Input starved',
          tone: 'warn',
          detail: `Missing ${c.missing.map((m) => `${r!.inputs.find((s) => s.item === m)!.amount}× ${itemName(m)}`).join(', ')} for the next cycle. Feed it by belt into an orange input port, or with a Robotic Arm.`,
        };
      case 'no_fuel':
        return { label: 'No fuel', tone: 'bad', detail: `The firebox is empty. Deliver Coal (it burns ${def.crafter!.powerKW} kW). Coal can share the ore belt or arrive through the second input port.` };
      case 'blocked':
        return { label: 'Output blocked', tone: 'bad', detail: `Output buffer is full (${def.crafter!.outCap}). Connect a belt leading away from the teal output port, or unload it with a Robotic Arm.` };
      default:
        return { label: c.status, tone: 'idle', detail: '' };
    }
  }
  const d = w.drills.get(e);
  if (d) {
    switch (d.status) {
      case 'working':
        return { label: 'Mining', tone: 'good', detail: 'Extracting ore from the deposit beneath.' };
      case 'blocked':
        return { label: 'Output blocked', tone: 'bad', detail: `Holding ${d.out.length} ore with nowhere to send it. Place a belt or machine input in front of the teal output port (${DIR_NAMES[t.outPorts[0].dir]} side).` };
      case 'depleted':
        return { label: 'Deposit exhausted', tone: 'bad', detail: 'No ore left under this drill. Demolish it (full refund) and rebuild on a fresh deposit.' };
      default:
        return { label: d.status, tone: 'idle', detail: '' };
    }
  }
  const ins = w.inserters.get(e);
  if (ins) {
    switch (ins.status) {
      case 'working':
        return { label: 'Working', tone: 'good', detail: ins.held ? `Carrying ${itemName(ins.held)}.` : 'Returning to pick up.' };
      case 'no_source':
        return { label: 'Nothing to pick', tone: 'warn', detail: 'The tile behind the arm (orange) has no items to take.' };
      case 'no_target':
        return { label: 'Target refuses', tone: 'bad', detail: 'The tile in front (teal) cannot accept any available item — it is full, missing, or does not use it.' };
      default:
        return { label: 'Waiting', tone: 'idle', detail: '' };
    }
  }
  const b = w.belts.get(e);
  if (b) {
    if (b.blocked > 30) return { label: 'Backed up', tone: 'bad', detail: 'Items reach the end of this belt and cannot move on. Check what it feeds.' };
    if (b.moved > 0) return { label: 'Flowing', tone: 'good', detail: `${b.moved} items/s passed in the last second (max 7.5).` };
    return { label: b.items.length ? 'Stationary' : 'Empty', tone: 'idle', detail: '' };
  }
  if (w.sellers.has(e)) return { label: 'Accepting freight', tone: 'good', detail: 'Belts delivering into any side are sold at market prices.' };
  if (w.storages.has(e)) return { label: 'Storing', tone: 'good', detail: 'Accepts belts on every side. Use a Robotic Arm to unload.' };
  return { label: '', tone: 'idle', detail: '' };
}
