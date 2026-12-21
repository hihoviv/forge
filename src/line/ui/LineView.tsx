import type { Analysis } from '../engine/analyse';
import { patchStep } from '../model/edit';
import { headcount, LIMITS, maker, materialName, newStep, type Plan } from '../model/plan';
import { Diagram } from './Diagram';
import { NumBox, NumField, Stepper } from './fields';
import { duration, pct, qty, whole } from './format';
import { StepEditor } from './StepEditor';
import { Summary } from './Summary';
import type { Edit } from './usePlan';

/** What holds the line back, in words */
export const limitName = (p: Plan, a: Analysis): string | undefined => (a.teamIsLimit ? (p.team === 1 ? 'Having one person' : 'The team') : p.steps.find((s) => s.id === a.bottleneck)?.name);

/** The answer first: what the line makes and what holds it back. */
export function Verdict({ plan, analysis: a, as: H = 'h1' }: { plan: Plan; analysis: Analysis; as?: 'h1' | 'h2' }) {
  const limit = limitName(plan, a);
  const product = materialName(plan, plan.target.material).toLowerCase();
  const error = a.problems.find((p) => p.level === 'error');
  const enough = a.maxPerDay >= plan.target.perDay - 1e-6;
  return (
      <div className="verdict" aria-live="polite">
        {error ? <H className="err">{error.text}</H> : (
          <H>
            {enough ? `This line covers your target of ${whole(plan.target.perDay)} a day.` : <>This line makes {whole(a.maxPerDay)} of the {whole(plan.target.perDay)} a day you want.</>}{' '}
            {limit && !enough && <><mark>{limit}</mark> holds it back.</>}
          </H>
        )}
        {!error && limit && enough && <p>It could make up to {whole(a.maxPerDay)} {product} a day before {a.teamIsLimit ? 'the team’s time' : limit.toLowerCase()} becomes the limit.</p>}
        {!error && !enough && <p>These are averages for a line that is already running. Simulate a day to see what start-up, breakdowns and queues do to it.</p>}
        {a.problems.filter((p) => p.level === 'warning').map((p) => <p key={p.text} className="warn">{p.text}</p>)}
      </div>
  );
}

function Headline({ plan, analysis, edit }: { plan: Plan; analysis: Analysis; edit: Edit }) {
  const products = plan.materials.filter((m) => m.id === plan.target.material || maker(plan, m.id));
  const share = (on: boolean) => {
    const { team: _, ...rest } = plan;
    edit(on ? { ...rest, team: Math.max(1, Math.round(headcount(plan))) } : rest);
  };
  return (
    <div className="headline">
      <Verdict plan={plan} analysis={analysis} />
      <div className="setup">
        <div className="field">
          <label htmlFor="product">Finished product</label>
          <select id="product" value={plan.target.material} onChange={(e) => edit({ ...plan, target: { ...plan.target, material: e.target.value } })}>
            {products.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </div>
        <NumField label="Wanted per day" value={plan.target.perDay} limits={LIMITS.perDay} onChange={(perDay) => edit({ ...plan, target: { ...plan.target, perDay } }, 'target')} />
        <NumField label="Working day" value={plan.hoursPerDay} limits={LIMITS.hoursPerDay} after="hours" onChange={(hoursPerDay) => edit({ ...plan, hoursPerDay }, 'hours')} />
        <NumField label="Wage" value={plan.wagePerHour} limits={LIMITS.money} before={plan.currency} after="per hour" onChange={(wagePerHour) => edit({ ...plan, wagePerHour }, 'wage')} />
        <div className="field">
          <label htmlFor="who">Who does the work</label>
          <select id="who" value={plan.team ? 'team' : 'own'} onChange={(e) => share(e.target.value === 'team')}>
            <option value="own">People at each step</option>
            <option value="team">One shared team</option>
          </select>
        </div>
        {plan.team && <NumField label="Team size" value={plan.team} limits={LIMITS.team} integer after={plan.team === 1 ? 'person' : 'people'} onChange={(team) => edit({ ...plan, team }, 'team')} />}
      </div>
    </div>
  );
}

export function LineView({ plan, analysis: a, edit, selected, onSelect }: { plan: Plan; analysis: Analysis; edit: Edit; selected: string | null; onSelect: (id: string | null) => void }) {
  const step = plan.steps.find((s) => s.id === selected);
  const addFirst = () => {
    const s = { ...newStep(plan.target.material), name: `Make ${materialName(plan, plan.target.material).toLowerCase()}` };
    edit({ ...plan, steps: [...plan.steps, s] });
    onSelect(s.id);
  };
  return (
    <>
      <Headline plan={plan} analysis={a} edit={edit} />
      {plan.steps.length > 0 && <Diagram plan={plan} analysis={a} selected={selected} onSelect={(id) => onSelect(id === selected ? null : id)} />}
      <div className="split">
        <div className="main">
          {!maker(plan, plan.target.material) && <div className="empty"><p>Nothing makes {materialName(plan, plan.target.material).toLowerCase()} yet.</p><button type="button" className="btn primary" onClick={addFirst}>Add the step that makes it</button></div>}
          {plan.steps.length > 0 && (
            <div className="scroll">
              <table className="grid">
                <caption>Every step. Change a number and the line updates.</caption>
                <thead><tr><th scope="col">Step</th><th scope="col">Machines</th><th scope="col">Time per batch</th><th scope="col" className="n">Needed a day</th><th scope="col" className="n">Can make</th><th scope="col">How busy</th><th scope="col">Room after</th></tr></thead>
                <tbody>
                  {plan.steps.map((s) => {
                    const l = a.loads[s.id];
                    const over = l && l.load > 1.0001;
                    return (
                      <tr key={s.id} aria-current={selected === s.id ? 'true' : undefined}>
                        <th scope="row"><button type="button" className="link" onClick={() => onSelect(s.id)}>{s.name}</button></th>
                        <td><Stepper label={`${s.machine} count for ${s.name}`} value={s.machines} onChange={(machines) => edit(patchStep(plan, s.id, { machines }), `${s.id}.machines`)} /></td>
                        <td>{duration(s.cycleSec)} for {qty(s.output.qty)}</td>
                        <td className="n">{l ? qty(l.neededPerDay) : '–'}</td>
                        <td className="n">{l ? whole(l.canMakePerDay) : '–'}</td>
                        <td>{l && l.runsPerUnit > 0 ? <span className={over ? 'busy over' : 'busy'}><span className="bar" aria-hidden="true"><i style={{ width: `${Math.min(1, l.load) * 100}%` }} /></span>{pct(l.load)}</span> : '–'}</td>
                        <td>{s.buffer === null ? 'No limit' : <NumBox label={`Room after ${s.name}`} value={s.buffer} limits={LIMITS.buffer} onChange={(buffer) => edit(patchStep(plan, s.id, { buffer }), `${s.id}.buffer`)} />}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
        {step ? <StepEditor key={step.id} plan={plan} step={step} edit={edit} onSelect={onSelect} /> : <Summary plan={plan} analysis={a} edit={edit} />}
      </div>
    </>
  );
}
