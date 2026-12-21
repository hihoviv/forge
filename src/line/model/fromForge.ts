import { BUILDINGS } from '../../data/buildings';
import { ITEM } from '../../data/items';
import { RECIPE, RECIPES } from '../../data/recipes';
import { analyse } from '../engine/analyse';
import { newId, type Plan, type Step } from './plan';

/** Build a plan from FORGE game data: a set of recipes and how many machines run each. */
function planFromRecipes(name: string, machines: Record<string, number>, product: string): Plan {
  const steps: Step[] = Object.entries(machines).map(([id, count]) => {
    const r = RECIPE[id];
    const b = BUILDINGS.find((x) => x.crafter?.categories.includes(r.category))!;
    return {
      id: newId(), name: r.name, machine: b.name, machines: count, cycleSec: r.time / b.crafter!.speed,
      inputs: [...r.inputs, ...(r.fluidIn ? [r.fluidIn] : [])].map((i) => ({ material: i.item, qty: i.amount })),
      output: { material: r.outputs[0].item, qty: r.outputs[0].amount },
      scrapPct: 0, variationPct: 0, uptimePct: 100, repairMin: 15, buffer: 60, people: 0,
      machinePrice: b.cost, runCostPerHour: (b.upkeep ?? 0) * 60,
    };
  });
  const used = [...new Set([product, ...steps.flatMap((s) => [s.output.material, ...s.inputs.map((i) => i.material)])])];
  return {
    schema: 1, id: newId(), name, currency: '¢', steps,
    materials: used.map((id) => ({ id, name: ITEM[id].name, unit: ITEM[id].fluid ? 'L' : 'pcs', cost: ITEM[id].price, price: ITEM[id].price })),
    target: { material: product, perDay: 1 }, hoursPerDay: 8, wagePerHour: 0, updatedAt: Date.now(),
  };
}

export const isForgeSave = (x: unknown): x is { name?: unknown; entities: unknown[] } =>
  typeof x === 'object' && x !== null && Array.isArray((x as { entities?: unknown }).entities) && 'seed' in x;

/** Turn a factory saved in the FORGE game into a plan, so its real bottleneck can be studied. */
export function planFromForgeSave(save: { name?: unknown; entities: unknown[] }): { plan: Plan; notes: string[] } {
  const count: Record<string, number> = {};
  let idle = 0;
  for (const e of save.entities as { off?: boolean; crafter?: { recipe?: string | null; auto?: boolean } }[]) {
    const r = e?.crafter?.recipe;
    if (!r && e?.crafter?.auto && !e.off) idle++; // furnaces forget their recipe while empty
    if (r && RECIPE[r] && !e.off) count[r] = (count[r] ?? 0) + 1;
  }
  const notes: string[] = [];
  if (idle) notes.push(`${idle === 1 ? 'One furnace was' : `${idle} furnaces were`} empty when this was saved, so the save does not say what to smelt there. Add the missing machines by hand.`);
  // the plan allows one step per product: keep the recipe with the most machines
  const best = new Map<string, string>();
  for (const id of Object.keys(count)) {
    const item = RECIPE[id].outputs[0].item, other = best.get(item);
    if (other) notes.push(`${ITEM[item].name} is made two ways in this factory; only the one with more machines was kept.`);
    if (!other || count[id] > count[other]) best.set(item, id);
  }
  const kept = [...best.values()];
  if (!kept.length) throw new Error('This factory has no running machines with a recipe, so there is no line to plan. Let it run for a minute, then export it again.');
  const eaten = new Set(kept.flatMap((id) => RECIPE[id].inputs.map((i) => i.item)));
  const ends = [...best.keys()].filter((i) => !eaten.has(i));
  const product = (ends.length ? ends : [...best.keys()]).sort((a, b) => ITEM[b].price - ITEM[a].price)[0];
  const plan = planFromRecipes(typeof save.name === 'string' && save.name ? save.name : 'FORGE factory', Object.fromEntries(kept.map((id) => [id, count[id]])), product);
  const a = analyse(plan);
  const feeding = new Set(a.order);
  if (!a.blocked && plan.steps.some((s) => !feeding.has(s.id))) {
    notes.push(`Machines that do not feed ${ITEM[product].name} were left out.`);
    plan.steps = plan.steps.filter((s) => feeding.has(s.id));
    const used = new Set(plan.steps.flatMap((s) => [s.output.material, ...s.inputs.map((i) => i.material)]));
    plan.materials = plan.materials.filter((m) => used.has(m.id));
  }
  if (!a.blocked) plan.target.perDay = Math.max(1, Math.floor(a.maxPerDay));
  notes.push('Belts, drills, fuel and power are not part of the plan. Ore is treated as bought in.');
  return { plan, notes };
}

/** The game's circuit board chain, used as a built-in example. */
export function circuitExample(): Plan {
  const pick = ['asm_circuit', 'press_wire', 'press_iron_plate', 'smelt_copper', 'smelt_iron'];
  const plan = planFromRecipes('Circuit boards', Object.fromEntries(RECIPES.filter((r) => pick.includes(r.id)).map((r) => [r.id, r.id === 'smelt_copper' ? 2 : 1])), 'circuit');
  return { ...plan, target: { material: 'circuit', perDay: 9000 }, example: true };
}
