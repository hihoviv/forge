import { BUILDING } from '../../data/buildings';
import type { World } from '../world';

/** Credits per minute a building costs to run at full load (0 when it has no running cost). */
export function upkeepPerMin(kind: string): number {
  return BUILDING[kind]?.upkeep ?? 0;
}

/**
 * Running costs, once per second (career only). Each machine with an `upkeep` rate is charged in
 * proportion to how much of the last second it actually worked (its utilisation accumulator), so
 * idle, starved or switched-off machines cost nothing. Must run before the utilisation trackers roll.
 */
export function upkeepSecond(w: World, ticksPerSecond: number): number {
  if (w.mode === 'sandbox') return 0;
  let total = 0;
  const charge = (kind: string, acc: number) => {
    const rate = upkeepPerMin(kind);
    if (rate > 0 && acc > 0) total += (rate / 60) * Math.min(1, acc / ticksPerSecond);
  };
  for (const [e, d] of w.drills.entries()) charge(w.tf.get(e)!.kind, d.util.acc);
  for (const [e, c] of w.crafters.entries()) charge(w.tf.get(e)!.kind, c.util.acc);
  for (const [e, g] of w.generators.entries()) charge(w.tf.get(e)!.kind, g.util.acc);
  for (const [e, f] of w.fluids.entries()) {
    charge(w.tf.get(e)!.kind, f.busy);
    f.busy = 0;
  }
  if (total > 0) w.payUpkeep(total);
  return total;
}
