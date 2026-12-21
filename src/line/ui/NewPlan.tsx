import { useMemo, useState } from 'react';
import { analyse } from '../engine/analyse';
import { blankPlan, LIMITS, type Plan } from '../model/plan';
import { quickPlan, readSteps, type QuickPlan } from '../model/quick';
import { Diagram } from './Diagram';
import { Field, NumField } from './fields';
import { duration, plural } from './format';
import { Verdict } from './LineView';

const SAMPLE = 'Cut fabric, 10 min for 6\nSew, 25 min, 2 machines\nPrint, 45 min for 12, 6 min hands-on\nPack, 3 min';

/** Type the steps, see the line. */
export function NewPlan({ onOpen }: { onOpen: (p: Plan) => void }) {
  const [text, setText] = useState('');
  const [q, setQ] = useState<QuickPlan>({ product: '', perDay: 50, price: 0, materialCost: 0, team: 1, hoursPerDay: 8, wagePerHour: 18 });
  const set = <K extends keyof QuickPlan>(k: K) => (v: QuickPlan[K]) => setQ({ ...q, [k]: v });
  const steps = useMemo(() => readSteps(text), [text]);
  const plan = useMemo(() => quickPlan(q, steps), [q, steps]);
  const bad = steps.filter((s) => s.problem).length;
  return (
    <>
      <header className="top"><a className="mark" href="#/" aria-label="FORGE, all plans">FORGE</a></header>
      <main className="new">
        <form onSubmit={(e) => { e.preventDefault(); if (plan && !bad) onOpen(plan); }}>
          <h1>Type how you make it.</h1>
          <Field label="Steps, one per line" hint="Name, time, and how many that makes. Add machines or hands-on time if they matter.">
            {(a) => <textarea {...a} rows={7} spellCheck={false} placeholder={SAMPLE} value={text} onChange={(e) => setText(e.target.value)} />}
          </Field>
          {steps.length === 0 && <button type="button" className="link" onClick={() => { setText(SAMPLE); setQ({ ...q, product: 'Tote bag', price: 24, materialCost: 5, team: 2, perDay: 40 }); }}>Use this sample</button>}
          {steps.length > 0 && (
            <ol className="read" aria-label="What was understood" aria-live="polite">
              {steps.map((s, i) => (
                <li key={i} className={s.problem ? 'err' : ''}><strong>{s.name}</strong> <span>{s.problem ?? `${duration(s.cycleSec)} for ${s.qty}, ${plural(s.machines, 'machine')}${s.handsSec === undefined ? '' : `, ${duration(s.handsSec)} hands-on`}`}</span></li>
              ))}
            </ol>
          )}
          <Field label="What do you make?">{(a) => <input {...a} maxLength={80} placeholder="Tote bag" value={q.product} onChange={(e) => set('product')(e.target.value)} />}</Field>
          <div className="pair">
            <NumField label="Wanted per day" value={q.perDay} limits={LIMITS.perDay} onChange={set('perDay')} />
            <NumField label="People sharing the work" value={q.team} limits={LIMITS.team} integer onChange={set('team')} />
            <NumField label="Sells for" value={q.price} limits={LIMITS.money} before="$" onChange={set('price')} />
            <NumField label="Materials for one" value={q.materialCost} limits={LIMITS.money} before="$" onChange={set('materialCost')} />
            <NumField label="Working day" value={q.hoursPerDay} limits={LIMITS.hoursPerDay} after="hours" onChange={set('hoursPerDay')} />
            <NumField label="Wage" value={q.wagePerHour} limits={LIMITS.money} before="$" after="per hour" onChange={set('wagePerHour')} />
          </div>
          <div className="actions">
            <button className="btn primary" disabled={!plan || bad > 0}>Open the plan</button>
            <button type="button" className="link" onClick={() => onOpen(blankPlan())}>Start from one blank step</button>
          </div>
          {bad > 0 && <p className="note">Fix the marked {bad === 1 ? 'line' : 'lines'} to continue.</p>}
        </form>
        <section aria-label="Preview">
          {plan ? <><Verdict plan={plan} analysis={analyse(plan)} as="h2" /><Diagram plan={plan} analysis={analyse(plan)} /></> : <div className="empty"><p>Your line appears here as you type.</p></div>}
        </section>
      </main>
    </>
  );
}
