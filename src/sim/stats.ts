import { HISTORY_SECONDS } from './constants';

interface Series {
  prod: Float32Array;
  cons: Float32Array;
}

/**
 * Production accounting. Every counter here is incremented by a simulation event
 * (an item mined, crafted, burned, consumed or sold) — nothing is estimated or randomised.
 * History is stored in 1-second buckets in a ring buffer.
 */
export class Stats {
  private curProd = new Map<string, number>();
  private curCons = new Map<string, number>();
  private series = new Map<string, Series>();
  readonly creditsHist = new Float64Array(HISTORY_SECONDS);
  readonly revenueHist = new Float64Array(HISTORY_SECONDS);
  readonly expenseHist = new Float64Array(HISTORY_SECONDS);
  private curRevenue = 0;
  private curExpense = 0;
  /** index of the oldest bucket / next write position */
  head = 0;
  /** number of complete seconds recorded (saturates at HISTORY_SECONDS) */
  filled = 0;

  producedTotal: Record<string, number> = {};
  consumedTotal: Record<string, number> = {};
  soldTotal: Record<string, number> = {};
  /** credits earned per item (prices vary with market saturation) */
  soldValue: Record<string, number> = {};
  destroyedTotal: Record<string, number> = {};
  revenueTotal = 0;
  expenseTotal = 0;
  /** lifetime objective and Observatory stage rewards (not sales revenue) */
  rewardsTotal = 0;
  /** lifetime running costs (also included in expenseTotal) */
  upkeepTotal = 0;
  readonly upkeepHist = new Float64Array(HISTORY_SECONDS);
  private curUpkeep = 0;

  /** material flow edges "from>to" for the current second, plus the last 60 one-second buckets */
  private flowCur = new Map<string, number>();
  private flowHist: Map<string, number>[] = [];

  /** Record `n` units moving along a material edge (an item into a product, or into a sink like @market). */
  flow(from: string, to: string, n: number): void {
    const k = `${from}>${to}`;
    this.flowCur.set(k, (this.flowCur.get(k) ?? 0) + n);
  }

  /** Material edges in units per minute over the last 60 recorded seconds. */
  flowRates(): { from: string; to: string; perMin: number }[] {
    const n = this.flowHist.length;
    if (!n) return [];
    const sum = new Map<string, number>();
    for (const b of this.flowHist) for (const [k, v] of b) sum.set(k, (sum.get(k) ?? 0) + v);
    const out: { from: string; to: string; perMin: number }[] = [];
    for (const [k, v] of sum) {
      if (v <= 0) continue;
      const [from, to] = k.split('>');
      out.push({ from, to, perMin: (v * 60) / n });
    }
    return out;
  }

  produced(item: string, n = 1): void {
    this.curProd.set(item, (this.curProd.get(item) ?? 0) + n);
    this.producedTotal[item] = (this.producedTotal[item] ?? 0) + n;
  }
  consumed(item: string, n = 1, into = '@other'): void {
    this.flow(item, into, n);
    this.curCons.set(item, (this.curCons.get(item) ?? 0) + n);
    this.consumedTotal[item] = (this.consumedTotal[item] ?? 0) + n;
  }
  /** reverse a consumption (an abandoned craft returns its ingredients) */
  unconsumed(item: string, n = 1, into = '@other'): void {
    this.flow(item, into, -n);
    this.curCons.set(item, (this.curCons.get(item) ?? 0) - n);
    this.consumedTotal[item] = (this.consumedTotal[item] ?? 0) - n;
  }
  sold(item: string, n: number, value: number, into = '@market'): void {
    this.consumed(item, n, into);
    this.soldTotal[item] = (this.soldTotal[item] ?? 0) + n;
    this.soldValue[item] = (this.soldValue[item] ?? 0) + value;
    this.curRevenue += value;
    this.revenueTotal += value;
  }
  /** revenue not tied to a market sale (contract payouts) */
  bonusRevenue(item: string, value: number): void {
    this.soldValue[item] = (this.soldValue[item] ?? 0) + value;
    this.curRevenue += value;
    this.revenueTotal += value;
  }
  /** credits from objectives and Observatory stages */
  reward(value: number): void {
    this.rewardsTotal += value;
  }
  destroyed(item: string, n: number): void {
    this.destroyedTotal[item] = (this.destroyedTotal[item] ?? 0) + n;
  }
  expense(value: number): void {
    this.curExpense += value;
    this.expenseTotal += value;
  }
  /** machine running costs (spending that is not construction) */
  upkeep(value: number): void {
    this.curExpense += value;
    this.expenseTotal += value;
    this.curUpkeep += value;
    this.upkeepTotal += value;
  }
  upkeepPerMin(): number {
    return this.sumLast(this.upkeepHist, 60);
  }
  refund(value: number): void {
    this.curExpense -= value;
    this.expenseTotal -= value;
  }

  private ensure(item: string): Series {
    let s = this.series.get(item);
    if (!s) {
      s = { prod: new Float32Array(HISTORY_SECONDS), cons: new Float32Array(HISTORY_SECONDS) };
      this.series.set(item, s);
    }
    return s;
  }

  /** Close the current one-second bucket. */
  roll(credits: number): void {
    for (const item of new Set([...this.curProd.keys(), ...this.curCons.keys(), ...this.series.keys()])) {
      const s = this.ensure(item);
      s.prod[this.head] = this.curProd.get(item) ?? 0;
      s.cons[this.head] = this.curCons.get(item) ?? 0;
    }
    this.creditsHist[this.head] = credits;
    this.revenueHist[this.head] = this.curRevenue;
    this.expenseHist[this.head] = this.curExpense;
    this.upkeepHist[this.head] = this.curUpkeep;
    this.curUpkeep = 0;
    this.flowHist.push(this.flowCur);
    if (this.flowHist.length > 60) this.flowHist.shift();
    this.flowCur = new Map();
    this.curProd.clear();
    this.curCons.clear();
    this.curRevenue = 0;
    this.curExpense = 0;
    this.head = (this.head + 1) % HISTORY_SECONDS;
    this.filled = Math.min(HISTORY_SECONDS, this.filled + 1);
  }

  items(): string[] {
    return [...this.series.keys()];
  }

  private sumLast(arr: Float32Array | Float64Array, seconds: number): number {
    const n = Math.min(seconds, this.filled);
    let s = 0;
    for (let k = 1; k <= n; k++) s += arr[(this.head - k + HISTORY_SECONDS) % HISTORY_SECONDS];
    return s;
  }

  /** Items per minute over the last 60 recorded seconds (scaled if fewer recorded). */
  rate(item: string, kind: 'prod' | 'cons'): number {
    const s = this.series.get(item);
    if (!s || this.filled === 0) return 0;
    const n = Math.min(60, this.filled);
    return (this.sumLast(s[kind], n) * 60) / n;
  }

  /** credits earned over the last 60 recorded seconds (not extrapolated) */
  revenuePerMin(): number {
    return this.sumLast(this.revenueHist, 60);
  }
  /** construction spending over the last 60 recorded seconds (not extrapolated) */
  expensePerMin(): number {
    return this.sumLast(this.expenseHist, 60);
  }

  /** Bucketed per-minute series, oldest → newest. */
  history(item: string, kind: 'prod' | 'cons', buckets = 30, bucketSec = 10): number[] {
    const s = this.series.get(item);
    return this.bucket(s ? s[kind] : null, buckets, bucketSec);
  }
  revenueHistory(buckets = 30, bucketSec = 10): number[] {
    return this.bucket(this.revenueHist, buckets, bucketSec);
  }

  /** credits balance sampled at the end of each bucket, oldest → newest */
  creditsHistory(buckets = 30, bucketSec = 10): number[] {
    const out: number[] = [];
    for (let b = buckets - 1; b >= 0; b--) {
      const age = b * bucketSec + 1;
      if (age > this.filled) continue;
      out.push(this.creditsHist[(this.head - age + HISTORY_SECONDS * 2) % HISTORY_SECONDS]);
    }
    return out;
  }

  private bucket(arr: Float32Array | Float64Array | null, buckets: number, bucketSec: number): number[] {
    const out: number[] = [];
    for (let b = buckets - 1; b >= 0; b--) {
      let sum = 0, n = 0;
      for (let k = 0; k < bucketSec; k++) {
        const age = b * bucketSec + k + 1;
        if (age > this.filled) break;
        if (arr) sum += arr[(this.head - age + HISTORY_SECONDS * 2) % HISTORY_SECONDS];
        n++;
      }
      out.push(n ? (sum * 60) / n : 0);
    }
    return out;
  }

  serialize() {
    return {
      producedTotal: this.producedTotal,
      consumedTotal: this.consumedTotal,
      soldTotal: this.soldTotal,
      soldValue: this.soldValue,
      destroyedTotal: this.destroyedTotal,
      revenueTotal: this.revenueTotal,
      expenseTotal: this.expenseTotal,
      upkeepTotal: this.upkeepTotal,
      rewardsTotal: this.rewardsTotal,
    };
  }
  load(d: Partial<ReturnType<Stats['serialize']>>): void {
    Object.assign(this, { upkeepTotal: 0, rewardsTotal: 0 }, d);
  }
}
