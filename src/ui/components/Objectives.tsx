import { useState } from 'react';
import type { Game } from '../../game/game';
import { MILESTONES } from '../../data/milestones';
import { milestoneProgress } from '../../sim/simulation';
import { fmtCredits } from '../format';
import { MegaProgress } from './MegaProgress';

export function Objectives({ game }: { game: Game }) {
  const [open, setOpen] = useState(true);
  const w = game.world;
  const done = MILESTONES.filter((m) => w.milestonesDone.has(m.id)).length;
  const active = MILESTONES.filter((m) => !w.milestonesDone.has(m.id)).slice(0, 3);
  return (
    <div className="objectives panel">
      <button className="panel-head clickable" onClick={() => setOpen(!open)}>
        <span className="title">Objectives</span>
        <span className="mono muted small">
          {done}/{MILESTONES.length} {open ? '▾' : '▸'}
        </span>
      </button>
      {open && (
        <div className="obj-list">
          {active.map((m) => {
            const p = milestoneProgress(w, m.id);
            return (
              <div key={m.id} className="obj">
                <div className="row between">
                  <b>{m.title}</b>
                  {w.mode === 'career' && <span className="mono accent small">+{fmtCredits(m.reward)}</span>}
                </div>
                <div className="muted small">{m.hint}</div>
                <div className="bar thin">
                  <div style={{ width: `${p * 100}%` }} />
                </div>
              </div>
            );
          })}
          {!active.length && (
            <div className="obj">
              <b>Grand Observatory</b>
              {[...w.tf.values()].some((t) => t.kind === 'observatory') ? (
                <MegaProgress game={game} compact />
              ) : (
                <div className="muted small">
                  {w.isBuildingUnlocked('observatory') ? 'Build the Grand Observatory (Storage & Trade tab) and deliver its four stages.' : 'Research Robotics to unlock the Grand Observatory — the final project.'}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
