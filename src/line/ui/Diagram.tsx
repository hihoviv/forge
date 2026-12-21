import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Analysis } from '../engine/analyse';
import { STATES, type SimResult } from '../engine/simulate';
import { maker, materialName, type Plan } from '../model/plan';
import { layout, NODE_H } from './layout';
import { duration, pct, qty, whole } from './format';

export const STATE_LABEL = { working: 'Working', waiting: 'Waiting for parts', full: 'Nowhere to put output', down: 'Broken down' } as const;

/** The line as a flow of steps. With `sim`, shows one moment of the simulated run instead of the averages. */
export function Diagram({ plan, analysis, selected, onSelect, sim }: {
  plan: Plan; analysis: Analysis; selected: string | null; onSelect: (id: string) => void; sim?: { result: SimResult; slice: number };
}) {
  const box = useRef<HTMLDivElement>(null);
  const [avail, setAvail] = useState(1200);
  useLayoutEffect(() => {
    const measure = () => setAvail(box.current!.clientWidth);
    measure();
    const o = new ResizeObserver(measure);
    o.observe(box.current!);
    return () => o.disconnect();
  }, []);
  const g = useMemo(() => layout(plan, avail), [plan, avail]);
  return (
    <div ref={box} className="diagram" role="group" aria-label="Steps in the line">
      <div style={{ width: g.width, height: g.height }}>
        <svg width={g.width} height={g.height} aria-hidden="true">
          <defs>
            <marker id="arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 0L8 4L0 8Z" /></marker>
          </defs>
          {g.edges.map((e) => <path key={`${e.from}-${e.to}`} d={e.path} markerEnd="url(#arrow)" />)}
        </svg>
        {g.edges.map((e, k) => {
          // a material used twice shows its one store once
          if (sim && g.edges.findIndex((o) => o.from === e.from) !== k) return null;
          const stock = sim?.result.steps[e.from]?.stock[sim.slice];
          const cap = plan.steps.find((s) => s.id === e.from)!.buffer;
          const full = stock !== undefined && cap !== null && stock >= cap * 0.98 && cap > 0;
          const name = materialName(plan, e.material);
          return (
            <span key={`${e.from}-${e.to}`} className={`flow${full ? ' full' : ''}${e.flat ? ' flat' : ''}`} style={{ left: e.lx, top: e.ly }} title={sim ? `${name} waiting${cap === null ? '' : `, room for ${qty(cap)}`}` : name}>
              {sim ? (stock === undefined ? '' : whole(stock)) : name}
            </span>
          );
        })}
        {g.nodes.map((n) => {
          const s = plan.steps.find((x) => x.id === n.id)!;
          const l = analysis.loads[s.id];
          const limit = !analysis.blocked && analysis.bottleneck === s.id && (sim || l.load > 1);
          const tr = sim?.result.steps[s.id];
          const bought = s.inputs.filter((i) => !maker(plan, i.material)).map((i) => materialName(plan, i.material));
          const problem = analysis.problems.some((x) => x.step === s.id && x.level === 'error');
          return (
            <button key={s.id} type="button" className={`node${limit ? ' limit' : ''}${problem ? ' bad' : ''}`} aria-pressed={selected === s.id} style={{ left: n.x, top: n.y, width: g.nodeW, height: NODE_H }} onClick={() => onSelect(s.id)}>
              <strong>{s.name}</strong>
              <span className="sub">{s.machines} × {s.machine}, {duration(s.cycleSec)}</span>
              {tr ? (
                <>
                  <span className="mix" aria-hidden="true">{STATES.map((st) => <i key={st} className={st} style={{ flexGrow: tr.slices[st][sim!.slice] }} />)}</span>
                  <span className="sub">{STATE_LABEL[STATES.reduce((a, b) => (tr.slices[b][sim!.slice] > tr.slices[a][sim!.slice] ? b : a))]}</span>
                </>
              ) : l && l.runsPerUnit > 0 ? (
                <>
                  <span className="bar" aria-hidden="true"><i style={{ width: `${Math.min(1, l.load) * 100}%` }} /></span>
                  <span className="sub">{l.load > 1.0001 ? `Covers ${pct(Math.floor(100 / l.load) / 100)} of the target` : `${pct(l.load)} busy`}</span>
                </>
              ) : <span className="sub">{analysis.blocked ? '' : 'Not used by this product'}</span>}
              {!sim && bought.length > 0 && <span className="buys">Buys {bought.join(', ')}</span>}
              {limit && <span className="tag">Limit</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
