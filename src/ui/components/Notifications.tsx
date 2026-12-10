import { useEffect } from 'react';
import type { Game } from '../../game/game';

export function Toasts({ game }: { game: Game }) {
  const now = performance.now();
  const live = game.notes.filter((n) => now - n.t < 5000).slice(0, 4);
  return (
    <div className="toasts">
      {live.map((n) => (
        <div
          key={n.id}
          className={'toast ' + n.level}
          style={{ opacity: Math.min(1, (5000 - (now - n.t)) / 600) }}
          onClick={() => n.x !== undefined && game.focusTile(n.x, n.y!)}
        >
          {n.text}
          {n.x !== undefined && <span className="muted small"> · click to view</span>}
        </div>
      ))}
    </div>
  );
}

export function NotesPanel({ game, onClose }: { game: Game; onClose: () => void }) {
  useEffect(() => {
    for (const n of game.notes) n.read = true;
    game.bump();
  }, [game]);
  return (
    <div className="notes panel">
      <div className="panel-head">
        <div className="title">Notifications</div>
        <button
          className="link small"
          onClick={() => {
            game.notes = [];
            game.bump();
          }}
        >
          Clear
        </button>
        <button className="x" onClick={onClose}>✕</button>
      </div>
      <div className="note-list">
        {game.notes.map((n) => (
          <button key={n.id} className={'note ' + n.level} onClick={() => n.x !== undefined && game.focusTile(n.x, n.y!)}>
            <span>{n.text}</span>
            <span className="muted small mono">{Math.round((performance.now() - n.t) / 1000)}s ago</span>
          </button>
        ))}
        {!game.notes.length && <div className="muted small pad">No notifications.</div>}
      </div>
    </div>
  );
}
