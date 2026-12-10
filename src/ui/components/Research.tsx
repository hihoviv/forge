import type { Game } from '../../game/game';
import { BUILDING } from '../../data/buildings';
import { itemName } from '../../data/items';
import { RECIPE } from '../../data/recipes';
import { RESEARCH, RESEARCH_BY_ID, type ResearchDef } from '../../data/research';
import { buildingIconUrl, itemIconUrl } from '../icons';
import { fmtCredits } from '../format';

function unlockList(r: ResearchDef): string[] {
  const out: string[] = [];
  for (const b of r.unlocks.buildings ?? []) out.push(BUILDING[b].name);
  for (const x of r.unlocks.recipes ?? []) out.push(`${RECIPE[x].name} recipe`);
  if (r.bonus?.miningSpeed) out.push(`+${Math.round((r.bonus.miningSpeed - 1) * 100)}% mining speed`);
  if (r.bonus?.craftSpeed) out.push(`+${Math.round((r.bonus.craftSpeed - 1) * 100)}% crafting speed`);
  return out;
}

function Card({ game, r }: { game: Game; r: ResearchDef }) {
  const w = game.world;
  const done = w.research.done.has(r.id);
  const active = w.research.active === r.id;
  const block = w.canStartResearch(r.id);
  const locked = r.requires.some((q) => !w.research.done.has(q));
  const state = done ? 'done' : active ? 'active' : locked ? 'locked' : 'open';
  const total = Object.values(r.samples).reduce((a, b) => a + b, 0);
  const got = active ? Object.entries(r.samples).reduce((a, [k, n]) => a + Math.min(n, w.research.delivered[k] ?? 0), 0) : done ? total : 0;
  return (
    <div className={'rcard ' + state}>
      <div className="row between">
        <b>{r.name}</b>
        <span className="mono small">{done ? '✓' : fmtCredits(r.credits)}</span>
      </div>
      <p className="small muted">{r.description}</p>
      <div className="r-icons">
        {(r.unlocks.buildings ?? []).map((b) => (
          <img key={b} src={buildingIconUrl(b)} alt="" title={BUILDING[b].name} />
        ))}
        {(r.unlocks.recipes ?? []).map((x) => (
          <img key={x} src={itemIconUrl(RECIPE[x].outputs[0].item)} alt="" title={RECIPE[x].name} />
        ))}
      </div>
      <div className="small">{unlockList(r).join(' · ')}</div>
      <div className="label">Samples</div>
      <div className="r-samples">
        {Object.entries(r.samples).map(([k, n]) => {
          const have = done ? n : active ? Math.min(n, w.research.delivered[k] ?? 0) : 0;
          return (
            <span key={k} className="chip" title={itemName(k)}>
              <img src={itemIconUrl(k)} alt="" />
              {active ? `${have}/${n}` : n}
            </span>
          );
        })}
      </div>
      {(active || done) && (
        <div className="bar thin" style={{ marginTop: '0.4rem' }}>
          <div style={{ width: `${(got / total) * 100}%`, background: done ? 'var(--green)' : undefined }} />
        </div>
      )}
      {r.requires.length > 0 && !done && <div className="small muted">Requires {r.requires.map((q) => RESEARCH_BY_ID[q].name).join(', ')}</div>}
      {!done && !active && (
        <button className="btn primary wide" disabled={!!block} title={block || 'Pay credits and start; then deliver samples to an R&D Lab'} onClick={() => { w.startResearch(r.id); game.bump(); }}>
          {block || 'Start research'}
        </button>
      )}
      {active && (
        <button className="btn danger wide" onClick={() => { w.cancelResearch(); game.bump(); }} title="Refunds the credits; delivered samples are spent">
          Cancel (refund {fmtCredits(r.credits)})
        </button>
      )}
    </div>
  );
}

export function ResearchPanel({ game, onClose }: { game: Game; onClose: () => void }) {
  const w = game.world;
  const tiers = [...new Set(RESEARCH.map((r) => r.tier))].sort((a, b) => a - b);
  const labs = [...w.tf.values()].filter((t) => BUILDING[t.kind].lab).length;
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="panel modal research">
        <div className="panel-head">
          <div>
            <div className="title">Research & Development</div>
            <div className="small muted">
              {w.mode === 'sandbox'
                ? 'Sandbox: every building and recipe is already available.'
                : `${w.research.done.size}/${RESEARCH.length} complete · ${labs} R&D Lab${labs === 1 ? '' : 's'}${labs === 0 ? ' — build one (K) to deliver samples' : ''}`}
            </div>
          </div>
          <button className="x" onClick={onClose} title="Close (T / Esc)">✕</button>
        </div>
        <div className="rtree">
          {tiers.map((t) => (
            <div key={t} className="rcol">
              <div className="cat-label">Tier {t + 1}</div>
              {RESEARCH.filter((r) => r.tier === t).map((r) => (
                <Card key={r.id} game={game} r={r} />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
