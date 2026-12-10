import { useEffect, useRef, useState } from 'react';
import type { Game } from '../../game/game';
import { useGame } from '../useGame';
import { ScenarioHud } from './ScenarioHud';
import { TopBar } from './TopBar';
import { Toolbar } from './Toolbar';
import { Inspector } from './Inspector';
import { StatsPanel } from './StatsPanel';
import { Minimap } from './Minimap';
import { Objectives } from './Objectives';
import { Tutorial } from './Tutorial';
import { Victory } from './Victory';
import { Toasts, NotesPanel } from './Notifications';
import { HelpOverlay } from './Help';
import { ResearchPanel } from './Research';
import { ContractsPanel } from './Contracts';
import { CursorTip, TileInfo, PerfOverlay } from './Overlays';

export type Panel = Game['panel'];

export function GameView({ game, onExit }: { game: Game; onExit: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [mouse, setMouse] = useState<{ x: number; y: number } | null>(null);
  useGame(game);
  const panel = game.panel;
  const setPanel = (p: Panel) => game.setPanel(p);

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
      if (k === 'p') game.togglePanel('stats');
      else if (k === 'h' || k === '?') game.togglePanel('help');
      else if (k === 'n') game.togglePanel('notes');
      else if (k === 't') game.togglePanel('research');
      else if (k === 'c') game.togglePanel('contracts');
      else if (k === 'escape') game.setPanel(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [game]);

  const toggle = (p: Exclude<Panel, null>) => game.togglePanel(p);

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
          {game.tutorial ? <Tutorial game={game} /> : <Objectives game={game} />}
          <ScenarioHud game={game} onExit={onExit} />
          {panel === 'stats' && <StatsPanel game={game} onClose={() => setPanel(null)} />}
          {panel === 'notes' && <NotesPanel game={game} onClose={() => setPanel(null)} />}
          <Victory game={game} onExit={onExit} />
          {panel === 'help' && <HelpOverlay onClose={() => setPanel(null)} onTutorial={() => { setPanel(null); game.startTutorial(); }} />}
          {panel === 'contracts' && <ContractsPanel game={game} onClose={() => setPanel(null)} />}
          {panel === 'research' && <ResearchPanel game={game} onClose={() => setPanel(null)} />}
          <Inspector game={game} />
          <Toolbar game={game} />
          <Minimap game={game} />
          <Toasts game={game} />
          <TileInfo game={game} />
          {mouse && <CursorTip game={game} x={mouse.x} y={mouse.y} />}
          {game.showPerf && <PerfOverlay game={game} />}
          {game.sim.speed === 0 && <div className="paused-banner">PAUSED · Space to resume</div>}
          {game.renderer.overlayMode === 'heat' && (
            <div className="heat-legend panel">
              <span>Utilisation · last minute</span>
              <div className="heat-ramp" />
              <div className="row between mono small">
                <span>idle</span>
                <span>50%</span>
                <span>saturated</span>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
