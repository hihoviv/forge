import type { Game } from '../../game/game';
import { fmtNum, fmtTime } from '../format';

/** Shown once when the Grand Observatory is finished. */
export function Victory({ game, onExit }: { game: Game; onExit: () => void }) {
  const w = game.world;
  if (w.mega.completedAt < 0 || game.megaAck) return null;
  const made = Object.values(w.stats.producedTotal).reduce((a, b) => a + b, 0);
  return (
    <div className="modal-bg">
      <div className="modal panel scenario-result">
        <div className="result-title pos">The Grand Observatory is complete</div>
        <p>From one drill on a patch of ore to a working observatory. Your factory has reached the stars.</p>
        <div className="kv">
          <span>Time to finish</span>
          <span className="mono">{fmtTime(w.mega.completedAt / 60)}</span>
          <span>Revenue earned</span>
          <span className="mono">¢{fmtNum(Math.floor(w.stats.revenueTotal))}</span>
          <span>Items produced</span>
          <span className="mono">{fmtNum(made)}</span>
          <span>Buildings</span>
          <span className="mono">{w.tf.size}</span>
          <span>Research completed</span>
          <span className="mono">{w.research.done.size}</span>
        </div>
        <div className="row">
          <button className="btn primary" onClick={() => { game.megaAck = true; game.bump(); }}>
            Keep building
          </button>
          <button className="btn" onClick={onExit}>
            Exit to title
          </button>
        </div>
      </div>
    </div>
  );
}
