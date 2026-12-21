import { useEffect, useMemo, useState } from 'react';
import { analyse, type Analysis } from '../engine/analyse';
import type { SimReply, SimRequest } from '../engine/sim.worker';
import type { Improvement } from '../engine/improve';
import { SLICES, STATES, type SimResult, type Spread } from '../engine/simulate';
import { materialName, type Plan } from '../model/plan';
import { Diagram, STATE_LABEL } from './Diagram';
import { duration, pct, qty, whole } from './format';
import { TestedFixes } from './TestedFixes';
import type { Edit } from './usePlan';

/** Run the simulation off the main thread; a newer request cancels an older one. `of` is the plan the results belong to. */
function useSimulation(plan: Plan, hours: number, seed: number, goal: number) {
  const [state, setState] = useState<{ reply: Exclude<SimReply, { improvement: Improvement }> | null; fixes: Improvement | null; busy: boolean; of: Plan }>({ reply: null, fixes: null, busy: true, of: plan });
  useEffect(() => {
    setState((s) => ({ ...s, fixes: null, busy: true }));
    const w = new Worker(new URL('../engine/sim.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }: MessageEvent<SimReply>) => setState((s) => ('improvement' in data ? { ...s, fixes: data.improvement } : { reply: data, fixes: null, busy: false, of: plan }));
    w.onerror = () => setState({ reply: { error: 'The simulation could not start in this browser.' }, fixes: null, busy: false, of: plan });
    w.postMessage({ plan, hours, seed, goal } satisfies SimRequest);
    return () => w.terminate();
  }, [plan, hours, seed, goal]);
  return state;
}

function OutputChart({ r, goal, slice }: { r: SimResult; goal: number; slice: number }) {
  const W = 720, H = 190, L = 52, B = 24, T = 14, R = 12;
  const top = Math.max(goal, r.total, 1) * 1.08;
  const x = (i: number) => L + (i / SLICES) * (W - L - R);
  const y = (v: number) => H - B - (v / top) * (H - B - T);
  const line = `M${x(0)} ${y(0)}` + r.shipped.map((v, i) => `L${x(i + 1).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  const every = [0.5, 1, 2, 4, 8, 24].find((h) => r.hours / h <= 8) ?? 24;
  const ticks = Array.from({ length: Math.floor(r.hours / every) + 1 }, (_, i) => i * every);
  return (
    <figure>
      <figcaption>Finished so far <span className="key pace">Pace needed</span><span className="key made">Made</span></figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Output over ${r.hours} hours: ${whole(r.total)} made, ${whole(goal)} wanted.`}>
        {ticks.map((h) => <g key={h}><line className="axis" x1={x((h / r.hours) * SLICES)} x2={x((h / r.hours) * SLICES)} y1={T} y2={H - B} /><text x={x((h / r.hours) * SLICES)} y={H - 7} textAnchor="middle">{h} h</text></g>)}
        <text x={L - 6} y={y(goal) + 4} textAnchor="end">{whole(goal)}</text>
        <text x={L - 6} y={y(0) + 4} textAnchor="end">0</text>
        <line className="pace" x1={x(0)} y1={y(0)} x2={x(SLICES)} y2={y(goal)} />
        <path className="made" d={line} />
        <line className="now" x1={x(slice + 1)} x2={x(slice + 1)} y1={T} y2={H - B} />
      </svg>
    </figure>
  );
}

/** One mark per simulated day, so the reader sees the range rather than a single promise. */
function SpreadChart({ s, goal }: { s: Spread; goal: number }) {
  const W = 320, H = 84, P = 12;
  const pad = Math.max((s.totals.at(-1)! - s.totals[0]) * 0.15, goal * 0.02, 0.5);
  const lo = Math.min(s.totals[0], goal) - pad, hi = Math.max(s.totals.at(-1)!, goal) + pad;
  const x = (v: number) => P + ((v - lo) / (hi - lo)) * (W - 2 * P);
  const stack = new Map<number, number>();
  const gx = Math.min(W - 24, Math.max(24, x(goal)));
  return (
    <svg className="spread" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${s.runs} simulated runs, from ${whole(s.totals[0])} to ${whole(s.totals.at(-1)!)}; the goal is ${whole(goal)}.`}>
      <line className="axis" x1={P} x2={W - P} y1={H - 20} y2={H - 20} />
      {s.totals.map((v, i) => {
        const col = Math.round(x(v) / 6), n = stack.get(col) ?? 0;
        stack.set(col, n + 1);
        return <rect key={i} x={col * 6 - 2.5} y={H - 25 - n * Math.min(5, 50 / s.runs * 2)} width="5" height="3.5" />;
      })}
      <line className="goal" x1={x(goal)} x2={x(goal)} y1={6} y2={H - 20} />
      <text x={gx} y={H - 6} textAnchor="middle">Goal {whole(goal)}</text>
    </svg>
  );
}

function findings(p: Plan, a: Analysis, r: SimResult, s: Spread, goal: number): string[] {
  const out: string[] = [];
  const paper = Math.min(goal, (a.maxPerDay / p.hoursPerDay) * r.hours);
  if (r.firstOutSec === null) out.push('Nothing was finished. The run is shorter than the time it takes to get through the line.');
  else if (s.typical < paper * 0.98) out.push(`On paper this run should finish ${whole(paper)}. It loses ${whole(paper - s.typical)} of them${p.carryOver ? ' to breakdowns, uneven batches and steps waiting for each other' : `, and the first one only leaves after ${duration(r.firstOutSec)}`}.`);
  const busy = a.order.map((id) => ({ id, v: r.steps[id].share.working + r.steps[id].share.down })).sort((x, y) => y.v - x.v)[0];
  const name = (id: string) => p.steps.find((x) => x.id === id)!.name;
  if (busy) out.push(`${name(busy.id)} was the busiest step, in use or being repaired ${pct(busy.v)} of the time.`);
  const pile = p.steps.filter((x) => x.buffer === null && x.output.material !== p.target.material && r.steps[x.id]).map((x) => ({ x, n: r.steps[x.id].stock.at(-1)! })).sort((q, w) => w.n - q.n)[0];
  if (pile && pile.n > pile.x.output.qty * 5) out.push(`${whole(pile.n)} ${materialName(p, pile.x.output.material).toLowerCase()} are left piled up after ${pile.x.name.toLowerCase()}. Give it a storage limit to stop it running ahead.`);
  const blocked = a.order.map((id) => ({ id, v: r.steps[id].share.full })).sort((x, y) => y.v - x.v)[0];
  if (blocked && blocked.v > 0.3) out.push(`${name(blocked.id)} stood still ${pct(blocked.v)} of the time because the next steps could not take more.`);
  return out;
}

export function SimulateView({ plan, edit }: { plan: Plan; edit: Edit }) {
  const [hours, setHours] = useState(plan.hoursPerDay);
  const [seed, setSeed] = useState(1);
  const goal = (plan.target.perDay * hours) / plan.hoursPerDay;
  const { reply, fixes, busy, of } = useSimulation(plan, hours, seed, goal);
  const analysis = useMemo(() => analyse(of), [of]);
  const [slice, setSlice] = useState(SLICES - 1);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setSlice((i) => Math.min(SLICES - 1, i + 1)), 80);
    return () => clearInterval(t);
  }, [playing]);
  useEffect(() => { if (slice >= SLICES - 1) setPlaying(false); }, [slice]);

  const ok = reply && 'result' in reply ? reply : null;
  const notes = useMemo(() => (ok ? findings(of, analysis, ok.result, ok.spread, goal) : []), [ok, of, analysis, goal]);
  const choices = [...new Set([plan.hoursPerDay / 2, plan.hoursPerDay, plan.hoursPerDay * 5])];

  if (reply && 'error' in reply) return <div className="page"><h1 className="err">{reply.error}</h1><p className="lede">Fix this on the Line tab, or choose a shorter run.</p>{hours !== plan.hoursPerDay && <button type="button" className="btn" onClick={() => setHours(plan.hoursPerDay)}>Back to one day</button>}</div>;
  if (!ok) return <div className="page"><p className="lede" role="status">Simulating…</p></div>;
  const { result: r, spread: s } = ok;
  const always = s.hit === 1, never = s.hit === 0;

  return (
    <div aria-busy={busy}>
      <div className="headline">
        <div aria-live="polite">
          <h1>A simulated {hours === plan.hoursPerDay ? 'day' : `${qty(hours)}-hour run`} finishes about {whole(s.typical)}{always ? ', enough for the target.' : <>, not {whole(goal)}.</>}</h1>
          <p>{always ? `All ${s.runs} simulated runs reached ${whole(goal)}.` : never ? `None of ${s.runs} simulated runs reached ${whole(goal)}.` : `${pct(s.hit)} of ${s.runs} simulated runs reached ${whole(goal)}.`} {plan.carryOver ? 'Every run carries on from the work of earlier days.' : 'Every run starts with an empty line.'}</p>
        </div>
        <div className="setup">
          <div className="field">
            <label htmlFor="run">Length of run</label>
            <select id="run" value={hours} onChange={(e) => setHours(Number(e.target.value))}>
              {choices.map((h) => <option key={h} value={h}>{h === plan.hoursPerDay ? 'One day' : h < plan.hoursPerDay ? 'Half a day' : 'Five days without stopping'} ({qty(h)} h)</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="start">The day starts with</label>
            <select id="start" value={plan.carryOver ? 'carry' : 'empty'} onChange={(e) => { const { carryOver: _, ...rest } = plan; edit(e.target.value === 'carry' ? { ...rest, carryOver: true } : rest); }}>
              <option value="empty">An empty line</option>
              <option value="carry">Yesterday’s work</option>
            </select>
          </div>
          <button type="button" className="btn" disabled={busy} onClick={() => setSeed(seed + 1000)}>{busy ? 'Simulating…' : 'Try different luck'}</button>
        </div>
      </div>
      <div className="transport">
        <button type="button" className="btn primary" onClick={() => { if (!playing && slice >= SLICES - 1) setSlice(0); setPlaying(!playing); }}>{playing ? 'Pause' : 'Play the run'}</button>
        <input type="range" min={0} max={SLICES - 1} value={slice} aria-label="Time in the run" aria-valuetext={duration((slice + 1) * r.sliceSec)} onChange={(e) => { setPlaying(false); setSlice(Number(e.target.value)); }} />
        <output>{duration((slice + 1) * r.sliceSec)}<span>{whole(r.shipped[slice])} finished</span></output>
      </div>
      <Diagram plan={of} analysis={analysis} selected={null} onSelect={() => {}} sim={{ result: r, slice }} />
      <p className="legend">{STATES.map((st) => <span key={st} className={`key ${st}`}>{STATE_LABEL[st]}</span>)}<span>Numbers between steps are items waiting there.</span></p>
      <div className="split">
        <div className="main">
          <OutputChart r={r} goal={goal} slice={slice} />
        </div>
        <section className="panel" aria-label="What happened">
          <TestedFixes plan={of} result={fixes} edit={edit} />
          <h2>What happened</h2>
          <ul className="notes">{notes.map((n) => <li key={n}>{n}</li>)}</ul>
          <h2>{s.runs} runs with different luck</h2>
          <SpreadChart s={s} goal={goal} />
          <p className="quiet">Most runs finish between {whole(s.low)} and {whole(s.high)}.</p>
          <h2>Where machine time went</h2>
          <table className="ledger shares">
            <tbody>
              {analysis.order.map((id) => {
                const sh = r.steps[id].share;
                const text = STATES.filter((st) => sh[st] >= 0.005).map((st) => `${STATE_LABEL[st]} ${pct(sh[st])}`).join(', ');
                return <tr key={id}><th scope="row">{of.steps.find((x) => x.id === id)!.name}</th><td title={text}><span className="mix" aria-hidden="true">{STATES.map((st) => <i key={st} className={st} style={{ flexGrow: sh[st] }} />)}</span><span className="sr">{text}</span></td><td>{pct(sh.working)}</td></tr>;
              })}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}
