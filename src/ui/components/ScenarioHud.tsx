import type { Game } from '../../game/game';
import { scenarioDef, scenarioProgress, scenarioTimeLeft } from '../../sim/scenario';
import { fmtNum } from '../format';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Goal, measured progress and the remaining time of the active challenge scenario. */
export function ScenarioHud({ game, onExit }: { game: Game; onExit: () => void }) {
  const w = game.world;
  const def = scenarioDef(w);
  const p = scenarioProgress(w);
  if (!def || !p || !w.scenario) return null;
  const left = scenarioTimeLeft(w);
  const frac = Math.max(0, Math.min(1, p.value / p.target));
  const res = w.scenario.result;
  const used = def.timeLimit - left;
  return (
    <>
      <div className={'scenario-hud panel' + (left < 120 && !res ? ' urgent' : '')}>
        <div className="row between">
          <b>{def.name}</b>
          <span className="mono">{res ? (res === 'won' ? 'WON' : 'LOST') : clock(left)}</span>
        </div>
        <div className="small">{p.label}</div>
        <div className="bar">
          <div style={{ width: `${frac * 100}%` }} />
        </div>
        <div className="mono small muted">
          {fmtNum(Math.floor(p.value))} / {fmtNum(p.target)}
        </div>
      </div>
      {res && !game.scenarioAck && (
        <div className="modal-bg">
          <div className="modal panel scenario-result">
            <div className={'result-title ' + (res === 'won' ? 'pos' : 'neg')}>{res === 'won' ? 'Goal reached' : 'Out of time'}</div>
            <p>
              {res === 'won'
                ? `${def.name} completed in ${clock(used)} with ${clock(left)} to spare.${game.newRecord ? ' New personal best!' : ''}`
                : `${def.name}: ${fmtNum(Math.floor(p.value))} of ${fmtNum(p.target)} when the clock ran out.`}
            </p>
            <div className="kv">
              <span>Revenue earned</span>
              <span className="mono">¢{fmtNum(Math.floor(w.stats.revenueTotal))}</span>
              <span>Buildings</span>
              <span className="mono">{w.tf.size}</span>
            </div>
            <div className="row">
              <button className="btn primary" onClick={() => { game.scenarioAck = true; game.bump(); }}>
                Keep playing
              </button>
              <button className="btn" onClick={onExit}>
                Exit to title
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
