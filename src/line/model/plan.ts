/** A production line plan: what is made, by which steps, on which machines, at what cost. */
export interface Material {
  id: string;
  name: string;
  unit: string;
  /** price paid per unit when bought in (ignored for materials a step makes) */
  cost: number;
  /** price a unit sells for (used when this is the finished product) */
  price: number;
}

export interface Qty {
  material: string;
  qty: number;
}

export interface Step {
  id: string;
  name: string;
  /** what the machine or workstation is called */
  machine: string;
  machines: number;
  /** seconds one machine needs for one batch */
  cycleSec: number;
  inputs: Qty[];
  output: Qty;
  /** % of output thrown away */
  scrapPct: number;
  /** each batch takes the cycle time ± up to this % */
  variationPct: number;
  /** % of running time the machine is not broken down */
  uptimePct: number;
  /** average length of a breakdown */
  repairMin: number;
  /** units of output that can wait after this step; null = no limit */
  buffer: number | null;
  /** people working this step for the whole day */
  people: number;
  /** seconds of a person's time each batch takes at its start; absent = the whole batch. Used with a shared team. */
  handsSec?: number;
  /** price of one more machine */
  machinePrice: number;
  /** energy, wear and consumables per machine per running hour */
  runCostPerHour: number;
}

export interface Plan {
  schema: 1;
  id: string;
  name: string;
  /** shown in front of amounts, e.g. "$" */
  currency: string;
  materials: Material[];
  steps: Step[];
  /** the finished product and how many good units a day are wanted */
  target: { material: string; perDay: number };
  hoursPerDay: number;
  wagePerHour: number;
  /** size of one team that shares every step; absent = each step has its own `people` */
  team?: number;
  /** each day carries on from the work left the evening before; otherwise it starts with nothing in progress */
  carryOver?: true;
  updatedAt: number;
  /** set on built-in examples: their numbers are illustrative */
  example?: true;
}

export const newId = (): string => crypto.randomUUID().slice(0, 8);

export const LIMITS = {
  machines: [0, 999],
  cycleSec: [0.1, 7 * 86400],
  qty: [0.0001, 1e6],
  scrapPct: [0, 95],
  variationPct: [0, 90],
  uptimePct: [5, 100],
  repairMin: [0.1, 1440],
  buffer: [0, 1e7],
  people: [0, 999],
  handsSec: [0, 7 * 86400],
  team: [1, 500],
  money: [0, 1e9],
  perDay: [0.01, 1e8],
  hoursPerDay: [0.5, 24],
} as const satisfies Record<string, readonly [number, number]>;

export function newStep(output: string): Step {
  return {
    id: newId(), name: 'New step', machine: 'Workstation', machines: 1, cycleSec: 60,
    inputs: [], output: { material: output, qty: 1 },
    scrapPct: 0, variationPct: 10, uptimePct: 100, repairMin: 15, buffer: null,
    people: 1, machinePrice: 0, runCostPerHour: 0,
  };
}

export function blankPlan(): Plan {
  const product: Material = { id: newId(), name: 'Finished product', unit: 'pcs', cost: 0, price: 10 };
  const raw: Material = { id: newId(), name: 'Raw material', unit: 'pcs', cost: 2, price: 0 };
  const step = { ...newStep(product.id), name: 'Make product', inputs: [{ material: raw.id, qty: 1 }] };
  return {
    schema: 1, id: newId(), name: 'Untitled line', currency: '$', materials: [raw, product], steps: [step],
    target: { material: product.id, perDay: 100 }, hoursPerDay: 8, wagePerHour: 18, updatedAt: Date.now(),
  };
}

export const maker = (p: Plan, material: string): Step | undefined => p.steps.find((s) => s.output.material === material);
/** A person's time per batch, in seconds */
export const hands = (s: Step): number => Math.min(s.cycleSec, s.handsSec ?? s.cycleSec);
export const headcount = (p: Plan): number => p.team ?? p.steps.reduce((n, s) => n + s.people, 0);
export const material = (p: Plan, id: string): Material | undefined => p.materials.find((m) => m.id === id);
export const materialName = (p: Plan, id: string): string => material(p, id)?.name ?? 'Unknown material';

/** Remove a material and every reference to it. A step that makes it, or a plan that sells it, blocks removal. */
export function removeMaterial(p: Plan, id: string): Plan {
  if (maker(p, id) || p.target.material === id) return p;
  return {
    ...p,
    materials: p.materials.filter((m) => m.id !== id),
    steps: p.steps.map((s) => ({ ...s, inputs: s.inputs.filter((i) => i.material !== id) })),
  };
}

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);

/**
 * Read a plan from untrusted JSON (a file or browser storage). Bad numbers fall back to safe defaults and
 * broken references are dropped; every repair is reported. Throws when it is not a plan at all.
 */
export function parsePlan(x: unknown): { plan: Plan; repairs: string[] } {
  if (!isObj(x) || !Array.isArray(x.materials) || !Array.isArray(x.steps) || !isObj(x.target)) throw new Error('This file is not a FORGE line plan.');
  if (x.schema !== 1) throw new Error('This plan was made by a newer version of FORGE.');
  const repairs: string[] = [];
  const num = (v: unknown, [lo, hi]: readonly [number, number], dflt: number, what: string): number => {
    if (typeof v === 'number' && v >= lo && v <= hi) return v;
    const fixed = typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : dflt;
    repairs.push(`${what} was not usable and is now ${fixed}`);
    return fixed;
  };
  const str = (v: unknown, dflt: string): string => (typeof v === 'string' && v.trim() ? v.slice(0, 80) : dflt);

  const ids = new Set<string>();
  const materials: Material[] = [];
  for (const m of x.materials) {
    if (!isObj(m) || typeof m.id !== 'string' || ids.has(m.id)) { repairs.push('Dropped an unreadable material'); continue; }
    ids.add(m.id);
    const name = str(m.name, 'Unnamed material');
    materials.push({ id: m.id, name, unit: str(m.unit, 'pcs'), cost: num(m.cost, LIMITS.money, 0, `${name}: cost`), price: num(m.price, LIMITS.money, 0, `${name}: price`) });
  }

  const readQty = (q: unknown, what: string): Qty | null =>
    isObj(q) && typeof q.material === 'string' && ids.has(q.material) ? { material: q.material, qty: num(q.qty, LIMITS.qty, 1, `${what}: quantity`) } : null;
  const steps: Step[] = [];
  const stepIds = new Set<string>();
  for (const s of x.steps) {
    const output = isObj(s) ? readQty(s.output, str(s.name, 'Step')) : null;
    if (!isObj(s) || typeof s.id !== 'string' || stepIds.has(s.id) || !output) { repairs.push('Dropped an unreadable step'); continue; }
    stepIds.add(s.id);
    const name = str(s.name, 'Unnamed step');
    const inputs: Qty[] = [];
    for (const i of Array.isArray(s.inputs) ? s.inputs : []) {
      const q = readQty(i, name);
      if (q && !inputs.some((o) => o.material === q.material)) inputs.push(q);
      else repairs.push(`${name}: dropped an input that points to nothing`);
    }
    steps.push({
      id: s.id, name, machine: str(s.machine, 'Workstation'), inputs, output,
      machines: Math.round(num(s.machines, LIMITS.machines, 1, `${name}: machines`)),
      cycleSec: num(s.cycleSec, LIMITS.cycleSec, 60, `${name}: cycle time`),
      scrapPct: num(s.scrapPct, LIMITS.scrapPct, 0, `${name}: scrap`),
      variationPct: num(s.variationPct, LIMITS.variationPct, 0, `${name}: variation`),
      uptimePct: num(s.uptimePct, LIMITS.uptimePct, 100, `${name}: uptime`),
      repairMin: num(s.repairMin, LIMITS.repairMin, 15, `${name}: repair time`),
      buffer: s.buffer === null ? null : num(s.buffer, LIMITS.buffer, 0, `${name}: storage`),
      people: num(s.people, LIMITS.people, 0, `${name}: people`),
      ...(s.handsSec === undefined ? {} : { handsSec: num(s.handsSec, LIMITS.handsSec, 0, `${name}: hands-on time`) }),
      machinePrice: num(s.machinePrice, LIMITS.money, 0, `${name}: machine price`),
      runCostPerHour: num(s.runCostPerHour, LIMITS.money, 0, `${name}: running cost`),
    });
  }
  let target = typeof x.target.material === 'string' && ids.has(x.target.material) ? x.target.material : '';
  if (!target) {
    if (!materials.length) throw new Error('This plan has no materials, so there is nothing to make.');
    target = steps.at(-1)?.output.material ?? materials[0].id;
    repairs.push('The finished product was missing, so the last step’s output is used');
  }
  return {
    plan: {
      schema: 1, id: str(x.id, newId()), name: str(x.name, 'Untitled line'), currency: typeof x.currency === 'string' ? x.currency.slice(0, 4) : '$',
      materials, steps, target: { material: target, perDay: num(x.target.perDay, LIMITS.perDay, 100, 'Daily target') },
      hoursPerDay: num(x.hoursPerDay, LIMITS.hoursPerDay, 8, 'Hours per day'), wagePerHour: num(x.wagePerHour, LIMITS.money, 0, 'Wage'),
      updatedAt: typeof x.updatedAt === 'number' ? x.updatedAt : Date.now(), ...(x.team === undefined ? {} : { team: Math.round(num(x.team, LIMITS.team, 1, 'Team size')) }), ...(x.carryOver === true ? { carryOver: true as const } : {}), ...(x.example === true ? { example: true as const } : {}),
    },
    repairs,
  };
}
