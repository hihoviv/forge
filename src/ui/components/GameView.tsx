import { useEffect, useRef, useState } from 'react';
import type { Game } from '../../game/game';
import { useGame } from '../useGame';
import { TopBar } from './TopBar';
import { Toolbar } from './Toolbar';
import { Inspector } from './Inspector';
import { StatsPanel } from './StatsPanel';
import { Minimap } from './Minimap';
import { Objectives } from './Objectives';
import { Toasts, NotesPanel } from './Notifications';
import { HelpOverlay } from './Help';
import { CursorTip, TileInfo, PerfOverlay } from './Overlays';

export type Panel = 'stats' | 'help' | 'notes' | 'settings' | null;

export function GameView({ game, onExit }: { game: Game; onExit: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [mouse, setMouse] = useState<{ x: number; y: number } | null>(null);
  useGame(game);

  useEffect(() => {
    let alive = true;
    game.mount(host.current!).then(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, [game]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA') || e.metaKey || e.ctrlKey) return;
      const k = e.key.toLowerCase();
      if (k === 'p') setPanel((p) => (p === 'stats' ? null : 'stats'));
      else if (k === 'h' || k === '?') setPanel((p) => (p === 'help' ? null : 'help'));
      else if (k === 'n') setPanel((p) => (p === 'notes' ? null : 'notes'));
      else if (k === 'escape') setPanel(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const toggle = (p: Panel) => setPanel((cur) => (cur === p ? null : p));

  return (
    <div className="game" onMouseMove={(e) => setMouse({ x: e.clientX, y: e.clientY })} onMouseLeave={() => setMouse(null)}>
      <div ref={host} className="viewport" />
      <div className="vignette" />
      {!ready && (
        <div className="splash overlay-splash">
          <div className="loader" />
          <div className="muted">Forging procedural art…</div>
        </div>
      )}
      {ready && (
        <>
          <TopBar game={game} panel={panel} toggle={toggle} onExit={onExit} />
          <Objectives game={game} />
          {panel === 'stats' && <StatsPanel game={game} onClose={() => setPanel(null)} />}
          {panel === 'notes' && <NotesPanel game={game} onClose={() => setPanel(null)} />}
          {panel === 'help' && <HelpOverlay onClose={() => setPanel(null)} />}
          <Inspector game={game} />
          <Toolbar game={game} />
          <Minimap game={game} />
          <Toasts game={game} />
          <TileInfo game={game} />
          {mouse && <CursorTip game={game} x={mouse.x} y={mouse.y} />}
          {game.showPerf && <PerfOverlay game={game} />}
          {game.sim.speed === 0 && <div className="paused-banner">PAUSED · Space to resume</div>}
        </>
      )}
    </div>
  );
}
