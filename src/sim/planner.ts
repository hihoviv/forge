import { BUILDINGS } from '../data/buildings';
import { ITEM } from '../data/items';
import { RECIPES, type RecipeDef } from '../data/recipes';
import { RESOURCES } from '../data/resources';
import type { World } from './world';

/** One production step of a plan. Rates are items per minute. */
export interface PlanStep {
  item: string;
  recipe: string;
  machine: string;
  /** output rate of `item` this step must deliver */
  rate: number;
  /** exact machines needed at full utilisation (round up to build) */
  machines: number;
}

export interface Plan {
  steps: PlanStep[];
  /** raw inputs per minute: ores (mined) and fluids (pumped) */
  raw: Record<string, number>;
  /** drills needed per ore item */
  drills: Record<string, number>;
  /** coal per minute burned by furnaces and presses in this plan */
  fuel: number;
  /** electricity for assemblers and refineries, kW at full load */
  powerKW: number;
  /** coal generators needed for that power */
  generators: number;
  /** ore per minute from one drill with current bonuses */
  drillRate: number;
}

const ORE = new Set(RESOURCES.map((r) => r.item).filter((x): x is string => !!x));
const COAL_J = ITEM.coal.fuel!;
const GEN_KW = BUILDINGS.find((b) => b.generator)!.generator!.maxKW;

/** recipes that can make an item, unlocked ones first (the default is the first) */
export function recipesMaking(w: World, item: string): RecipeDef[] {
  const all = RECIPES.filter((r) => r.outputs.some((o) => o.item === item));
  return [...all.filter((r) => w.isRecipeUnlocked(r.id)), ...all.filter((r) => !w.isRecipeUnlocked(r.id))];
}

/** Work out the full chain for `perMin` of `item`. `choice` overrides the recipe used for an item. */
export function makePlan(w: World, item: string, perMin: number, choice: Record<string, string> = {}): Plan {
  const steps = new Map<string, PlanStep>();
  const raw: Record<string, number> = {};
  let fuel = 0, powerKW = 0;
  const craft = w.bonus('craftSpeed'), mine = w.bonus('miningSpeed');

  const need = (it: string, rate: number, depth: number) => {
    if (rate <= 0) return;
    const options = ORE.has(it) || ITEM[it]?.fluid ? [] : recipesMaking(w, it);
    if (!options.length || depth > 14) {
      raw[it] = (raw[it] ?? 0) + rate;
      return;
    }
    const r = options.find((o) => o.id === choice[it]) ?? options[0];
    const out = r.outputs.find((o) => o.item === it)!.amount;
    const def = BUILDINGS.find((b) => b.crafter?.categories.includes(r.category))!;
    const cr = def.crafter!;
    const machines = (rate * r.time) / (60 * out * cr.speed * craft);
    const key = `${it}|${r.id}`;
    const s = steps.get(key) ?? { item: it, recipe: r.id, machine: def.id, rate: 0, machines: 0 };
    s.rate += rate;
    s.machines += machines;
    steps.set(key, s);
    // energy while working: burners burn coal, electric machines draw power
    if (cr.electric) powerKW += machines * cr.powerKW;
    else fuel += (machines * cr.powerKW * 1000 * 60) / COAL_J;
    for (const inp of r.inputs) need(inp.item, (rate * inp.amount) / out, depth + 1);
    if (r.fluidIn) need(r.fluidIn.item, (rate * r.fluidIn.amount) / out, depth + 1);
  };
  need(item, perMin, 0);

  const drillRate = (60 / BUILDINGS.find((b) => b.drill)!.drill!.miningTime) * mine;
  const drills: Record<string, number> = {};
  for (const [it, r] of Object.entries(raw)) if (ORE.has(it)) drills[it] = r / drillRate;
  // order: final product first, then by depth of appearance (Map keeps insertion order = depth-first)
  return { steps: [...steps.values()], raw, drills, fuel, powerKW, generators: powerKW / GEN_KW, drillRate };
}

export interface PlanEconomics {
  /** credits to build every machine, drill and generator (rounded up to whole buildings) */
  buildCost: number;
  /** sale value per minute of the target at current market prices */
  revenue: number;
  /** running costs per minute at full load */
  upkeep: number;
  /** minutes for profit to repay the build cost (Infinity if it never does) */
  payback: number;
}

/** Rough economics of a plan: what it costs to build and what selling the output earns. */
export function planEconomics(w: World, plan: Plan, item: string, perMin: number): PlanEconomics {
  const B = (id: string) => BUILDINGS.find((b) => b.id === id)!;
  let buildCost = 0, upkeep = 0;
  for (const s of plan.steps) {
    buildCost += Math.ceil(s.machines - 1e-9) * B(s.machine).cost;
    upkeep += s.machines * (B(s.machine).upkeep ?? 0);
  }
  const drills = Object.values(plan.drills).reduce((a, b) => a + b, 0) + plan.fuel / plan.drillRate;
  const drill = BUILDINGS.find((b) => b.drill)!, gen = BUILDINGS.find((b) => b.generator)!;
  buildCost += Math.ceil(drills - 1e-9) * drill.cost + Math.ceil(plan.generators - 1e-9) * gen.cost;
  upkeep += drills * (drill.upkeep ?? 0) + plan.generators * (gen.upkeep ?? 0);
  const revenue = perMin * w.itemPrice(item);
  const profit = revenue - upkeep;
  return { buildCost, revenue, upkeep, payback: profit > 0 ? buildCost / profit : Infinity };
}
