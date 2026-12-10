import { BlueprintLibrary } from './BlueprintLibrary';
import { researchFor } from '../../data/research';
import type { Game } from '../../game/game';
import { useEffect, useState } from 'react';
import { BUILDING, BUILDINGS } from '../../data/buildings';
import { DIR_NAMES } from '../../core/types';
import { buildingIconUrl } from '../icons';
import { fmtCredits } from '../format';

const CATS: [string, string][] = [
  ['logistics', 'Logistics'],
  ['extraction', 'Extraction'],
  ['production', 'Production'],
  ['power', 'Power'],
  ['fluids', 'Fluids'],
  ['storage', 'Storage & Trade'],
];

export function Toolbar({ game }: { game: Game }) {
  const tool = game.tool;
  const [cat, setCat] = useState('logistics');
  const [libOpen, setLibOpen] = useState(false);
  // follow the selected building (hotkeys can pick one from another tab)
  const toolKind = tool.type === 'build' ? tool.kind : null;
  useEffect(() => {
    if (toolKind) setCat(BUILDING[toolKind].category);
  }, [toolKind]);
  return (
    <div className="toolbar">
      <div className="tools">
        <button className={'tool ' + (tool.type === 'select' ? 'on' : '')} onClick={() => game.setTool({ type: 'select' })} title="Select / inspect (Esc)">
          <span className="ico">⌖</span>
          <span>Select</span>
        </button>
        <button className={'tool danger ' + (tool.type === 'demolish' ? 'on' : '')} onClick={() => game.setTool(tool.type === 'demolish' ? { type: 'select' } : { type: 'demolish' })} title="Demolish — click or drag a rectangle (X). Full refund.">
          <span className="ico">⛏</span>
          <span>Demolish</span>
        </button>
        <button className="tool" onClick={() => game.rotate(1)} title="Rotate (R / Shift+R)">
          <span className="ico" style={{ transform: `rotate(${game.rot * 90}deg)` }}>➜</span>
          <span>{tool.type === 'build' ? DIR_NAMES[game.rot] : 'Rotate'}</span>
        </button>
        <button className={'tool ' + (tool.type === 'copy' ? 'on' : '')} onClick={() => game.setTool(tool.type === 'copy' ? { type: 'select' } : { type: 'copy' })} title="Copy — drag over buildings to copy them with their settings (Ctrl/⌘+C)">
          <span className="ico">⧉</span>
          <span>Copy</span>
        </button>
        <button className={'tool ' + (tool.type === 'paste' ? 'on' : '')} disabled={!game.blueprint} onClick={() => game.setTool(tool.type === 'paste' ? { type: 'select' } : { type: 'paste' })} title="Paste the last copy — R rotates it (Ctrl/⌘+V)">
          <span className="ico">⎘</span>
          <span>Paste</span>
        </button>
        <button className={'tool ' + (libOpen ? 'on' : '')} onClick={() => setLibOpen(!libOpen)} title="Blueprint library — save copies and reuse them in any game">
          <span className="ico">▤</span>
          <span>Library</span>
        </button>
        {libOpen && <BlueprintLibrary game={game} onClose={() => setLibOpen(false)} />}
        <button className="tool" onClick={() => game.undo()} disabled={!game.history.canUndo} title="Undo (Ctrl/⌘+Z)">
          <span className="ico">↶</span>
          <span>Undo</span>
        </button>
        <button className="tool" onClick={() => game.redo()} disabled={!game.history.canRedo} title="Redo (Ctrl/⌘+Shift+Z)">
          <span className="ico">↷</span>
          <span>Redo</span>
        </button>
      </div>
      <div className="catalog">
        <div className="cat-tabs" role="tablist">
          {CATS.map(([id, label]) => (
            <button key={id} data-cat={id} role="tab" aria-selected={cat === id} className={'cat-tab ' + (cat === id ? 'on' : '')} onClick={() => setCat(id)}>
              {label}
            </button>
          ))}
        </div>
        {[cat].map((cat) => (
          <div key={cat} className="cat">
            <div className="cat-items">
              {BUILDINGS.filter((b) => b.category === cat).map((b) => {
                const on = tool.type === 'build' && tool.kind === b.id;
                const afford = game.world.canAfford(b.cost);
                const unlocked = game.world.isBuildingUnlocked(b.id);
                return (
                  <button key={b.id} data-kind={b.id} className={'bcard ' + (on ? 'on ' : '') + (afford ? '' : 'poor ') + (unlocked ? '' : 'locked')} onClick={() => game.selectBuild(b.id)}>
                    {!unlocked && <span className="lock">🔒</span>}
                    <img src={buildingIconUrl(b.id)} alt="" draggable={false} />
                    {b.hotkey && <span className="hk">{b.hotkey}</span>}
                    <span className="nm">{b.name}</span>
                    <span className="cost mono">{fmtCredits(b.cost)}</span>
                    <div className="tip">
                      <b>{b.name}</b>
                      <span className="mono accent">{fmtCredits(b.cost)}</span>
                      <p>{b.description}</p>
                      {!unlocked && <span className="neg small">Requires research: {researchFor('building', b.id)?.name} — click to open Research</span>}
                      <span className="muted small">
                        {b.w}×{b.h} tiles{b.hotkey ? ` · hotkey ${b.hotkey}` : ''}
                        {b.upkeep && game.world.mode === 'career' ? ` · runs ¢${b.upkeep}/min` : ''}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
