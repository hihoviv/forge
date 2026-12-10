import { useCallback, useEffect, useState } from 'react';
import { Game } from './game/game';
import { createWorld, loadWorld } from './game/newGame';
import { AUTOSAVE_SUFFIX, readSave } from './persistence/saves';
import type { GameMode } from './sim/world';
import { Menu } from './ui/components/Menu';
import { GameView } from './ui/components/GameView';
import { ErrorBoundary } from './ui/components/ErrorBoundary';
import { applyUiScale } from './ui/settings';
import { SCENARIO_BY_ID } from './data/scenarios';

type Screen = { s: 'menu' } | { s: 'loading'; text: string } | { s: 'game'; game: Game } | { s: 'error'; text: string };

export function App() {
  const [screen, setScreen] = useState<Screen>({ s: 'menu' });

  useEffect(() => applyUiScale(), []);

  // development-only render benchmark: http://localhost:5179/#bench loads the 200-cell test factory
  useEffect(() => {
    if (!import.meta.env.DEV || location.hash !== '#bench') return;
    void (async () => {
      const [{ flatWorld }, { buildMegaFactory, fuelPresses }] = await Promise.all([import('../tests/helpers'), import('../tests/factory')]);
      const w = flatWorld(256, 'sandbox');
      buildMegaFactory(w, 13, 16);
      const game = new Game(w, 'Benchmark');
      setInterval(() => fuelPresses(w), 5000);
      setScreen({ s: 'game', game });
    })();
  }, []);

  const start = useCallback(async (seed: number, mode: GameMode, scenario?: string, tutorial = false) => {
    const sc = scenario ? SCENARIO_BY_ID[scenario] : undefined;
    setScreen({ s: 'loading', text: sc ? `Preparing scenario “${sc.name}”` : `Surveying terrain · seed ${seed}` });
    try {
      const world = await createWorld(seed, mode, scenario);
      const game = new Game(world, sc ? `Scenario · ${sc.name}` : tutorial ? 'Tutorial factory' : `${mode === 'sandbox' ? 'Sandbox' : 'Career'} ${seed}`);
      game.wantTutorial = tutorial;
      setScreen({ s: 'game', game });
    } catch (e) {
      setScreen({ s: 'error', text: String(e) });
    }
  }, []);

  const load = useCallback(async (name: string) => {
    setScreen({ s: 'loading', text: `Loading “${name}”` });
    try {
      const save = await readSave(name);
      if (!save) throw new Error('Save not found');
      const world = await loadWorld(save);
      // keep saving into the player's own slot when they continue from an autosave
      const game = new Game(world, name.endsWith(AUTOSAVE_SUFFIX) ? name.slice(0, -AUTOSAVE_SUFFIX.length) : name);
      if (save.ui?.tutorialStep !== undefined) game.wantTutorial = save.ui.tutorialStep;
      game.megaAck = !!save.ui?.megaAck;
      setScreen({ s: 'game', game });
    } catch (e) {
      setScreen({ s: 'error', text: String(e) });
    }
  }, []);

  const exit = useCallback(() => {
    setScreen((cur) => {
      if (cur.s === 'game') cur.game.destroy();
      return { s: 'menu' };
    });
  }, []);

  if (screen.s === 'menu') return <Menu onStart={start} onLoad={load} />;
  if (screen.s === 'loading')
    return (
      <div className="splash">
        <div className="logo big">FORGE</div>
        <div className="loader" />
        <div className="muted">{screen.text}</div>
      </div>
    );
  if (screen.s === 'error')
    return (
      <div className="splash">
        <div className="logo big">FORGE</div>
        <div className="error">{screen.text}</div>
        <button className="btn" onClick={() => setScreen({ s: 'menu' })}>Back</button>
      </div>
    );
  return (
    <ErrorBoundary key={screen.game.saveName + screen.game.world.seed} game={screen.game} onExit={exit}>
      <GameView game={screen.game} onExit={exit} />
    </ErrorBoundary>
  );
}
