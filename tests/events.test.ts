import { describe, expect, it } from 'vitest';
import { FIRST_EVENT, eventsSecond } from '../src/sim/events';
import { deserializeWorld, serializeWorld } from '../src/sim/serialize';
import { TICK_RATE } from '../src/sim/constants';
import { flatWorld } from './helpers';
import type { World } from '../src/sim/world';

/** advance time cheaply: jump ticks and run the per-second event check */
function seconds(w: World, n: number): void {
  for (let i = 0; i < n; i++) {
    w.tick += TICK_RATE;
    eventsSecond(w);
  }
}

describe('market events', () => {
  it('a boom raises the price of something the player makes, then expires', () => {
    const w = flatWorld(32, 'career');
    w.stats.producedTotal.iron_ingot = 50;
    const base = w.itemPrice('iron_ingot');
    seconds(w, FIRST_EVENT / TICK_RATE + 1);
    const ev = w.events.active!;
    expect(ev).toBeTruthy();
    expect(ev.item).toBe('iron_ingot'); // the only thing produced
    expect(ev.kind).toBe('boom');
    expect(w.itemPrice('iron_ingot')).toBeCloseTo(base * ev.mult);
    expect(ev.mult).toBeGreaterThanOrEqual(1.6);
    seconds(w, (ev.end - ev.start) / TICK_RATE + 1);
    expect(w.events.active).toBeNull();
    expect(w.itemPrice('iron_ingot')).toBeCloseTo(base);
    expect(w.events.next).toBeGreaterThan(w.tick);
  });

  it('waits while nothing is produced, never runs in sandbox, survives save/load', () => {
    const w = flatWorld(32, 'career');
    seconds(w, FIRST_EVENT / TICK_RATE + 5);
    expect(w.events.active).toBeNull();
    w.stats.producedTotal.copper_ingot = 10;
    seconds(w, 61);
    expect(w.events.active?.item).toBe('copper_ingot');
    const w2 = deserializeWorld(JSON.parse(JSON.stringify(serializeWorld(w, 't'))));
    expect(w2.events).toEqual(w.events);

    const s = flatWorld(32, 'sandbox');
    s.stats.producedTotal.iron_ingot = 50;
    seconds(s, FIRST_EVENT / TICK_RATE + 60);
    expect(s.events.active).toBeNull();
  });
});
