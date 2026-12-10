import { MILESTONES } from '../data/milestones';
import { MAX_TICKS_PER_FRAME, TICK_RATE } from './constants';
import { beltSecond, beltSystem } from './systems/belts';
import { inserterSystem } from './systems/inserters';
import { powerSecond, powerSystem } from './systems/power';
import { splitterSecond, splitterSystem } from './systems/splitters';
import { tunnelSystem } from './systems/tunnels';
import { sensorSystem } from './systems/sensors';
import { upkeepSecond } from './systems/upkeep';
import { fluidSecond, fluidSystem } from './systems/fluids';
import { scenarioSecond } from './scenario';
import { contractsSecond } from './contracts';
import { eventsSecond } from './events';
import { crafterSystem, drillSystem, machineSecond, outputSystem } from './systems/machines';
import type { World } from './world';

/** One fixed-timestep tick of the whole factory. Pure function of world state. */
export function tickWorld(w: World): void {
  sensorSystem(w);
  fluidSystem(w);
  drillSystem(w);
  powerSystem(w);
  crafterSystem(w);
  outputSystem(w);
  inserterSystem(w);
  splitterSystem(w);
  tunnelSystem(w);
  beltSystem(w);
  w.tick++;
  if (w.tick % TICK_RATE === 0) {
    beltSecond(w);
    upkeepSecond(w, TICK_RATE);
    machineSecond(w, TICK_RATE);
    powerSecond(w, TICK_RATE);
    fluidSecond(w);
    splitterSecond(w);
    w.marketSecond();
    eventsSecond(w);
    contractsSecond(w);
    scenarioSecond(w);
    w.stats.roll(w.mode === 'sandbox' ? 0 : w.credits);
    checkMilestones(w);
  }
}

export function milestoneProgress(w: World, id: string): number {
  const m = MILESTONES.find((x) => x.id === id)!;
  const g = m.goal;
  let cur = 0, target = 1;
  if (g.type === 'built') { cur = w.builtTotal[g.building] ?? 0; target = g.count; }
  else if (g.type === 'produced') { cur = w.stats.producedTotal[g.item] ?? 0; target = g.count; }
  else if (g.type === 'research') { cur = w.research.done.size; target = g.count; }
  else { cur = w.stats.revenueTotal; target = g.amount; }
  return Math.min(1, cur / target);
}

function checkMilestones(w: World): void {
  for (const m of MILESTONES) {
    if (w.milestonesDone.has(m.id)) continue;
    if (milestoneProgress(w, m.id) >= 1) {
      w.milestonesDone.add(m.id);
      w.earn(m.reward);
      if (w.mode === 'career') w.stats.reward(m.reward);
      w.emit({ type: 'milestone', id: m.id });
      w.notify('good', `Objective complete: ${m.title}${w.mode === 'career' ? ` (+¢${m.reward.toLocaleString()})` : ''}`);
    }
  }
}

/**
 * Drives the world at a fixed 60 Hz timestep independent of the display refresh rate.
 * `speed` multiplies simulated time; if a frame would need more than MAX_TICKS_PER_FRAME ticks
 * the surplus is dropped and `lagging` is raised so the HUD can report it honestly.
 */
export class Simulation {
  speed = 1;
  private acc = 0;
  lagging = false;
  /** exponential moving average of milliseconds spent per tick */
  tickMs = 0;
  ticksLastFrame = 0;

  constructor(public world: World) {}

  update(realDtMs: number): void {
    if (this.speed === 0) {
      this.ticksLastFrame = 0;
      this.lagging = false;
      return;
    }
    this.acc += (Math.min(realDtMs, 250) / 1000) * TICK_RATE * this.speed;
    let n = Math.floor(this.acc);
    this.lagging = false;
    if (n > MAX_TICKS_PER_FRAME) {
      n = MAX_TICKS_PER_FRAME;
      this.lagging = true;
      this.acc = 0;
    } else this.acc -= n;
    if (n === 0) {
      this.ticksLastFrame = 0;
      return;
    }
    const t0 = performance.now();
    for (let i = 0; i < n; i++) tickWorld(this.world);
    const per = (performance.now() - t0) / n;
    this.tickMs = this.tickMs ? this.tickMs * 0.9 + per * 0.1 : per;
    this.ticksLastFrame = n;
  }
}
