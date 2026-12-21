import type { Plan } from '../model/plan';
import { improve, type Improvement } from './improve';
import { simulate, spread, type SimResult, type Spread } from './simulate';

export interface SimRequest { plan: Plan; hours: number; seed: number; goal: number }
/** The run comes first; `improvement` follows in a second message because it takes longer. */
export type SimReply = { result: SimResult; spread: Spread } | { improvement: Improvement } | { error: string };

/** simulated days behind the "typical range"; fewer for very busy lines so the answer still comes quickly */
const runsFor = (batches: number) => Math.max(10, Math.min(40, Math.round(3_000_000 / Math.max(1, batches))));

self.onmessage = (e: MessageEvent<SimRequest>) => {
  const { plan, hours, seed, goal } = e.data;
  const reply = (r: SimReply) => self.postMessage(r);
  try {
    const result = simulate(plan, hours, seed);
    reply({ result, spread: spread(plan, hours, goal, runsFor(result.batches), seed) });
    reply({ improvement: improve(plan, seed) });
  } catch (err) {
    reply({ error: err instanceof Error ? err.message : 'The simulation failed.' });
  }
};
