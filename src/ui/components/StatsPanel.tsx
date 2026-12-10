import { Planner } from './Planner';
import { MARKET_FLOOR, MARKET_IMPACT } from '../../sim/world';
import { useState } from 'react';
import type { Game } from '../../game/game';
import { ITEM, ITEMS, itemName } from '../../data/items';
import { BUILDING } from '../../data/buildings';
import { utilisation } from '../../sim/systems/machines';
import { fmtCredits, fmtNum, fmtRate } from '../format';
import { itemIconUrl } from '../icons';
import { explain } from '../explain';
import { Sparkline } from './Sparkline';
import { FlowChart } from './FlowChart';

type Tab = 'production' | 'flow' | 'finance' | 'market' | 'machines' | 'planner';

export function StatsPanel({ game, onClose }: { game: Game; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('production');
  const [focus, setFocus] = useState<string | null>(null);
  const st = game.world.stats;
  return (
    <div className={'stats panel' + (tab === 'flow' ? ' wide' : '')}>
      <div className="panel-head">
        <div className="title">Industrial Analytics</div>
        <div className="seg small">
          {(['production', 'flow', 'finance', 'market', 'machines', 'planner'] as Tab[]).map((t) => (
            <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
              {t[0].toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>
        <button className="x" onClick={onClose}>✕</button>
      </div>
      {st.filled < 5 && <div className="muted small pad">Collecting data… statistics are measured from the running simulation each second.</div>}
      {tab === 'production' && <Production game={game} focus={focus} setFocus={setFocus} />}
      {tab === 'flow' && (
        <div className="pad">
          <div className="muted small">Material flow over the last minute (units/min). Hover a band for its rate.</div>
          <FlowChart stats={st} />
        </div>
      )}
      {tab === 'finance' && <Finance game={game} />}
      {tab === 'market' && <Market game={game} />}
      {tab === 'machines' && <Machines game={game} />}
      {tab === 'planner' && <Planner game={game} />}
    </div>
  );
}

function Production({ game, focus, setFocus }: { game: Game; focus: string | null; setFocus: (s: string | null) => void }) {
  const st = game.world.stats;
  const rows = st
    .items()
    .map((id) => ({ id, prod: st.rate(id, 'prod'), cons: st.rate(id, 'cons'), total: st.producedTotal[id] ?? 0 }))
    .filter((r) => r.total > 0 || r.cons > 0)
    .sort((a, b) => b.prod - a.prod || b.total - a.total);
  const f = focus && rows.find((r) => r.id === focus) ? focus : rows[0]?.id;
  return (
    <div className="pad">
      {f && (
        <div className="chart-card">
          <div className="row between">
            <span>
              <img className="ico16" src={itemIconUrl(f)} alt="" /> <b>{itemName(f)}</b> · last 5 minutes (per min)
            </span>
            <span className="legend">
              <i style={{ background: 'var(--teal)' }} /> produced <i style={{ background: 'var(--orange)' }} /> consumed
            </span>
          </div>
          <DualChart a={st.history(f, 'prod')} b={st.history(f, 'cons')} />
        </div>
      )}
      <table className="tbl hover">
        <thead>
          <tr>
            <th>Item</th>
            <th className="r">Made/min</th>
            <th className="r">Used/min</th>
            <th className="r">Net</th>
            <th>5 min</th>
            <th className="r">Total</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className={r.id === f ? 'sel' : ''} onClick={() => setFocus(r.id)}>
              <td>
                <img className="ico16" src={itemIconUrl(r.id)} alt="" /> {itemName(r.id)}
              </td>
              <td className="mono r pos">{fmtRate(r.prod)}</td>
              <td className="mono r neg">{fmtRate(r.cons)}</td>
              <td className={'mono r ' + (r.prod - r.cons >= 0 ? 'pos' : 'neg')}>{fmtRate(r.prod - r.cons)}</td>
              <td style={{ width: 90 }}>
                <Sparkline values={st.history(r.id, 'prod')} height={18} color="var(--teal)" />
              </td>
              <td className="mono r muted">{fmtNum(r.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <div className="muted small">Nothing produced yet. Place a drill on a deposit to begin.</div>}
    </div>
  );
}

function DualChart({ a, b }: { a: number[]; b: number[] }) {
  const max = Math.max(1, ...a, ...b);
  return (
    <div className="dual">
      <div className="axis mono muted small">{fmtRate(max)}</div>
      <div className="layers">
        <Sparkline values={a} max={max} height={70} color="var(--teal)" />
        <div className="abs">
          <Sparkline values={b} max={max} height={70} color="var(--orange)" fill={false} />
        </div>
      </div>
    </div>
  );
}

function Market({ game }: { game: Game }) {
  const w = game.world;
  const rows = ITEMS.map((it) => ({ it, m: w.market[it.id] ?? 1, price: w.itemPrice(it.id) })).sort((a, b) => b.price - a.price);
  return (
    <div className="pad">
      <div className="muted small" style={{ marginBottom: '0.5rem' }}>
        Each unit sold lowers that item&apos;s price by {(MARKET_IMPACT * 100).toFixed(2)}% (floor {Math.round(MARKET_FLOOR * 100)}%). Prices recover toward base with a 150 s time constant. Diversify to keep margins high.
      </div>
      <table className="tbl">
        <thead>
          <tr>
            <th>Item</th>
            <th className="r">Base</th>
            <th className="r">Now</th>
            <th>Demand</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ it, m, price }) => (
            <tr key={it.id}>
              <td>
                <img className="ico16" src={itemIconUrl(it.id)} alt="" /> {it.name}
              </td>
              <td className="mono r muted">{it.price}</td>
              <td className={'mono r ' + (m < 0.97 ? 'neg' : 'pos')}>{price.toFixed(1)}</td>
              <td style={{ width: '30%' }}>
                <div className="bar thin" title={`${Math.round(m * 100)}% of base`}>
                  <div style={{ width: `${m * 100}%`, background: m < 0.6 ? 'var(--red)' : m < 0.9 ? 'var(--yellow)' : 'var(--teal)' }} />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Finance({ game }: { game: Game }) {
  const w = game.world;
  const st = w.stats;
  const sold = Object.entries(st.soldTotal)
    .map(([k, n]) => ({ k, n, v: st.soldValue?.[k] ?? n * (ITEM[k]?.price ?? 0) }))
    .sort((a, b) => b.v - a.v);
  const credits = st.creditsHistory();
  return (
    <div className="pad">
      <div className="kpis">
        <div className="kpi">
          <span className="k">Revenue / min</span>
          <span className="v mono pos">{fmtCredits(st.revenuePerMin())}</span>
        </div>
        <div className="kpi">
          <span className="k">Spending / min</span>
          <span className="v mono neg">{fmtCredits(st.expensePerMin())}</span>
        </div>
        <div className="kpi">
          <span className="k">Running costs / min</span>
          <span className="v mono neg">{fmtCredits(st.upkeepPerMin())}</span>
        </div>
        <div className="kpi">
          <span className="k">Lifetime revenue</span>
          <span className="v mono">{fmtCredits(st.revenueTotal)}</span>
        </div>
        <div className="kpi">
          <span className="k">Lifetime spending</span>
          <span className="v mono">{fmtCredits(st.expenseTotal)}</span>
        </div>
        {w.mode === 'career' && (
          <div className="kpi" title="Credits paid for completed objectives and Observatory stages">
            <span className="k">Rewards earned</span>
            <span className="v mono pos">{fmtCredits(st.rewardsTotal)}</span>
          </div>
        )}
      </div>
      <div className="chart-card">
        <div className="row between">
          <b>Revenue per minute · 5 min</b>
        </div>
        <Sparkline values={st.revenueHistory()} height={60} color="var(--teal)" />
      </div>
      {w.mode === 'career' && credits.length > 1 && (
        <div className="chart-card">
          <div className="row between">
            <b>Credit balance · 5 min</b>
            <span className="mono muted small">{fmtCredits(Math.min(...credits))} – {fmtCredits(Math.max(...credits))}</span>
          </div>
          <Sparkline values={credits.map((c) => c - Math.min(...credits))} height={60} color="var(--orange)" />
        </div>
      )}
      <div className="label">Sales by product</div>
      <table className="tbl">
        <tbody>
          {sold.map((r) => (
            <tr key={r.k}>
              <td>
                <img className="ico16" src={itemIconUrl(r.k)} alt="" /> {itemName(r.k)}
              </td>
              <td className="mono r">{fmtNum(r.n)}</td>
              <td className="mono r muted" title="average realised price">@{(r.v / Math.max(1, r.n)).toFixed(1)}</td>
              <td className="mono r accent">{fmtCredits(r.v)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!sold.length && <div className="muted small">No shipments yet.</div>}
      <div className="muted small">Prices fall as you flood a market and recover over a few minutes — see the Market tab.</div>
    </div>
  );
}

function Machines({ game }: { game: Game }) {
  const w = game.world;
  const kinds: Record<string, { n: number; util: number; status: Record<string, number> }> = {};
  const issues: { e: number; text: string; tone: string }[] = [];
  for (const [e, t] of w.tf.entries()) {
    if (BUILDING[t.kind].belt) continue;
    const k = (kinds[t.kind] ??= { n: 0, util: 0, status: {} });
    k.n++;
    const c = w.crafters.get(e), d = w.drills.get(e);
    const u = c ? utilisation(c.util) : d ? utilisation(d.util) : 0;
    k.util += u;
    const status = c?.status ?? d?.status ?? w.inserters.get(e)?.status;
    if (status) k.status[status] = (k.status[status] ?? 0) + 1;
    if (status && status !== 'working' && (c || d)) {
      const ex = explain(w, e);
      issues.push({ e, text: `${BUILDING[t.kind].name} @${t.x},${t.y}: ${ex.label}`, tone: ex.tone });
    }
  }
  let beltN = 0, backed = 0, flow = 0, capacity = 0;
  for (const b of w.belts.values()) {
    beltN++;
    flow += b.moved;
    // items/s a belt of this speed can carry at 0.25-tile spacing
    capacity += b.speed / 0.25;
    if (b.blocked > 30) backed++;
  }
  return (
    <div className="pad">
      <table className="tbl">
        <thead>
          <tr>
            <th>Building</th>
            <th className="r">Count</th>
            <th className="r">Avg util.</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(kinds).map(([k, v]) => (
            <tr key={k}>
              <td>{BUILDING[k].name}</td>
              <td className="mono r">{v.n}</td>
              <td className="mono r">{BUILDING[k].crafter || BUILDING[k].drill ? `${Math.round((v.util / v.n) * 100)}%` : '—'}</td>
              <td className="small">
                {Object.entries(v.status).map(([s, n]) => (
                  <span key={s} className={'pill ' + s}>
                    {s.replace('_', ' ')} {n}
                  </span>
                ))}
              </td>
            </tr>
          ))}
          <tr>
            <td>Conveyor Belt</td>
            <td className="mono r">{beltN}</td>
            <td className="mono r">{capacity ? `${((flow / capacity) * 100).toFixed(0)}%` : '—'}</td>
            <td className="small">{backed > 0 && <span className="pill blocked">backed up {backed}</span>}</td>
          </tr>
        </tbody>
      </table>
      <div className="label">Bottlenecks & issues ({issues.length})</div>
      <div className="issues">
        {issues.slice(0, 40).map((i) => (
          <button
            key={i.e}
            className={'issue ' + i.tone}
            onClick={() => {
              const t = w.tf.get(i.e);
              if (t) {
                game.select(i.e);
                game.focusTile(t.x + t.w / 2, t.y + t.h / 2);
              }
            }}
          >
            {i.text}
          </button>
        ))}
        {!issues.length && <div className="muted small">All production machines are running.</div>}
      </div>
      <div className="muted small">Blocked machines point to a downstream bottleneck; starved machines point upstream.</div>
    </div>
  );
}
