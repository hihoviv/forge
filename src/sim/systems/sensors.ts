import { DX, DY, type Entity } from '../../core/types';
import { BUILDING } from '../../data/buildings';
import { holding } from './inserters';
import type { World } from '../world';

/** Machines a sensor can switch: anything with a running state of its own. */
export function isSwitchable(w: World, e: Entity): boolean {
  return w.crafters.has(e) || w.drills.has(e) || w.inserters.has(e) || w.generators.has(e) || w.splitters.has(e);
}

/** How many of `item` the entity behind a sensor holds (inputs + outputs + fuel for machines). */
export function sensed(w: World, e: Entity, item: string): number {
  if (!e) return 0;
  const c = w.crafters.get(e);
  if (c) return holding(w, e, item) + (c.outputs[item] ?? 0);
  const d = w.drills.get(e);
  if (d) return d.out.filter((x) => x === item).length;
  return holding(w, e, item);
}

/** Entities whose footprint overlaps a sensor's (2·range+1)² control area. */
export function sensorTargets(w: World, s: Entity): Entity[] {
  const t = w.tf.get(s)!;
  const r = BUILDING[t.kind].sensor!.range;
  const out = new Set<Entity>();
  for (let y = t.y - r; y <= t.y + r; y++)
    for (let x = t.x - r; x <= t.x + r; x++) {
      const e = w.entityAt(x, y);
      if (e && e !== s && isSwitchable(w, e)) out.add(e);
    }
  return [...out];
}

/**
 * Evaluates every sensor 4× a second. A sensor reads the stock of one item in the building
 * behind it and compares it to a threshold; while the condition is false, every machine in its
 * control area is held (as if switched off). A machine covered by several sensors runs only when
 * all of them are satisfied.
 */
export function sensorSystem(w: World): void {
  if (w.tick % 15 !== 0) return;
  w.logicOff.clear();
  for (const [e, s] of w.sensors.entries()) {
    const t = w.tf.get(e)!;
    if (!s.item) {
      s.value = 0;
      s.out = true;
      continue;
    }
    const src = w.entityAt(t.x - DX[s.dir], t.y - DY[s.dir]);
    s.value = sensed(w, src, s.item);
    s.out = s.op === '<' ? s.value < s.threshold : s.value > s.threshold;
    if (!s.out) for (const m of sensorTargets(w, e)) w.logicOff.add(m);
  }
}
