import { Rng } from '../core/rng';
import { ITEM } from '../data/items';
import { TICK_RATE } from './constants';
import { obtainable } from './contracts';
import type { World } from './world';

/**
 * Market events (career only): every few game-minutes one item's price swings for a while.
 * A boom favours something the player already makes; a glut hits something they sell a lot of.
 * Deterministic per seed, saved with the world.
 */
export interface MarketEvent {
  item: string;
  kind: 'boom' | 'glut';
  mult: number;
  start: number;
  end: number;
}

export interface EventState {
  active: MarketEvent | null;
  /** tick at which the next event may start */
  next: number;
  count: number;
}

const MIN = 60 * TICK_RATE;
export const FIRST_EVENT = 8 * MIN;

export function newEventState(): EventState {
  return { active: null, next: FIRST_EVENT, count: 0 };
}

/** price multiplier from the current event for an item */
export function eventMult(w: World, item: string): number {
  const a = w.events.active;
  return a && a.item === item ? a.mult : 1;
}

const pct = (m: number) => `${m > 1 ? '+' : '−'}${Math.round(Math.abs(m - 1) * 100)}%`;

export function eventsSecond(w: World): void {
  if (w.mode !== 'career') return;
  const ev = w.events;
  const rng = new Rng((w.seed * 31 + ev.count * 977 + 12345) >>> 0);
  if (ev.active && w.tick >= ev.active.end) {
    w.notify('info', `Market for ${ITEM[ev.active.item].name} is back to normal`);
    ev.active = null;
    ev.next = w.tick + Math.round(rng.range(6, 10) * MIN);
    return;
  }
  if (ev.active || w.tick < ev.next) return;
  const st = w.stats;
  const made = obtainable(w).filter((id) => ITEM[id].price > 0 && !ITEM[id].fluid && (st.producedTotal[id] ?? 0) > 0);
  const sold = made.filter((id) => (st.soldTotal[id] ?? 0) >= 20);
  if (!made.length) {
    ev.next = w.tick + MIN; // nothing produced yet: try again shortly
    return;
  }
  const glut = sold.length > 0 && rng.next() < 0.3;
  // booms favour the more valuable things the player makes (a cheap raw ore boom is not worth reacting to)
  const valuable = [...made].sort((a, b) => ITEM[b].price - ITEM[a].price).slice(0, 3);
  const item = glut ? rng.pick(sold) : rng.pick(valuable);
  const mult = glut ? 0.6 : Math.round(rng.range(1.6, 2.0) * 20) / 20;
  const len = Math.round((glut ? 3 : 4) * MIN);
  ev.active = { item, kind: glut ? 'glut' : 'boom', mult, start: w.tick, end: w.tick + len };
  ev.count++;
  const name = ITEM[item].name;
  if (glut) w.notify('warn', `Market glut: ${name} sells for ${pct(mult)} for ${len / MIN} min — hold stock in a Storage Depot or switch products`);
  else w.notify('good', `Market boom: ${name} sells for ${pct(mult)} for ${len / MIN} min`);
}
