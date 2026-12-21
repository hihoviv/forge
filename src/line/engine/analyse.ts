import { hands, headcount, maker, material, materialName, type Plan, type Step } from '../model/plan';

export interface Problem {
  level: 'error' | 'warning';
  text: string;
  step?: string;
}

export interface StepLoad {
  /** batches needed for one good finished unit (0 = this step does not feed the product) */
  runsPerUnit: number;
  /** good units of its own output a day: needed for the target, and possible */
  neededPerDay: number;
  canMakePerDay: number;
  /** finished units a day this step could support on its own */
  supportsPerDay: number;
  /** share of its capacity the target needs; above 1 the step cannot keep up */
  load: number;
  /** machines needed to hit the target */
  machinesNeeded: number;
}

export interface Analysis {
  problems: Problem[];
  /** true when an error makes the numbers below meaningless */
  blocked: boolean;
  /** steps that feed the product, suppliers first */
  order: string[];
  loads: Record<string, StepLoad>;
  bottleneck: string | null;
  /** most good units a day the line can make */
  /** a shared team's load, like a step's; null when each step has its own people. When the team is the limit, `bottleneck` is null. */
  team: { load: number; supportsPerDay: number; needed: number } | null;
  teamIsLimit: boolean;
  maxPerDay: number;
  /** what it will actually make: the target, or the maximum if that is lower */
  perDay: number;
  /** bought-in quantity per good finished unit */
  bought: Record<string, number>;
  costs: { materials: number; running: number; labour: number; total: number };
  revenue: number;
  profit: number;
  unitCost: number;
  machineValue: number;
}

/** Good finished-product units one machine contributes per hour, before dividing by runs per unit. */
export const batchesPerHour = (s: Step): number => (3600 / s.cycleSec) * (s.uptimePct / 100);
export const goodPerBatch = (s: Step): number => s.output.qty * (1 - s.scrapPct / 100);

/** Steps that feed `target`, suppliers first. Null when the steps form a loop. */
function supplyOrder(p: Plan): string[] | null {
  const state = new Map<string, 'open' | 'done'>();
  const order: string[] = [];
  const visit = (mat: string): boolean => {
    const s = maker(p, mat);
    if (!s || state.get(s.id) === 'done') return true;
    if (state.get(s.id) === 'open') return false;
    state.set(s.id, 'open');
    for (const i of s.inputs) if (!visit(i.material)) return false;
    state.set(s.id, 'done');
    order.push(s.id);
    return true;
  };
  return visit(p.target.material) ? order : null;
}

/** Work out capacity, bottleneck, cost and profit from average rates (no randomness, no queues). */
export function analyse(p: Plan): Analysis {
  const problems: Problem[] = [];
  const out: Analysis = {
    problems, blocked: false, order: [], loads: {}, bottleneck: null, team: null, teamIsLimit: false, maxPerDay: 0, perDay: 0, bought: {},
    costs: { materials: 0, running: 0, labour: 0, total: 0 }, revenue: 0, profit: 0, unitCost: 0,
    machineValue: p.steps.reduce((a, s) => a + s.machines * s.machinePrice, 0),
  };
  const stop = (text: string, step?: string): Analysis => {
    problems.unshift({ level: 'error', text, step });
    out.blocked = true;
    return out;
  };

  const madeBy = new Map<string, Step>();
  for (const s of p.steps) {
    const other = madeBy.get(s.output.material);
    if (other) return stop(`“${other.name}” and “${s.name}” both make ${materialName(p, s.output.material)}. Give one of them a different output.`, s.id);
    madeBy.set(s.output.material, s);
  }
  if (!maker(p, p.target.material)) return stop(`No step makes ${materialName(p, p.target.material)} yet. Add a step that does.`);
  const order = supplyOrder(p);
  if (!order) return stop('The steps form a loop: something needs its own output to be made. Change one of the inputs.');
  out.order = order;

  // walk back from the product: how many batches of each step one good unit needs
  const need = new Map<string, number>([[p.target.material, 1]]);
  const byId = new Map(p.steps.map((s) => [s.id, s]));
  const runs = new Map<string, number>();
  for (const id of [...order].reverse()) {
    const s = byId.get(id)!;
    const r = need.get(s.output.material)! / goodPerBatch(s);
    runs.set(id, r);
    for (const i of s.inputs) need.set(i.material, (need.get(i.material) ?? 0) + r * i.qty);
  }

  let max = Infinity;
  for (const s of p.steps) {
    const r = runs.get(s.id) ?? 0;
    const perMachine = batchesPerHour(s) * p.hoursPerDay;
    const canRun = perMachine * s.machines;
    const supports = r > 0 ? canRun / r : Infinity;
    out.loads[s.id] = {
      runsPerUnit: r,
      neededPerDay: r * p.target.perDay * goodPerBatch(s),
      canMakePerDay: canRun * goodPerBatch(s),
      supportsPerDay: supports,
      load: r > 0 ? p.target.perDay / supports : 0,
      machinesNeeded: r > 0 ? Math.ceil((p.target.perDay * r) / perMachine - 1e-9) : 0,
    };
    if (r === 0) problems.push({ level: 'warning', step: s.id, text: `“${s.name}” is not used to make ${materialName(p, p.target.material)}.` });
    else if (supports < max) {
      max = supports;
      out.bottleneck = s.id;
    }
    if (r > 0 && s.machines === 0) problems.push({ level: 'error', step: s.id, text: `“${s.name}” has no machines, so nothing can be made.` });
  }
  if (p.team) {
    const perUnit = p.steps.reduce((n, s) => n + out.loads[s.id].runsPerUnit * hands(s), 0) / 3600;
    const supportsPerDay = perUnit > 0 ? (p.team * p.hoursPerDay) / perUnit : Infinity;
    out.team = { supportsPerDay, load: p.target.perDay / supportsPerDay, needed: Math.max(1, Math.ceil((p.target.perDay * perUnit) / p.hoursPerDay - 1e-9)) };
    if (supportsPerDay < max) {
      max = supportsPerDay;
      out.teamIsLimit = true;
      out.bottleneck = null;
    }
  }
  out.maxPerDay = max;
  out.perDay = Math.min(max, p.target.perDay);

  for (const [mat, qty] of need) if (!madeBy.has(mat)) out.bought[mat] = qty;
  for (const id of Object.keys(out.bought)) if (material(p, id)?.cost === 0) problems.push({ level: 'warning', text: `${materialName(p, id)} has no purchase cost, so profit may look too high.` });

  const c = out.costs;
  for (const [mat, qty] of Object.entries(out.bought)) c.materials += qty * out.perDay * (material(p, mat)?.cost ?? 0);
  c.labour = headcount(p) * p.wagePerHour * p.hoursPerDay;
  for (const s of p.steps) {
    c.running += out.perDay * out.loads[s.id].runsPerUnit * (s.cycleSec / 3600) * s.runCostPerHour;
  }
  c.total = c.materials + c.running + c.labour;
  const price = material(p, p.target.material)?.price ?? 0;
  if (price === 0) problems.push({ level: 'warning', text: `${materialName(p, p.target.material)} has no selling price, so profit cannot be worked out.` });
  out.revenue = out.perDay * price;
  out.profit = out.revenue - c.total;
  out.unitCost = out.perDay > 0 ? c.total / out.perDay : 0;
  return out;
}
