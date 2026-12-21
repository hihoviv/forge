import type { Improvement, Tested } from '../engine/improve';
import { materialName, type Plan } from '../model/plan';
import { days, money, pct, qty, whole } from './format';
import type { Edit } from './usePlan';

function describe(p: Plan, t: Tested): string {
  const parts = p.steps.flatMap((s) => {
    const after = t.plan.steps.find((x) => x.id === s.id)!, more = after.machines - s.machines;
    return [
      ...(more ? [`${more} more ${s.machine.toLowerCase()} for ${s.name.toLowerCase()}`] : []),
      ...(after.buffer !== s.buffer ? [`room for ${qty(after.buffer!)} ${materialName(p, s.output.material).toLowerCase()} after ${s.name.toLowerCase()} instead of ${qty(s.buffer!)}`] : []),
    ];
  });
  const people = (t.plan.team ?? 0) - (p.team ?? 0);
  if (people) parts.unshift(people === 1 ? '1 more person' : `${people} more people`);
  const text = parts.join(', ');
  return text[0].toUpperCase() + text.slice(1);
}

function Row({ plan, t, edit, strong }: { plan: Plan; t: Tested; edit: Edit; strong?: boolean }) {
  const title = describe(plan, t);
  const wages = t.wages ? `Adds ${money(plan.currency, t.wages)} a day in wages${t.paybackDays === null ? ', more than the extra sales bring in' : ', which the extra sales cover'}.` : '';
  const pay = t.cost === 0 ? wages || 'No machine to buy.' : `Costs ${money(plan.currency, t.cost)}. ${t.paybackDays === null ? 'Does not pay for itself at these prices.' : `Pays for itself in ${days(t.paybackDays)}.`} ${wages}`;
  return (
    <li>
      <div>
        <strong>{title}</strong>
        <p>{whole(t.typical)} on a typical day, {whole(t.gain)} more than now. {strong ? `Reaches the target on ${pct(t.hit)} of days. ` : ''}{pay}</p>
      </div>
      <button type="button" className="btn" aria-label={`Apply: ${title}`} onClick={() => edit(t.plan)}>Apply</button>
    </li>
  );
}

/** Changes that were tried in simulated days, so the numbers include queues, start-up and breakdowns. */
export function TestedFixes({ plan, result, edit }: { plan: Plan; result: Improvement | null; edit: Edit }) {
  if (!result) return <><h2>What would help</h2><p className="quiet" role="status">Trying changes in simulated days…</p></>;
  const { singles, combined: c } = result;
  const same = c && c.moves.length === 1;
  return (
    <>
      <h2>What would help</h2>
      {!c && <p className="quiet">{result.now.hit >= 0.9 ? 'Nothing needed. The line reaches its target on at least 9 days in 10.' : 'No extra machine, storage or person made a real difference. Look at batch times or the length of the day.'}</p>}
      {c && (
        <>
          <p className="quiet">{c.hit >= 0.9 ? 'The smallest set found that reaches the target on 9 days in 10:' : 'The best set found. It still misses the target on some days:'}</p>
          <ul className="ideas"><Row plan={plan} t={c} edit={edit} strong /></ul>
        </>
      )}
      {!same && singles.length > 0 && (
        <>
          <p className="quiet">If you change only one thing:</p>
          <ul className="ideas">{singles.slice(0, 3).map((t) => <Row key={JSON.stringify(t.moves)} plan={plan} t={t} edit={edit} />)}</ul>
        </>
      )}
      {c && <p className="quiet">Each was tried in {result.runs} simulated days. The cost of extra room is not included.</p>}
    </>
  );
}
