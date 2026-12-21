import type { Analysis } from '../engine/analyse';
import { suggest, type Suggestion } from '../engine/suggest';
import { materialName, type Plan } from '../model/plan';
import { days, duration, money, plural, qty, whole } from './format';
import type { Edit } from './usePlan';

function describe(p: Plan, s: Suggestion): { title: string; effect: string } {
  const name = (id: string) => p.steps.find((x) => x.id === id)!;
  const buys = [...(s.people ? [s.people === 1 ? '1 person' : `${s.people} people`] : []), ...Object.entries(s.machines).map(([id, n]) => `${n} ${name(id).machine.toLowerCase()} for ${name(id).name.toLowerCase()}`)].join(', ');
  const pay = s.paybackDays === null ? 'It does not pay for itself at these prices.' : s.cost > 0 ? `Pays for itself in ${days(s.paybackDays)}.` : '';
  const gain = `${whole(s.after.perDay)} a day, ${s.profitGain >= 0 ? `${money(p.currency, s.profitGain)} more` : `${money(p.currency, -s.profitGain)} less`} profit.`;
  switch (s.kind) {
    case 'reach-target': return { title: `Add ${buys}`, effect: `Reaches the target on paper: ${gain} ${s.cost ? `Costs ${money(p.currency, s.cost)}.` : ''} ${pay}` };
    case 'add-machine': return { title: `Start with ${buys}`, effect: `${gain} ${s.cost ? `Costs ${money(p.currency, s.cost)}.` : ''} ${pay}` };
    case 'speed-up': return { title: `Or cut ${name(s.step!).name.toLowerCase()} to ${duration(s.cycleSec!)}`, effect: `Reaches the target on paper without a new machine: ${gain}` };
    case 'spare': return { title: `Free up one ${name(s.step!).machine.toLowerCase()}`, effect: `${name(s.step!).name} still keeps up with ${plural(name(s.step!).machines - 1, 'machine')}.` };
  }
}

export function Summary({ plan, analysis: a, edit }: { plan: Plan; analysis: Analysis; edit: Edit }) {
  const m = (n: number) => money(plan.currency, a.revenue >= 1000 ? Math.round(n) : n).replace(/\.00$/, '');
  const each = money(plan.currency, a.unitCost);
  const ideas = suggest(plan, a);
  const payback = a.machineValue > 0 && a.profit > 0 ? days(a.machineValue / a.profit) : null;
  return (
    <section className="panel" aria-label="Results">
      <h2>What to change</h2>
      {ideas.length > 0 && <p className="quiet">Worked out from averages. <a href={`#/${plan.id}/simulate`}>See what helps on a simulated day</a> before you buy.</p>}
      {ideas.length === 0 && <p className="quiet">{a.blocked ? 'Fix the problem above to see suggestions.' : 'Nothing. The line covers the target with no machine to spare.'}</p>}
      <ul className="ideas">
        {ideas.map((s) => {
          const d = describe(plan, s);
          return (
            <li key={s.id}>
              <div><strong>{d.title}</strong><p>{d.effect}</p></div>
              <button type="button" className="btn" aria-label={`Apply: ${d.title}`} onClick={() => edit(s.plan)}>Apply</button>
            </li>
          );
        })}
      </ul>

      {!a.blocked && (
        <>
          <h2>Money, per day</h2>
          <table className="ledger">
            <tbody>
              <tr><th scope="row">Sales of {whole(a.perDay)}</th><td>{m(a.revenue)}</td></tr>
              <tr><th scope="row">Materials</th><td>{m(-a.costs.materials)}</td></tr>
              <tr><th scope="row">Wages</th><td>{m(-a.costs.labour)}</td></tr>
              <tr><th scope="row">Running machines</th><td>{m(-a.costs.running)}</td></tr>
              <tr className="sum"><th scope="row">{a.profit < 0 ? 'Loss' : 'Profit'}</th><td className={a.profit < 0 ? 'neg' : ''}>{m(a.profit)}</td></tr>
            </tbody>
          </table>
          <p className="quiet">
            Each one costs {each} to make.
            {payback && ` The machines are worth ${m(a.machineValue)}, about ${payback} of profit.`}
          </p>
          {Object.keys(a.bought).length > 0 && (
            <>
              <h2>To buy in, per day</h2>
              <table className="ledger">
                <tbody>
                  {Object.entries(a.bought).map(([id, q]) => (
                    <tr key={id}><th scope="row">{materialName(plan, id)}</th><td>{qty(q * a.perDay)} {plan.materials.find((x) => x.id === id)?.unit}</td></tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </>
      )}
    </section>
  );
}
