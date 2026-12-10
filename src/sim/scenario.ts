import { ITEM } from '../data/items';
import { SCENARIO_BY_ID, type ScenarioDef } from '../data/scenarios';
import { TICK_RATE } from './constants';
import type { World } from './world';

export interface ScenarioState {
  id: string;
  /** tick the scenario started at */
  start: number;
  result: 'won' | 'lost' | null;
  /** tick the result was decided */
  endTick: number | null;
}

export function scenarioDef(w: World): ScenarioDef | null {
  return w.scenario ? SCENARIO_BY_ID[w.scenario.id] ?? null : null;
}

/** Current measured value toward the goal and the target. */
export function scenarioProgress(w: World): { value: number; target: number; label: string } | null {
  const def = scenarioDef(w);
  if (!def) return null;
  const g = def.goal;
  switch (g.type) {
    case 'produce':
      return { value: w.stats.producedTotal[g.item] ?? 0, target: g.amount, label: `Produce ${g.amount.toLocaleString()} ${ITEM[g.item].name}` };
    case 'revenue':
      return { value: w.stats.revenueTotal, target: g.amount, label: `Earn ¢${g.amount.toLocaleString()} revenue` };
    case 'credits':
      return { value: w.credits, target: g.amount, label: `Reach a ¢${g.amount.toLocaleString()} balance` };
  }
}

/** Seconds of the time limit left (0 when over). */
export function scenarioTimeLeft(w: World): number {
  const def = scenarioDef(w);
  if (!def || !w.scenario) return 0;
  const end = w.scenario.endTick ?? w.tick;
  return Math.max(0, def.timeLimit - (end - w.scenario.start) / TICK_RATE);
}

/** Once per second: decide win / loss. */
export function scenarioSecond(w: World): void {
  const s = w.scenario;
  if (!s || s.result) return;
  const p = scenarioProgress(w)!;
  if (p.value >= p.target) {
    s.result = 'won';
    s.endTick = w.tick;
    w.emit({ type: 'notify', level: 'good', text: `Scenario complete: ${p.label}!` });
    w.emit({ type: 'scenario', result: 'won' });
  } else if (scenarioTimeLeft(w) <= 0) {
    s.result = 'lost';
    s.endTick = w.tick;
    w.emit({ type: 'notify', level: 'warn', text: 'Time is up — the scenario goal was not reached.' });
    w.emit({ type: 'scenario', result: 'lost' });
  }
}
