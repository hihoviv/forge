import type { Plan, Step } from '../model/plan';
import { LIMITS } from '../model/plan';
import { analyse } from './analyse';
import { simulate, spread } from './simulate';
import { suggest } from './suggest';

/** One thing to change: more machines at a step, more room after it, or one more person in a shared team. */
export type Move = { people: number } | { step: string; machines: number } | { step: string; buffer: number };

/** A set of changes with the effect it had in simulated days, not on paper. */
export interface Tested {
  moves: Move[];
  plan: Plan;
  typical: number;
  /** share of days that reached the target */
  hit: number;
  /** more finished units on a typical day than now */
  gain: number;
  /** price of the added machines; room is not priced */
  cost: number;
  /** working days until the extra sales cover the cost; null when they never do */
  paybackDays: number | null;
  /** extra wages a day */
  wages: number;
}

export interface Improvement { runs: number; now: { typical: number; hit: number }; singles: Tested[]; combined: Tested | null }

const MAX_MOVES = 8;
/** simulated batches to spend in total: about three seconds of work */
const BUDGET = 8_000_000;
const RELIABLE = 0.9;

function apply(p: Plan, moves: Move[]): Plan {
  const people = moves.reduce((n, m) => n + ('people' in m ? m.people : 0), 0);
  return { ...p, ...(people && p.team ? { team: p.team + people } : {}), steps: p.steps.map((s) => moves.reduce<Step>((o, m) => ('people' in m || m.step !== s.id ? o : 'machines' in m ? { ...o, machines: o.machines + m.machines } : { ...o, buffer: m.buffer }), s)) };
}

/** Try each single change in simulated days, then keep adding the best one until the target is met 9 days in 10. */
export function improve(p: Plan, seed: number): Improvement {
  const goal = p.target.perDay, a = analyse(p), feeding = p.steps.filter((s) => a.order.includes(s.id));
  const batches = simulate(p, p.hoursPerDay, seed).batches;
  const runs = Math.max(5, Math.min(20, Math.round(BUDGET / (batches * (feeding.length * 2 + 1) * MAX_MOVES))));
  const day = (q: Plan) => spread(q, p.hoursPerDay, goal, runs, seed);
  const now = day(p);
  const margin = a.perDay > 0 ? (a.revenue - a.costs.materials - a.costs.running) / a.perDay : 0;

  const test = (moves: Move[]): Tested => {
    const plan = apply(p, moves), s = day(plan);
    const cost = plan.steps.reduce((n, x, i) => n + (x.machines - p.steps[i].machines) * x.machinePrice, 0);
    // more than the target is not sold
    const extra = (Math.min(goal, s.typical) - Math.min(goal, now.typical)) * margin;
    const wages = ((plan.team ?? 0) - (p.team ?? 0)) * p.wagePerHour * p.hoursPerDay;
    return { moves, plan, typical: s.typical, hit: s.hit, gain: s.typical - now.typical, cost, wages, paybackDays: extra > wages ? cost / (extra - wages) : null };
  };
  const options = (q: Plan): Move[] => [...(q.team && q.team < LIMITS.team[1] ? [{ people: 1 }] : []), ...q.steps.filter((s) => a.order.includes(s.id)).flatMap((s): Move[] => [
    ...(s.machines < LIMITS.machines[1] ? [{ step: s.id, machines: 1 }] : []),
    ...(s.buffer !== null && s.output.material !== p.target.material ? [{ step: s.id, buffer: Math.min(LIMITS.buffer[1], Math.max(s.buffer * 2, s.output.qty * 2)) }] : []),
  ])];
  const mean = (t: Tested) => t.hit * goal + t.typical;
  const best = (list: Tested[]) => list.sort((x, y) => mean(y) - mean(x) || x.cost - y.cost || x.wages - y.wages)[0];

  const tried = options(p).map((m) => test([m]));
  const singles = tried.filter((t) => t.gain > now.typical * 0.01).sort((x, y) => y.gain - x.gain || x.cost - y.cost);
  if (now.hit >= RELIABLE) return { runs, now, singles: [], combined: null };

  // two steps can hold each other back, so also start from everything the averages call for
  const paper = suggest(p, a).find((s) => s.kind === 'reach-target');
  let top = best([...tried, ...(paper ? [test([...Object.entries(paper.machines).map(([step, machines]) => ({ step, machines })), ...(paper.people ? [{ people: paper.people }] : [])])] : [])]);
  for (let i = 1; top && i < MAX_MOVES && top.hit < RELIABLE; i++) {
    const from = top;
    const next = best(options(from.plan).map((m) => test([...from.moves, m])));
    if (!next || mean(next) <= mean(from) + goal * 0.005) break;
    top = next;
  }
  if (!top || mean(top) <= now.hit * goal + now.typical) return { runs, now, singles, combined: null };
  // drop anything that turned out not to matter
  for (const m of [...top.moves]) {
    const less = test(top.moves.filter((x) => x !== m));
    if (less.moves.length && less.hit >= Math.min(RELIABLE, top.hit) && less.typical >= top.typical * 0.995) top = less;
  }
  return { runs, now, singles, combined: top };
}
