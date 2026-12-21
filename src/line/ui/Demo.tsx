import { useMemo, useState } from 'react';
import { analyse } from '../engine/analyse';
import { SLICES, simulate, spread } from '../engine/simulate';
import { EXAMPLES } from '../model/examples';
import type { Plan } from '../model/plan';
import { Diagram } from './Diagram';
import { duration, money, pct, whole } from './format';
import { usePlayback } from './usePlayback';

const RUNS = 40;

/** The bakery example under three choices, computed live by the same engine as every other plan. */
export function Demo({ onOpen }: { onOpen: (p: Plan) => void }) {
  const [pick, setPick] = useState(0);
  const options = useMemo(() => {
    const now = EXAMPLES.find((e) => e.id === 'bakery')!.make();
    const price = (name: string) => now.steps.find((s) => s.name === name)!.machinePrice;
    const more = (p: Plan, name: string): Plan => ({ ...p, steps: p.steps.map((s) => (s.name === name ? { ...s, machines: s.machines + 1 } : s)) });
    return [
      { label: 'Leave it as it is', cost: 'Costs nothing', plan: now },
      { label: 'Buy a second oven', cost: `Costs ${money(now.currency, price('Bake'))}`, plan: more(now, 'Bake') },
      { label: 'Buy the oven and one more proofing rack', cost: `Costs ${money(now.currency, price('Bake') + price('Proof'))}`, plan: more(more(now, 'Bake'), 'Proof') },
    ].map((o) => ({ ...o, analysis: analyse(o.plan), run: simulate(o.plan, o.plan.hoursPerDay, 1), ...spread(o.plan, o.plan.hoursPerDay, o.plan.target.perDay, RUNS, 1) }));
  }, []);
  const { slice, playing, toggle, restart } = usePlayback(0, true);
  const o = options[pick];
  return (
    <section className="demo" aria-labelledby="demo-title">
      <header>
        <h2 id="demo-title">This bakery wants {o.plan.target.perDay} loaves a day. Which would you do?</h2>
        <div className="actions"><button type="button" className="btn" onClick={toggle}>{playing ? 'Pause' : slice >= SLICES - 1 ? 'Play again' : 'Play'}</button><output>{duration((slice + 1) * o.run.sliceSec)}<span>{whole(o.run.shipped[slice])} loaves</span></output></div>
      </header>
      <div className="choices">
        {options.map((x, i) => (
          <button key={x.label} type="button" aria-pressed={i === pick} onClick={() => { setPick(i); restart(); }}>
            <strong>{x.label}</strong><span>{x.cost}</span><b>{whole(x.typical)}<small> loaves on a typical day</small></b><span>Reaches {x.plan.target.perDay} on {pct(x.hit)} of days</span>
          </button>
        ))}
      </div>
      <Diagram plan={o.plan} analysis={o.analysis} sim={{ result: o.run, slice, playing }} />
      <p className="quiet">On paper the oven alone is enough. Over {RUNS} simulated days it usually falls short, and one cheap rack makes the difference. These are example numbers. <button type="button" className="link" onClick={() => onOpen({ ...o.plan })}>Open this bakery</button></p>
    </section>
  );
}
