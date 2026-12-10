import { Rng } from '../core/rng';
import { ITEM, ITEMS } from '../data/items';
import { RECIPES } from '../data/recipes';
import { TICK_RATE } from './constants';
import type { World } from './world';

/**
 * Contracts: timed delivery orders. Items delivered to any Freight Terminal count
 * toward an active contract for that item (instead of being sold on the market).
 * Completing pays the agreed reward; expiry pays the delivered part at 50% of base.
 */
export interface Contract {
  id: number;
  item: string;
  amount: number;
  delivered: number;
  reward: number;
  /** seconds allowed once accepted */
  duration: number;
  /** tick the contract was accepted (−1 = still an offer) */
  acceptedAt: number;
  /** offers expire from the board at this tick */
  offerUntil: number;
}

export interface ContractState {
  offers: Contract[];
  active: Contract[];
  nextId: number;
  completed: number;
  failed: number;
}

export const MAX_ACTIVE = 2;
export const OFFER_SLOTS = 3;
const OFFER_LIFETIME = 6 * 60 * TICK_RATE;

export function newContractState(): ContractState {
  return { offers: [], active: [], nextId: 1, completed: 0, failed: 0 };
}

/** items a player can currently obtain: raw ores plus outputs of unlocked recipes */
export function obtainable(w: World): string[] {
  const set = new Set<string>(['iron_ore', 'copper_ore', 'coal', 'stone', 'sand']);
  for (const r of RECIPES) if (w.isRecipeUnlocked(r.id)) for (const o of r.outputs) set.add(o.item);
  return ITEMS.map((i) => i.id).filter((id) => set.has(id));
}

function makeOffer(w: World): Contract {
  const c = w.contracts;
  const rng = new Rng((w.seed * 7919 + c.nextId * 104729) >>> 0);
  const pool = obtainable(w);
  // favour higher-value goods: pick twice and keep the pricier
  const a = rng.pick(pool), b = rng.pick(pool);
  const item = ITEM[a].price >= ITEM[b].price ? a : b;
  const price = ITEM[item].price;
  // contract size grows with the factory's lifetime revenue
  const scale = 1 + Math.min(6, w.stats.revenueTotal / 40000);
  const value = rng.range(600, 1600) * scale;
  const amount = Math.max(10, Math.round(value / price / 5) * 5);
  const premium = rng.range(1.5, 2.1);
  // assume a modest line makes ~120 credits' worth per minute of this item (at least 3/min); allow 1.3–1.9× that
  const perMin = Math.max(3, 120 / price);
  const duration = Math.round(Math.max(240, Math.min(1800, (amount / perMin) * 60 * rng.range(1.3, 1.9))) / 30) * 30;
  return { id: c.nextId++, item, amount, delivered: 0, reward: Math.round(amount * price * premium), duration, acceptedAt: -1, offerUntil: w.tick + OFFER_LIFETIME };
}

export function contractsSecond(w: World): void {
  if (w.mode !== 'career') return;
  const c = w.contracts;
  c.offers = c.offers.filter((o) => o.offerUntil > w.tick);
  while (c.offers.length < OFFER_SLOTS) c.offers.push(makeOffer(w));
  for (const a of [...c.active]) {
    if (w.tick - a.acceptedAt >= a.duration * TICK_RATE) {
      c.active = c.active.filter((x) => x !== a);
      c.failed++;
      const partial = Math.round(a.delivered * ITEM[a.item].price * 0.5);
      if (partial > 0) {
        w.earn(partial);
        w.stats.bonusRevenue(a.item, partial);
      }
      w.notify('warn', `Contract expired: ${a.delivered}/${a.amount} ${ITEM[a.item].name} delivered (paid ¢${partial} at 50% of base)`);
    }
  }
}

export function acceptContract(w: World, id: number): string {
  const c = w.contracts;
  const o = c.offers.find((x) => x.id === id);
  if (!o) return 'Offer no longer available';
  if (c.active.length >= MAX_ACTIVE) return `At most ${MAX_ACTIVE} active contracts`;
  if (c.active.some((a) => a.item === o.item)) return 'Already contracted for this item';
  c.offers = c.offers.filter((x) => x !== o);
  o.acceptedAt = w.tick;
  c.active.push(o);
  return '';
}

/** Terminal intake: returns true if the item was taken by a contract. */
export function contractDeliver(w: World, item: string, simulate: boolean): boolean {
  const a = w.contracts.active.find((x) => x.item === item && x.delivered < x.amount);
  if (!a) return false;
  if (simulate) return true;
  a.delivered++;
  w.stats.sold(item, 1, 0, '@contracts');
  if (a.delivered >= a.amount) {
    w.contracts.active = w.contracts.active.filter((x) => x !== a);
    w.contracts.completed++;
    w.earn(a.reward);
    w.stats.bonusRevenue(item, a.reward);
    w.notify('good', `Contract fulfilled: ${a.amount} ${ITEM[item].name} → +¢${a.reward.toLocaleString()}`);
  }
  return true;
}
