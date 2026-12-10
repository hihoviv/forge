import { describe, expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/sim/serialize';
import { beltLine, conservationErrors, flatWorld, must, run } from './helpers';

describe('underground belt', () => {
  it('pairs an entrance with the next same-direction piece within range', () => {
    const w = flatWorld(48);
    const a = must(w.build('tunnel', 10, 10, 0));
    const b = must(w.build('tunnel', 15, 10, 0)); // gap of 4 tiles
    expect(w.tunnels.get(a)!.mode).toBe('in');
    expect(w.tunnels.get(b)!.mode).toBe('out');
    expect(w.tunnels.get(a)!.partner).toBe(b);
    const far = must(w.build('tunnel', 10, 20, 0));
    must(w.build('tunnel', 18, 20, 0)); // gap 7 > 5: unpaired
    expect(w.tunnels.get(far)!.partner).toBe(0);
  });

  it('carries items under obstacles at full belt throughput and conserves them', () => {
    const w = flatWorld(48);
    beltLine(w, 2, 10, 8, 0);
    must(w.build('tunnel', 10, 10, 0));
    must(w.build('storage', 11, 9, 0)); // obstacle over the tunnel
    must(w.build('storage', 13, 9, 0));
    must(w.build('tunnel', 15, 10, 0));
    beltLine(w, 16, 10, 4, 0);
    const t = must(w.build('terminal', 20, 9, 0));
    let injected = 0;
    const b0 = w.belts.get(w.entityAt(2, 10))!;
    for (let i = 0; i < 60 * 60; i++) {
      if (!b0.items.length || b0.pos[b0.pos.length - 1] >= 0.25) {
        b0.items.push('iron_plate');
        b0.pos.push(0);
        injected++;
      }
      run(w, 1);
    }
    const sold = w.sellers.get(t)!.sold.iron_plate ?? 0;
    // 450 fed, ~18 tiles of travel ≈ 72 in transit
    expect(sold).toBeGreaterThan(370);
    expect(conservationErrors(w, { iron_plate: injected })).toEqual([]);
  });

  it('demolishing the exit destroys underground items and unpairs the entrance', () => {
    const w = flatWorld(48);
    beltLine(w, 2, 10, 8, 0);
    const a = must(w.build('tunnel', 10, 10, 0));
    const b = must(w.build('tunnel', 15, 10, 0));
    const b0 = w.belts.get(w.entityAt(2, 10))!;
    let injected = 0;
    for (let i = 0; i < 600; i++) {
      if (!b0.items.length || b0.pos[b0.pos.length - 1] >= 0.25) {
        b0.items.push('coal');
        b0.pos.push(0);
        injected++;
      }
      run(w, 1);
    }
    w.demolish(b);
    expect(w.tunnels.get(a)!.partner).toBe(0);
    expect(w.tunnels.get(a)!.items.length).toBe(0);
    expect(conservationErrors(w, { coal: injected })).toEqual([]);
  });

  it('save/load keeps pairing and items underground', () => {
    const w = flatWorld(48);
    beltLine(w, 2, 10, 8, 0);
    const a = must(w.build('tunnel', 10, 10, 0));
    must(w.build('tunnel', 15, 10, 0));
    const b0 = w.belts.get(w.entityAt(2, 10))!;
    for (let i = 0; i < 400; i++) {
      if (!b0.items.length || b0.pos[b0.pos.length - 1] >= 0.25) {
        b0.items.push('coal');
        b0.pos.push(0);
      }
      run(w, 1);
    }
    const w2 = deserializeWorld(JSON.parse(JSON.stringify(serializeWorld(w, 's'))), w.terrain);
    expect(w2.tunnels.get(a)).toEqual(w.tunnels.get(a));
  });
});
