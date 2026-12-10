import { useState } from 'react';
import type { Game } from '../../game/game';
import { AUTOSAVE_OPTIONS, getAutosaveMinutes, setAutosaveMinutes } from '../settings';

function ago(t: number): string {
  if (!t) return 'never';
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  return `${Math.floor(s / 3600)} h ago`;
}

/** Save popover: save, save under a new name, export to a file, autosave interval. */
export function SavePanel({ game, onClose }: { game: Game; onClose: () => void }) {
  const [name, setName] = useState(game.saveName);
  const [busy, setBusy] = useState(false);
  const [auto, setAuto] = useState(getAutosaveMinutes());
  const run = async (fn: () => Promise<void> | void) => {
    setBusy(true);
    await fn();
    setBusy(false);
    game.bump();
  };
  return (
    <div className="popover save-pop" onKeyDown={(e) => e.stopPropagation()}>
      <div className="label">Save name</div>
      <input
        className="input"
        value={name}
        maxLength={60}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void run(async () => { await game.save(name); onClose(); });
        }}
      />
      <div className="row gap">
        <button className="btn primary grow" disabled={busy || !name.trim()} onClick={() => run(async () => { await game.save(name); onClose(); })}>
          {name.trim() && name.trim() !== game.saveName ? 'Save as new' : 'Save'}
        </button>
        <button className="btn" disabled={busy} onClick={() => run(() => game.exportFile())} title="Download this factory as a .forge.json file you can back up or share">
          ⇩ Export file
        </button>
      </div>
      <div className="muted small">
        {game.unsaved ? '● Unsaved changes' : '✓ All changes saved'} · saved {ago(game.lastSaved)}
        {game.lastAutosave ? ` · autosaved ${ago(game.lastAutosave)}` : ''}
      </div>
      <div className="label">Autosave</div>
      <div className="seg small">
        {AUTOSAVE_OPTIONS.map((m) => (
          <button
            key={m}
            className={auto === m ? 'on' : ''}
            onClick={() => {
              setAutosaveMinutes(m);
              setAuto(m);
            }}
          >
            {m ? `${m} min` : 'Off'}
          </button>
        ))}
      </div>
      <div className="muted small">Autosaves go to “{game.saveName} (autosave)” and never overwrite your own save.</div>
    </div>
  );
}
