import type { Analysis } from '../engine/analyse';
import { materialName, type Plan } from './plan';

/** Quote for CSV, and defuse text a spreadsheet would run as a formula. */
const cell = (v: string | number): string => {
  if (typeof v === 'number') return String(Math.round(v * 1000) / 1000);
  const t = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\n\r]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
};

export function planCsv(p: Plan, a: Analysis): string {
  const rows: (string | number)[][] = [
    ['Step', 'Machine', 'Machines', 'Machines needed', 'Cycle (s)', 'Makes', 'Needed per day', 'Can make per day', 'Load %'],
    ...p.steps.map((s) => {
      const l = a.loads[s.id];
      return [s.name, s.machine, s.machines, l.machinesNeeded, s.cycleSec, materialName(p, s.output.material), l.neededPerDay, l.canMakePerDay, Number.isFinite(l.load) ? l.load * 100 : 'no machines'];
    }),
    [],
    ['Bought in', '', '', '', '', '', 'Per day', 'Cost per day'],
    ...Object.entries(a.bought).map(([m, q]) => [materialName(p, m), '', '', '', '', '', q * a.perDay, q * a.perDay * (p.materials.find((x) => x.id === m)?.cost ?? 0)]),
  ];
  return rows.map((r) => r.map(cell).join(',')).join('\r\n');
}
