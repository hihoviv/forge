import { describe, expect, it } from 'vitest';
import { acceptContract, contractsSecond } from '../src/sim/contracts';
import { deserializeWorld, serializeWorld } from '../src/sim/serialize';
import { beltLine, conservationErrors, flatWorld, must, run } from './helpers';

function setup() {
  const w = flatWorld(48, 'career');
  w.credits = 1e5;
  const t = must(w.build('terminal', 20, 10, 0));
  beltLine(w, 10, 11, 10, 0);
  return { w, t };
}

describe('contracts', () => {
  it('fills the offer board deterministically from obtainable items', () => {
    const a = setup().w, b = setup().w;
    contractsSecond(a);
    contractsSecond(b);
    expect(a.contracts.offers.length).toBe(3);
    expect(a.contracts.offers).toEqual(b.contracts.offers);
    for (const o of a.contracts.offers) expect(a.isRecipeUnlocked('asm_circuit') || o.item !== 'circuit').toBe(true);
  });

  it('deliveries count toward the contract instead of the market and completion pays the reward', () => {
    const { w } = setup();
    w.contracts.offers = [{ id: 99, item: 'iron_plate', amount: 20, delivered: 0, reward: 500, duration: 600, acceptedAt: -1, offerUntil: 1e9 }];
    expect(acceptContract(w, 99)).toBe('');
    const credits0 = w.credits;
    const b0 = w.belts.get(w.entityAt(10, 11))!;
    let injected = 0;
    for (let i = 0; i < 60 * 20; i++) {
      if (injected < 25 && (!b0.items.length || b0.pos[b0.pos.length - 1] >= 0.25)) {
        b0.items.push('iron_plate');
        b0.pos.push(0);
        injected++;
      }
      run(w, 1);
    }
    expect(w.contracts.completed).toBe(1);
    expect(w.contracts.active.length).toBe(0);
    // 20 on contract (¢500) + 5 at market (≈¢8 each, slightly saturated)
    const marketPart = w.credits - credits0 - 500;
    expect(marketPart).toBeGreaterThan(5 * 8 * 0.99);
    expect(marketPart).toBeLessThanOrEqual(40);
    expect(w.stats.soldTotal.iron_plate).toBe(25);
    expect(conservationErrors(w, { iron_plate: injected })).toEqual([]);
  });

  it('expiry pays delivered units at half base price', () => {
    const { w } = setup();
    w.contracts.offers = [{ id: 7, item: 'iron_gear', amount: 100, delivered: 0, reward: 5000, duration: 30, acceptedAt: -1, offerUntil: 1e9 }];
    acceptContract(w, 7);
    const b0 = w.belts.get(w.entityAt(10, 11))!;
    let injected = 0;
    for (let i = 0; i < 60 * 40; i++) {
      if (injected < 10 && (!b0.items.length || b0.pos[b0.pos.length - 1] >= 0.25)) {
        b0.items.push('iron_gear');
        b0.pos.push(0);
        injected++;
      }
      run(w, 1);
    }
    expect(w.contracts.failed).toBe(1);
    expect(w.stats.soldValue.iron_gear).toBe(10 * 20 * 0.5);
  });

  it('limits active contracts and survives save/load', () => {
    const { w } = setup();
    contractsSecond(w);
    const ids = w.contracts.offers.map((o) => o.id);
    const items = new Set<string>();
    let accepted = 0;
    for (const id of ids) {
      const o = w.contracts.offers.find((x) => x.id === id)!;
      const r = acceptContract(w, id);
      if (!r) {
        accepted++;
        items.add(o.item);
      }
    }
    expect(accepted).toBeLessThanOrEqual(2);
    const w2 = deserializeWorld(JSON.parse(JSON.stringify(serializeWorld(w, 's'))), w.terrain);
    expect(w2.contracts).toEqual(w.contracts);
  });
});
