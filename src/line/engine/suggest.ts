import type { Plan } from '../model/plan';
import { analyse, batchesPerHour, type Analysis } from './analyse';

/** A concrete change worth making, with its effect worked out by re-analysing the changed plan. */
export interface Suggestion {
  id: string;
  kind: 'reach-target' | 'add-machine' | 'speed-up' | 'spare';
  /** people to add to a shared team */
  people?: number;
  step?: string;
  /** machines to add (or remove, when negative) per step */
  machines: Record<string, number>;
  cycleSec?: number;
  plan: Plan;
  after: Analysis;
  /** one-off cost of the change */
  cost: number;
  profitGain: number;
  /** working days until the extra profit covers the cost; null when it never does */
  paybackDays: number | null;
}

const withMachines = (p: Plan, d: Record<string, number>): Plan => ({
  ...p,
  steps: p.steps.map((s) => (d[s.id] ? { ...s, machines: s.machines + d[s.id] } : s)),
});

export function suggest(p: Plan, now: Analysis): Suggestion[] {
  if (now.blocked) return [];
  const out: Suggestion[] = [];
  const add = (s: Pick<Suggestion, 'id' | 'kind' | 'step' | 'machines' | 'cycleSec' | 'people'>, plan: Plan) => {
    const after = analyse(plan);
    const cost = p.steps.reduce((a, x) => a + Math.max(0, s.machines[x.id] ?? 0) * x.machinePrice, 0);
    const profitGain = after.profit - now.profit;
    out.push({ ...s, plan, after, cost, profitGain, paybackDays: profitGain > 0 ? cost / profitGain : null });
  };
  const short = p.steps.filter((s) => now.loads[s.id].runsPerUnit > 0 && now.loads[s.id].machinesNeeded > s.machines);

  const people = p.team && now.team && now.team.needed > p.team ? now.team.needed - p.team : 0;

  if (short.length || people) {
    const d = Object.fromEntries(short.map((s) => [s.id, now.loads[s.id].machinesNeeded - s.machines]));
    const grown = withMachines(p, d);
    add({ id: 'target', kind: 'reach-target', machines: d, people }, people ? { ...grown, team: p.team! + people } : grown);

    const b = p.steps.find((s) => s.id === now.bottleneck);
    // the same first purchase would otherwise be listed twice
    if (b && (short.length > 1 || d[b.id] > 1)) add({ id: `add-${b.id}`, kind: 'add-machine', step: b.id, machines: { [b.id]: 1 } }, withMachines(p, { [b.id]: 1 }));

    if (b && short.length === 1 && !people && b.machines > 0) {
      const cycleSec = b.cycleSec / now.loads[b.id].load;
      if (cycleSec > b.cycleSec * 0.6) add({ id: `speed-${b.id}`, kind: 'speed-up', step: b.id, machines: {}, cycleSec }, { ...p, steps: p.steps.map((s) => (s.id === b.id ? { ...s, cycleSec } : s)) });
    }
  }
  for (const s of p.steps) {
    const l = now.loads[s.id];
    const spare = s.machines - l.machinesNeeded;
    // keep a little headroom: only call a machine spare if the rest would stay under 95% busy
    if (l.runsPerUnit > 0 && spare > 0 && s.machines > 1) {
      const perMachine = batchesPerHour(s) * p.hoursPerDay;
      if ((p.target.perDay * l.runsPerUnit) / (perMachine * (s.machines - 1)) < 0.95) add({ id: `spare-${s.id}`, kind: 'spare', step: s.id, machines: { [s.id]: -1 } }, withMachines(p, { [s.id]: -1 }));
    }
  }
  return out;
}
