import { useMemo, useState } from 'react';
import { analyse, type Analysis } from '../engine/analyse';
import { materialName, type Plan } from '../model/plan';
import { loadAll } from '../store/plans';
import { days, money, qty, whole } from './format';

interface Row { label: string; show: (p: Plan, a: Analysis) => string; value?: (p: Plan, a: Analysis) => number; better?: 1 | -1 }
const ROWS: Row[] = [
  { label: 'Finished per day', show: (_, a) => whole(a.perDay), value: (_, a) => a.perDay, better: 1 },
  { label: 'Most it could make', show: (_, a) => whole(a.maxPerDay), value: (_, a) => a.maxPerDay, better: 1 },
  { label: 'Held back by', show: (p, a) => p.steps.find((s) => s.id === a.bottleneck)?.name ?? '–' },
  { label: 'Profit per day', show: (p, a) => money(p.currency, a.profit), value: (_, a) => a.profit, better: 1 },
  { label: 'Cost to make one', show: (p, a) => money(p.currency, a.unitCost), value: (_, a) => a.unitCost, better: -1 },
  { label: 'People', show: (p) => qty(p.steps.reduce((n, s) => n + s.people, 0)), value: (p) => p.steps.reduce((n, s) => n + s.people, 0), better: -1 },
  { label: 'Machines', show: (p) => qty(p.steps.reduce((n, s) => n + s.machines, 0)), value: (p) => p.steps.reduce((n, s) => n + s.machines, 0) },
  { label: 'Value of machines', show: (p, a) => money(p.currency, a.machineValue), value: (_, a) => a.machineValue, better: -1 },
  { label: 'Machines paid off in', show: (_, a) => (a.machineValue > 0 && a.profit > 0 ? days(a.machineValue / a.profit) : '–') },
];

export function CompareView({ plan, onCopy }: { plan: Plan; onCopy: () => void }) {
  const others = useMemo(() => loadAll().plans.filter((p) => p.id !== plan.id), [plan.id]);
  // a copy of this plan is the likeliest thing to compare with
  const [picked, setPicked] = useState<string[]>(() => others.filter((o) => materialName(o, o.target.material) === materialName(plan, plan.target.material)).slice(0, 2).map((o) => o.id));
  const cols = [plan, ...others.filter((o) => picked.includes(o.id))].map((p) => ({ p, a: analyse(p) }));
  const base = cols[0];
  return (
    <div className="page">
      <h1>Compare plans</h1>
      <p className="lede">Copy this plan, change the copy, and see both side by side.</p>
      <div className="actions"><button type="button" className="btn primary" onClick={onCopy}>Copy this plan and edit the copy</button></div>
      {others.length > 0 && (
        <fieldset className="picks">
          <legend>Compare with (up to three)</legend>
          {others.map((o) => (
            <label key={o.id}><input type="checkbox" checked={picked.includes(o.id)} disabled={!picked.includes(o.id) && picked.length >= 3} onChange={(e) => setPicked(e.target.checked ? [...picked, o.id] : picked.filter((x) => x !== o.id))} />{o.name}</label>
          ))}
        </fieldset>
      )}
      <div className="scroll">
        <table className="grid compare">
          <thead><tr><th scope="col"><span className="sr">Measure</span></th>{cols.map(({ p }, i) => <th scope="col" key={p.id}>{p.name}{i === 0 && <span className="quiet"> (this plan)</span>}</th>)}</tr></thead>
          <tbody>
            {ROWS.map((r) => (
              <tr key={r.label}>
                <th scope="row">{r.label}</th>
                {cols.map(({ p, a }, i) => {
                  if (a.blocked) return <td key={p.id} className="quiet">Has a problem</td>;
                  const d = i > 0 && r.value && !base.a.blocked ? r.value(p, a) - r.value(base.p, base.a) : 0;
                  const same = Math.abs(d) < 0.005;
                  const isMoney = r.show(p, a).includes(p.currency) && p.currency !== '';
                  return <td key={p.id}>{r.show(p, a)}{!same && <span className={`delta${r.better ? (Math.sign(d) === r.better ? ' up' : ' down') : ''}`}>{d > 0 ? '+' : '−'}{isMoney ? money(p.currency, Math.abs(d)) : qty(Math.abs(d) >= 10 ? Math.round(Math.abs(d)) : Math.abs(d))}</span>}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {others.length === 0 && <p className="quiet">This is your only plan so far.</p>}
    </div>
  );
}
