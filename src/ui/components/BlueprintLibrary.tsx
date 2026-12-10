import { useState } from 'react';
import type { Game } from '../../game/game';
import { BUILDING } from '../../data/buildings';
import { deleteFromLibrary, loadLibrary, saveToLibrary, suggestName, type SavedBlueprint } from '../../game/blueprintLibrary';
import { fmtCredits } from '../format';

/** Saved layouts shared by every game: save the current copy, pick one to paste, delete. */
export function BlueprintLibrary({ game, onClose }: { game: Game; onClose: () => void }) {
  const w = game.world;
  const [list, setList] = useState<SavedBlueprint[]>(() => loadLibrary());
  const [name, setName] = useState(() => (game.blueprint ? suggestName(game.blueprint) : ''));
  const [confirm, setConfirm] = useState<string | null>(null);
  const save = () => {
    if (!game.blueprint) return;
    setList(saveToLibrary(name, game.blueprint));
    game.notify('good', `Saved blueprint "${name.trim() || 'Blueprint'}"`);
  };
  const use = (s: SavedBlueprint) => {
    game.blueprint = structuredClone(s.bp);
    game.setTool({ type: 'paste' });
    onClose();
  };
  return (
    <div className="bp-lib panel" onMouseDown={(e) => e.stopPropagation()}>
      <div className="row between">
        <b>Blueprint library</b>
        <button className="btn ghost small" onClick={onClose} aria-label="Close">
          ✕
        </button>
      </div>
      {game.blueprint ? (
        <div className="row gap">
          <input className="input grow" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} placeholder="Name" />
          <button className="btn primary small" onClick={save} title="Save the current copy to the library">
            Save copy
          </button>
        </div>
      ) : (
        <div className="muted small">Copy some buildings first (⧉ Copy, drag over them), then save them here to reuse in any game.</div>
      )}
      <div className="bp-list">
        {!list.length && <div className="muted small">No saved blueprints yet.</div>}
        {list.map((s) => {
          const cost = s.bp.items.reduce((a, i) => a + (BUILDING[i.kind]?.cost ?? 0), 0);
          const locked = s.bp.items.filter((i) => !w.isBuildingUnlocked(i.kind)).length;
          return (
            <div key={s.name} className="bp-row">
              <div className="grow">
                <div>{s.name}</div>
                <div className="muted small mono">
                  {s.bp.items.length} buildings · {s.bp.w}×{s.bp.h} · {w.mode === 'career' ? fmtCredits(cost) : 'free'}
                  {locked > 0 && <span className="neg"> · {locked} locked</span>}
                </div>
              </div>
              <button className="btn small" onClick={() => use(s)} title="Pick up this blueprint to paste it (R rotates)">
                Use
              </button>
              {confirm === s.name ? (
                <button className="btn small danger" onClick={() => { setList(deleteFromLibrary(s.name)); setConfirm(null); }}>
                  Delete?
                </button>
              ) : (
                <button className="btn ghost small" onClick={() => setConfirm(s.name)} title="Delete from the library" aria-label={`Delete ${s.name}`}>
                  🗑
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
