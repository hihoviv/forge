import { feedProblem } from '../sim/transfer';
import { fmtNum } from './format';
import { BELT_SPACING } from '../sim/constants';
import type { Dir, Entity } from '../core/types';
import { DIR_NAMES, DX, DY } from '../core/types';
import { BUILDING } from '../data/buildings';
import { ITEM, itemName } from '../data/items';
import { MEGA_STAGES } from '../data/megaproject';
import { RECIPE } from '../data/recipes';
import { RESEARCH_BY_ID } from '../data/research';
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
  if (w.disabled.has(e)) return { label: 'Switched off', tone: 'idle', detail: 'Turned off by you. It keeps its contents and draws no power or fuel. Use “Turn on” to resume.' };
  if (w.logicOff.has(e))
    return { label: 'Held by sensor', tone: 'warn', detail: 'A Logic Sensor within 4 tiles has a condition that is currently false, so this machine is paused. It resumes automatically when the condition is met again.' };
  const fl = w.fluids.get(e);
  if (fl && (def.fluid?.role === 'pump' || def.fluid?.role === 'pumpjack')) {
    const out = itemName(def.fluid.output!);
    switch (fl.status) {
      case 'working':
        return { label: 'Pumping', tone: 'good', detail: `Producing ${def.fluid.rate! * 60} ${out}/min into its pipe network.` };
      case 'full':
        return { label: 'Network full', tone: 'warn', detail: `The pipe network is full — nothing is drawing ${out} fast enough. Add consumers or a Storage Tank.` };
      case 'mixed':
        return { label: 'Wrong fluid', tone: 'bad', detail: `Its pipe network already holds another fluid. Keep ${out} on its own pipes.` };
      case 'no_water':
        return { label: 'No water', tone: 'bad', detail: 'An offshore pump must touch a water tile.' };
      case 'depleted':
        return { label: 'Seep dry', tone: 'bad', detail: 'The oil seep under this pumpjack is exhausted. Move it to another seep.' };
      case 'off':
        return { label: 'Switched off', tone: 'idle', detail: '' };
      default:
        return { label: 'Starting', tone: 'idle', detail: '' };
    }
  }
  if (fl) {
    const net = w.fluidNet.networks[w.fluidNet.netOf.get(e) ?? -1];
    if (def.fluid?.role === 'pipe' || def.fluid?.role === 'tank')
      return net?.fluid
        ? { label: itemName(net.fluid), tone: 'good', detail: `Network holds ${Math.floor(net.amount)} of ${net.cap} units.` }
        : { label: 'Empty', tone: 'idle', detail: 'Connect a pump or pumpjack to fill this network.' };
  }
  const sn = w.sensors.get(e);
  if (sn) {
    if (!sn.item) return { label: 'Not configured', tone: 'idle', detail: 'Choose an item and a condition in the inspector. The sensor reads the building behind it.' };
    const cond = `${itemName(sn.item)} ${sn.op} ${sn.threshold}`;
    return sn.out
      ? { label: 'Condition met', tone: 'good', detail: `${cond} is true (reading ${sn.value}). Machines within 4 tiles may run.` }
      : { label: 'Holding machines', tone: 'warn', detail: `${cond} is false (reading ${sn.value}). Machines within 4 tiles are paused until it becomes true.` };
  }
  const c = w.crafters.get(e);
  if (c) {
    const r = c.recipe ? RECIPE[c.recipe] : null;
    switch (c.status) {
      case 'working': {
        if (def.crafter?.electric && c.working && c.power < 0.999)
          return { label: 'Low power', tone: 'warn', detail: `Producing ${r?.name} at ${Math.round(c.power * 100)}% speed — its network demands more than its generators can supply. Add generators or fuel.` };
        return { label: 'Working', tone: 'good', detail: `Producing ${r?.name}.` };
      }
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
      case 'no_power': {
        const n = w.power.netOf.get(e);
        if (n === undefined)
          return { label: 'Not connected', tone: 'bad', detail: 'No Power Pole supply area covers this machine. Place a pole (key 9) within 3 tiles and wire it to a generator.' };
        return { label: 'No power', tone: 'bad', detail: 'Its network has no fuelled generator. Deliver coal to a Coal Generator on this network.' };
      }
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
  const g = w.generators.get(e);
  if (g) {
    const max = def.generator!.maxKW;
    switch (g.status) {
      case 'working':
        return { label: 'Generating', tone: 'good', detail: `Supplying ${Math.round(g.loadKW)} of ${max} kW. Fuel burns only for the power actually drawn.` };
      case 'idle':
        return { label: 'Standby', tone: 'idle', detail: 'Fuelled and connected, but nothing on its network is drawing power.' };
      case 'no_fuel':
        return { label: 'No fuel', tone: 'bad', detail: 'Deliver Coal by belt into any side or with a Robotic Arm.' };
      case 'unconnected':
        return { label: 'Not connected', tone: 'bad', detail: 'Place a Power Pole (key 9) so that its 7×7 supply area overlaps this generator.' };
    }
  }
  if (w.poles.has(e)) {
    const n = w.power.networks[w.power.netOf.get(e) ?? -1];
    if (!n) return { label: '', tone: 'idle', detail: '' };
    if (!n.generators.length) return { label: 'No generator', tone: 'warn', detail: 'This network has no generator. Wire it to a pole near a Coal Generator.' };
    if (n.capacityKW === 0) return { label: 'Dark', tone: 'bad', detail: 'All generators on this network are out of fuel.' };
    if (n.satisfaction < 0.999) return { label: 'Overloaded', tone: 'warn', detail: `Demand ${Math.round(n.demandKW)} kW exceeds capacity ${Math.round(n.capacityKW)} kW — machines run at ${Math.round(n.satisfaction * 100)}%.` };
    return { label: 'Energised', tone: 'good', detail: `${n.poles.length} poles · ${n.consumers.length} machines · ${n.generators.length} generators.` };
  }
  if (def.lab) {
    const id = w.research.active;
    if (!id) return { label: 'No active project', tone: 'warn', detail: 'Open Research (T) and start a project. The lab then accepts the sample items it needs.' };
    const r = RESEARCH_BY_ID[id];
    const need = Object.entries(r.samples).filter(([k, n]) => (w.research.delivered[k] ?? 0) < n).map(([k, n]) => `${n - (w.research.delivered[k] ?? 0)}× ${itemName(k)}`);
    return { label: `Researching ${r.name}`, tone: 'good', detail: `Still needs ${need.join(', ')}. Belt them into any side.` };
  }
  const tn = w.tunnels.get(e);
  if (tn) {
    if (!tn.partner) return { label: 'Unpaired entrance', tone: 'warn', detail: 'Place a second Underground Belt facing the same way up to 5 tiles ahead to make the exit.' };
    const len = w.tunnelLength(e);
    if (tn.mode === 'out') return { label: 'Exit', tone: 'good', detail: `Items surface here after ${len} tiles underground.` };
    return { label: 'Entrance', tone: 'good', detail: `${tn.items.length} items underground over ${len} tiles.` };
  }
  const sp = w.splitters.get(e);
  if (sp) {
    const rule = sp.filter ? `Filter: ${itemName(sp.filter)} straight ahead, everything else left/right.` : 'No filter: items are dealt round-robin to front, left and right.';
    if (w.tick - sp.lastMove < 5 * 60) return { label: 'Splitting', tone: 'good', detail: `${sp.moved} items in the last second. ${rule}` };
    if (sp.buf.length) return { label: 'Exits blocked', tone: 'bad', detail: `Holding ${itemName(sp.buf[0])} with no exit able to take it. ${rule}` };
    return { label: 'Idle', tone: 'idle', detail: `Feed it with a belt pointing into its orange intake. ${rule}` };
  }
  const ins = w.inserters.get(e);
  if (ins) {
    switch (ins.status) {
      case 'working':
        return { label: 'Working', tone: 'good', detail: ins.held ? `Carrying ${itemName(ins.held)}.` : 'Returning to pick up.' };
      case 'stocked':
        return { label: 'Target stocked', tone: 'good', detail: `The target already holds ${ins.limit} or more of the filtered item — waiting until it uses some.` };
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
    if (b.blocked > 30) {
      const t = w.tf.get(e)!;
      const why = feedProblem(w, t.x, t.y, t.rot as Dir);
      if (why) return { label: 'Backed up', tone: 'bad', detail: `${why}. Re-drag the last belt so it points into an orange input arrow.` };
      return { label: 'Backed up', tone: 'bad', detail: stuckReason(w, t.x + DX[t.rot], t.y + DY[t.rot], b.items[frontIndex(b.pos)]) };
    }
    if (b.moved > 0) return { label: 'Flowing', tone: 'good', detail: `${b.moved} items/s passed in the last second (max ${fmtNum(b.speed / BELT_SPACING)}).` };
    return { label: b.items.length ? 'Stationary' : 'Empty', tone: 'idle', detail: '' };
  }
  if (w.sellers.has(e)) return { label: 'Accepting freight', tone: 'good', detail: 'Belts delivering into any side are sold at market prices.' };
  if (w.storages.has(e)) return { label: 'Storing', tone: 'good', detail: 'Accepts belts on every side. Use a Robotic Arm to unload.' };
  return { label: '', tone: 'idle', detail: '' };
}

function frontIndex(pos: number[]): number {
  let k = 0;
  for (let i = 1; i < pos.length; i++) if (pos[i] > pos[k]) k = i;
  return k;
}

/** Why the item at the end of a belt cannot enter what the belt points into. */
function stuckReason(w: World, x: number, y: number, item: string | undefined): string {
  const generic = 'Items reach the end of this belt and cannot move on. Check what it feeds — it may be full or not use these items.';
  if (!item || !w.inBounds(x, y)) return generic;
  const e = w.entityAt(x, y);
  if (!e) return 'Nothing is at the end of this belt to take the items.';
  if (w.belts.has(e) || w.tunnels.has(e) || w.splitters.has(e)) return 'The next belt is full: the jam is further down the line.';
  const t = w.tf.get(e)!;
  const def = BUILDING[t.kind];
  const name = ITEM[item]?.name ?? item;
  if (def.mega) {
    const st = MEGA_STAGES[w.mega.stage];
    if (!st) return `The Grand Observatory is finished and takes no more ${name}.`;
    return (st.needs[item] ?? 0) > 0 ? `The ${st.name} stage already has all the ${name} it needs. Send the other materials.` : `The ${st.name} stage does not need ${name}. It needs ${Object.keys(st.needs).map((k) => ITEM[k].name).join(', ')}.`;
  }
  const c = w.crafters.get(e);
  if (c) {
    const r = c.recipe ? RECIPE[c.recipe] : null;
    const ingredient = !!r && r.inputs.some((s) => s.item === item);
    if (!ingredient && ITEM[item]?.fuel && !def.crafter?.electric && def.crafter?.fuelSlots) return `${def.name}'s firebox is full of fuel. It burns more once it works.`;
    if (r && !ingredient) return `${def.name} (${r.name}) does not use ${name}. Change its recipe, or send ${name} elsewhere.`;
    return `${def.name} has all the ${name} it can hold. It is waiting for other ingredients, power/fuel, or room for its output.`;
  }
  if (def.lab) return `The labs do not need ${name} for the current research.`;
  if (w.storages.has(e)) return `${def.name} is full. Unload it with a Robotic Arm.`;
  return generic;
}
