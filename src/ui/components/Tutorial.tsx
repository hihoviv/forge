import { useEffect } from 'react';
import type { Game } from '../../game/game';
import { TUTORIAL } from '../../game/tutorial';

/** Guided first-game walkthrough. Steps advance on their own when the real game state satisfies them. */
export function Tutorial({ game }: { game: Game }) {
  const t = game.tutorial!;
  const step = TUTORIAL[t.step];
  // glow the first highlighted element that exists right now
  useEffect(() => {
    if (!step.highlight) return;
    let el: Element | null = null;
    for (const sel of step.highlight.split(',')) {
      el = document.querySelector(sel.trim());
      if (el) break;
    }
    el?.classList.add('tut-glow');
    return () => el?.classList.remove('tut-glow');
  });
  return (
    <div className={'tutorial panel ' + (game.panel ? 'docked' : '')} role="dialog" aria-label="Tutorial">
      <div className="row between">
        <span className="label">
          Tutorial · {t.step + 1}/{TUTORIAL.length}
        </span>
        <button className="link small" onClick={() => game.endTutorial(true)} title="Hide the tutorial (restart it from Help)">
          Skip
        </button>
      </div>
      <div className="bar thin">
        <div style={{ width: `${(t.step / (TUTORIAL.length - 1)) * 100}%` }} />
      </div>
      <b className="tut-title">{step.title}</b>
      <p className="tut-body">{step.body}</p>
      <div className="row gap">
        {t.focus && (
          <button className="btn small" onClick={() => game.focusTile(t.focus!.x + (t.focus!.w >> 1), t.focus!.y + (t.focus!.h >> 1))}>
            ◎ Show me
          </button>
        )}
        {step.manual && (
          <button className="btn primary small" onClick={() => game.nextTutorialStep()}>
            Finish tutorial
          </button>
        )}
        {!step.manual && <span className="muted small">Completes automatically when you do it.</span>}
      </div>
    </div>
  );
}
