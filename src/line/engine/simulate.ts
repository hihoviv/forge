import { Rng } from '../../core/rng';
import { hands, type Plan, type Step } from '../model/plan';
import { analyse, goodPerBatch } from './analyse';

/** working days run before the measured one when days carry on from each other */
const WARM_DAYS = 3;

/** What a step's machines spend their time on. */
export const STATES = ['working', 'waiting', 'full', 'down', 'nobody'] as const;
export type MachineState = (typeof STATES)[number];

export interface StepTrace {
  /** share of machine time per state, over the whole run */
  share: Record<MachineState, number>;
  /** the same per time slice, for playback */
  slices: Record<MachineState, number[]>;
  /** output waiting after this step at the end of each slice */
  stock: number[];
  made: number;
  scrapped: number;
  breakdowns: number;
}

export interface SimResult {
  hours: number;
  sliceSec: number;
  /** good finished units, cumulative, at the end of each slice */
  shipped: number[];
  total: number;
  firstOutSec: number | null;
  steps: Record<string, StepTrace>;
  /** share of a shared team that is busy, per slice; empty without one */
  team: number[];
  batches: number;
}

export const SLICES = 240;
/** shortcut: runs above this many batches are refused; move to a rate-based model if longer runs are needed */
export const MAX_BATCHES = 1_500_000;

interface Ev {
  t: number;
  seq: number;
  step: number;
  kind: 'done' | 'fail' | 'repaired' | 'free';
  /** work left in the current batch */
  left: number;
  /** running time until this machine's next breakdown */
  ttf: number;
}

const before = (a: Ev, b: Ev) => a.t < b.t || (a.t === b.t && a.seq < b.seq);

class Heap {
  private a: Ev[] = [];
  get size() { return this.a.length; }
  push(e: Ev): void {
    const a = this.a;
    let i = a.push(e) - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (!before(e, a[up])) break;
      a[i] = a[up];
      i = up;
    }
    a[i] = e;
  }
  peek(): Ev | undefined { return this.a[0]; }
  pop(): Ev {
    const a = this.a, top = a[0], e = a.pop()!;
    if (a.length) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= a.length) break;
        if (c + 1 < a.length && before(a[c + 1], a[c])) c++;
        if (!before(a[c], e)) break;
        a[i] = a[c];
        i = c;
      }
      a[i] = e;
    }
    return top;
  }
}

/**
 * Discrete-event simulation of one run of the line, starting empty or, with `carryOver`, from the work
 * earlier days left behind. Machines take a batch of inputs, work for a
 * varying time, may break down, and put good output into a limited store. Same plan and seed = same result.
 */
export function simulate(p: Plan, hours: number, seed: number): SimResult {
  const a = analyse(p);
  if (a.blocked) throw new Error(a.problems[0].text);
  const end = hours * 3600;
  const steps = a.order.map((id) => p.steps.find((s) => s.id === id)!);
  const warm = p.carryOver ? WARM_DAYS * p.hoursPerDay * 3600 : 0;
  const expected = steps.reduce((n, s) => n + ((warm + end) / s.cycleSec) * s.machines, 0);
  if (expected > MAX_BATCHES) throw new Error(`That run has about ${Math.round(expected / 1e6)} million batches, too many to simulate. Choose fewer hours.`);

  const rng = new Rng(seed);
  const index = new Map(steps.map((s, i) => [s.output.material, i]));
  // limited stores must hold at least one full batch in and out, or the line would lock up
  const biggestNeed = steps.map((s) => Math.max(0, ...steps.flatMap((c) => c.inputs.filter((i) => i.material === s.output.material).map((i) => i.qty))));
  const cap = steps.map((s, i) => (s.output.material === p.target.material || s.buffer === null ? Infinity : Math.max(s.buffer, s.output.qty + biggestNeed[i])));
  const inputs = steps.map((s) => s.inputs.flatMap((i) => (index.has(i.material) ? [{ from: index.get(i.material)!, qty: i.qty }] : [])));
  const good = steps.map(goodPerBatch);
  const runsPerUnit = steps.map((s) => a.loads[s.id].runsPerUnit);
  const product = index.get(p.target.material)!;
  const exp = (mean: number) => -Math.log(1 - rng.next()) * mean;
  const mtbf = steps.map((s) => (s.uptimePct >= 100 ? Infinity : (s.repairMin * 60 * s.uptimePct) / (100 - s.uptimePct)));

  const n = steps.length;
  const stock = new Array<number>(n).fill(0);
  /** finished batches still sitting in their machine because the store is full */
  const held: { good: number; ttf: number }[][] = steps.map(() => []);
  const idle: number[][] = steps.map((s, i) => Array.from({ length: s.machines }, () => (mtbf[i] === Infinity ? Infinity : exp(mtbf[i]))));
  const working = new Array<number>(n).fill(0), down = new Array<number>(n).fill(0), started = new Array<number>(n).fill(0);
  /** why empty machines stand still, as an index into STATES */
  const idleWhy = new Array<number>(n).fill(1);
  // shortcut: people move between steps instantly and do not repair machines; add walking and repair time if a real shop needs it
  let free = p.team ?? Infinity;
  const handsOn = steps.map(hands);
  const busyTeam = new Float64Array(SLICES);
  const sliceSec = end / SLICES;
  const time = steps.map(() => STATES.map(() => new Float64Array(SLICES)));
  const trace: StepTrace[] = steps.map(() => ({ share: { working: 0, waiting: 0, full: 0, down: 0, nobody: 0 }, slices: { working: [], waiting: [], full: [], down: [], nobody: [] }, stock: [], made: 0, scrapped: 0, breakdowns: 0 }));
  const shipped: number[] = [];
  let firstOutSec: number | null = null, batches = 0, seq = 0, t = -warm, slice = 0;
  const heap = new Heap();
  const order = steps.map((_, i) => i);

  const advance = (to: number) => {
    if (t < 0) {
      t = Math.min(to, 0);
      if (to < 0) return;
      stock[product] = 0; // the days before do not count
    }
    while (slice < SLICES) {
      const edge = slice === SLICES - 1 ? end : (slice + 1) * sliceSec;
      const dt = Math.min(to, edge) - t;
      for (let i = 0; i < n; i++) {
        time[i][0][slice] += dt * working[i];
        time[i][idleWhy[i]][slice] += dt * idle[i].length;
        time[i][2][slice] += dt * held[i].length;
        time[i][3][slice] += dt * down[i];
      }
      if (p.team) busyTeam[slice] += (dt * (p.team - free)) / (p.team * sliceSec);
      t += dt;
      if (to < edge) return;
      for (let i = 0; i < n; i++) trace[i].stock.push(stock[i]);
      shipped.push(stock[product]);
      slice++;
      t = edge;
    }
  };
  /** work for `left` seconds, or until the breakdown at `ttf` */
  const run = (step: number, left: number, ttf: number) => {
    if (left <= ttf) heap.push({ t: t + left, seq: seq++, step, kind: 'done', left: 0, ttf: ttf - left });
    else heap.push({ t: t + ttf, seq: seq++, step, kind: 'fail', left: left - ttf, ttf: 0 });
  };
  /** Put a finished batch in the store and free the machine; false when there is no room yet. */
  const unload = (i: number, b: { good: number; ttf: number }): boolean => {
    if (stock[i] + b.good > cap[i] + 1e-9) return false;
    stock[i] += b.good;
    if (t >= 0 && i === product && b.good > 0) firstOutSec ??= t;
    idle[i].push(b.ttf);
    return true;
  };
  const urgent = new Array<number>(n).fill(0);
  const startAll = () => {
    // whoever is furthest behind picks first, so steps that share a material get fair turns
    // with a shared team, a machine that then runs on its own comes first while little of its output is waiting
    if (p.team) for (let i = 0; i < n; i++) urgent[i] = handsOn[i] <= steps[i].cycleSec / 2 && stock[i] < 2 * steps[i].output.qty ? 1 : 0;
    order.sort((x, y) => urgent[y] - urgent[x] || started[x] / runsPerUnit[x] - started[y] / runsPerUnit[y] || y - x);
    for (let again = true; again; ) {
      again = false;
      for (const i of order) {
        while (held[i].length && unload(i, held[i][0])) {
          held[i].shift();
          again = true;
        }
        if (!idle[i].length) continue;
        const s: Step = steps[i];
        const fed = inputs[i].every((q) => stock[q.from] >= q.qty - 1e-9);
        const person = free > 0 || handsOn[i] === 0;
        idleWhy[i] = fed && !person ? 4 : 1;
        if (!fed || !person) continue;
        for (const q of inputs[i]) stock[q.from] = Math.max(0, stock[q.from] - q.qty);
        started[i]++;
        working[i]++;
        const v = s.variationPct / 100;
        const pace = v ? 1 + v * (2 * rng.next() - 1) : 1;
        run(i, s.cycleSec * pace, idle[i].pop()!);
        // queued after the machine, so a person who stays to the end can start the same machine again
        if (p.team && handsOn[i] > 0) {
          free--;
          heap.push({ t: t + handsOn[i] * pace, seq: seq++, step: i, kind: 'free', left: 0, ttf: 0 });
        }
        again = true;
      }
    }
  };

  startAll();
  while (heap.size && heap.peek()!.t <= end) {
    const e = heap.pop();
    advance(e.t);
    const i = e.step, s = steps[i];
    if (e.kind === 'free') {
      free++;
      startAll();
      continue;
    }
    if (e.kind === 'fail') {
      working[i]--;
      down[i]++;
      if (t >= 0) trace[i].breakdowns++;
      heap.push({ ...e, t: t + exp(s.repairMin * 60), seq: seq++, kind: 'repaired', ttf: exp(mtbf[i]) });
      continue;
    }
    if (e.kind === 'repaired') {
      down[i]--;
      working[i]++;
      run(i, e.left, e.ttf);
      continue;
    }
    working[i]--;
    batches++;
    // whole items stay whole: round the scrap up or down at random so the average is right
    const g = Number.isInteger(s.output.qty) ? Math.floor(good[i]) + (rng.next() < good[i] % 1 ? 1 : 0) : good[i];
    if (t >= 0) {
      trace[i].made += g;
      trace[i].scrapped += s.output.qty - g;
    }
    const batch = { good: g, ttf: e.ttf };
    if (held[i].length || !unload(i, batch)) held[i].push(batch);
    startAll();
  }
  advance(end);

  for (let i = 0; i < n; i++) {
    const all = steps[i].machines * sliceSec;
    STATES.forEach((st, k) => {
      trace[i].slices[st] = Array.from(time[i][k], (x) => (all ? x / all : 0));
      trace[i].share[st] = trace[i].slices[st].reduce((x, y) => x + y, 0) / SLICES;
    });
  }
  return { hours, sliceSec, shipped, total: stock[product], firstOutSec, steps: Object.fromEntries(steps.map((s, i) => [s.id, trace[i]])), team: p.team ? Array.from(busyTeam) : [], batches };
}

export interface Spread {
  runs: number;
  /** finished units in each run, sorted */
  totals: number[];
  low: number;
  typical: number;
  high: number;
  /** share of runs that reached the goal */
  hit: number;
}

/** Repeat the run with different luck to see how much the result moves. */
export function spread(p: Plan, hours: number, goal: number, runs: number, seed: number): Spread {
  const totals = Array.from({ length: runs }, (_, i) => simulate(p, hours, seed + i * 7919).total).sort((x, y) => x - y);
  const at = (q: number) => totals[Math.round(q * (runs - 1))];
  return { runs, totals, low: at(0.1), typical: at(0.5), high: at(0.9), hit: totals.filter((x) => x >= goal - 1e-6).length / runs };
}
