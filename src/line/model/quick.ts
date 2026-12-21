import { LIMITS, newId, newStep, type Plan, type Step } from './plan';

export interface QuickStep { name: string; cycleSec: number; qty: number; machines: number; handsSec?: number; problem?: string }

const N = '(\\d+(?:[.]\\d+)?)';
const TIME = `(?:${N.replace('(\\d', '(?:\\d')}\\s*(?:hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\\b\\s*(?:and\\s*)?)+`;
const seconds = (text: string): number =>
  [...text.matchAll(new RegExp(`${N}\\s*(h|m|s)`, 'gi'))].reduce((n, m) => n + Number(m[1]) * { h: 3600, m: 60, s: 1 }[m[2].toLowerCase() as 'h' | 'm' | 's'], 0);
const inside = (n: number, [lo, hi]: readonly [number, number]) => n >= lo && n <= hi;

/** Read steps written the way people say them: "Bake, 35 min for 24, 2 machines, 5 min hands-on". One step a line. */
export function readSteps(text: string): QuickStep[] {
  return text.split('\n').map((l) => l.trim().replace(/^(?:\d+[.)]|[-*•])\s+/, '')).filter(Boolean).map((line) => {
    let rest = line, first = line.length;
    const take = (pattern: string): string | null => {
      const m = rest.match(new RegExp(pattern, 'i'));
      if (!m) return null;
      first = Math.min(first, m.index!);
      // blank it out, keeping positions, so nothing is read twice
      rest = rest.slice(0, m.index) + ' '.repeat(m[0].length) + rest.slice(m.index! + m[0].length);
      return m[1] ?? m[2] ?? m[0];
    };
    const hands = take(`(${TIME})\\s*(?:hands?[- ]?on|by hand|of work)`);
    const time = take(`(${TIME})`);
    const qty = Number(take(`\\b(?:for|makes?|batch(?:es)? of|gives)\\s*${N}`) ?? 1);
    const machines = Number(take(`[x×]\\s*(\\d+)\\b|\\b(\\d+)\\s*(?:[x×]|machines?|stations?)(?![a-z])`) ?? 1);
    const comma = line.search(/[,;:]/);
    const name = line.slice(0, comma > 0 ? Math.min(comma, first) : first).trim().replace(/[-–—]$/, '').trim().slice(0, 80);
    const cycleSec = time ? seconds(time) : 0;
    const problem = !name ? 'Start the line with a name.'
      : !time ? 'Add a time, such as 20 min.'
      : !inside(cycleSec, LIMITS.cycleSec) || !inside(qty, LIMITS.qty) || !inside(machines, LIMITS.machines) ? 'One of these numbers is out of range.' : undefined;
    return { name: name || line.slice(0, 40), cycleSec, qty, machines, ...(hands ? { handsSec: Math.min(cycleSec, seconds(hands)) } : {}), ...(problem ? { problem } : {}) };
  });
}

export interface QuickPlan { product: string; perDay: number; price: number; materialCost: number; team: number; hoursPerDay: number; wagePerHour: number }

/** A straight line: each step feeds the next, counted in finished units. Null until there is a usable step. */
export function quickPlan(q: QuickPlan, steps: QuickStep[]): Plan | null {
  const ok = steps.filter((s) => !s.problem);
  if (!ok.length) return null;
  const product = q.product.trim().slice(0, 80) || 'Finished product';
  const materials = [
    { id: newId(), name: 'Materials', unit: 'sets', cost: q.materialCost, price: 0 },
    ...ok.map((s, i) => (i === ok.length - 1 ? { id: newId(), name: product, unit: 'pcs', cost: 0, price: q.price } : { id: newId(), name: `After ${s.name.toLowerCase()}`.slice(0, 80), unit: 'pcs', cost: 0, price: 0 })),
  ];
  return {
    schema: 1, id: newId(), name: product, currency: '$', materials,
    steps: ok.map((s, i): Step => ({
      ...newStep(materials[i + 1].id), name: s.name, machine: 'Station', machines: s.machines, cycleSec: s.cycleSec, people: 0,
      inputs: [{ material: materials[i].id, qty: s.qty }], output: { material: materials[i + 1].id, qty: s.qty },
      ...(s.handsSec === undefined ? {} : { handsSec: s.handsSec }),
    })),
    target: { material: materials.at(-1)!.id, perDay: q.perDay }, hoursPerDay: q.hoursPerDay, wagePerHour: q.wagePerHour, team: q.team, updatedAt: Date.now(),
  };
}
