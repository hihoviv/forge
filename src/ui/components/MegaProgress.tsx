import type { Game } from '../../game/game';
import { MEGA_STAGES } from '../../data/megaproject';
import { itemName } from '../../data/items';
import { itemIconUrl } from '../icons';
import { fmtCredits } from '../format';

/** Stage list and per-item delivery bars for the Grand Observatory. */
export function MegaProgress({ game, compact = false }: { game: Game; compact?: boolean }) {
  const w = game.world, m = w.mega;
  const st = MEGA_STAGES[m.stage];
  return (
    <div className="mega">
      {!compact && (
        <div className="mega-stages">
          {MEGA_STAGES.map((s, i) => (
            <span key={s.name} className={'mega-stage ' + (i < m.stage ? 'done' : i === m.stage ? 'cur' : '')} title={s.description}>
              {i < m.stage ? '✓ ' : ''}
              {s.name}
            </span>
          ))}
        </div>
      )}
      {st ? (
        <>
          <div className="row between">
            <b>
              Stage {m.stage + 1}/{MEGA_STAGES.length}: {st.name}
            </b>
            {w.mode === 'career' && <span className="mono accent small">+{fmtCredits(st.reward)}</span>}
          </div>
          {!compact && <div className="muted small">{st.description} Belt the goods into any side.</div>}
          {Object.entries(st.needs).map(([item, n]) => {
            const d = m.delivered[item] ?? 0;
            return (
              <div key={item} className="mega-need">
                <img className="ico16" src={itemIconUrl(item)} alt="" />
                <span className="grow small">{itemName(item)}</span>
                <span className="mono small">
                  {d}/{n}
                </span>
                <div className="bar thin">
                  <div style={{ width: `${(d / n) * 100}%` }} />
                </div>
              </div>
            );
          })}
        </>
      ) : (
        <div className="pos">The Grand Observatory is complete. Your factory has reached the stars.</div>
      )}
    </div>
  );
}
