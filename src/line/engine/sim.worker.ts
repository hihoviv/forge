import type { Plan } from '../model/plan';
import { simulate, spread, type SimResult, type Spread } from './simulate';

export interface SimRequest { plan: Plan; hours: number; seed: number; goal: number }
export type SimReply = { result: SimResult; spread: Spread } | { error: string };

/** simulated days behind the "typical range"; fewer for very busy lines so the answer still comes quickly */
const runsFor = (batches: number) => Math.max(10, Math.min(40, Math.round(3_000_000 / Math.max(1, batches))));

self.onmessage = (e: MessageEvent<SimRequest>) => {
  const { plan, hours, seed, goal } = e.data;
  let reply: SimReply;
  try {
    const result = simulate(plan, hours, seed);
    reply = { result, spread: spread(plan, hours, goal, runsFor(result.batches), seed) };
  } catch (err) {
    reply = { error: err instanceof Error ? err.message : 'The simulation failed.' };
  }
  self.postMessage(reply);
};
