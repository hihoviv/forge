import { describe, expect, it } from 'vitest';
import { ITEM, ITEMS } from '../src/data/items';
import { RECIPE, RECIPES } from '../src/data/recipes';
import { BUILDING, BUILDINGS } from '../src/data/buildings';
import { RESEARCH, RESEARCH_BY_ID } from '../src/data/research';
import { RESOURCES } from '../src/data/resources';

describe('content data integrity', () => {
  it('every recipe uses real items and has a machine that can craft it', () => {
    const cats = new Set(BUILDINGS.flatMap((b) => b.crafter?.categories ?? []));
    for (const r of RECIPES) {
      for (const s of [...r.inputs, ...r.outputs, ...(r.fluidIn ? [r.fluidIn] : [])]) expect(ITEM[s.item], `${r.id}: ${s.item}`).toBeDefined();
      if (r.fluidIn) expect(ITEM[r.fluidIn.item].fluid, `${r.id} fluidIn must be a fluid`).toBe(true);
      for (const s of [...r.inputs, ...r.outputs]) expect(ITEM[s.item].fluid, `${r.id}: ${s.item} cannot ride a belt`).toBeUndefined();
      expect(cats.has(r.category), `${r.id} category ${r.category}`).toBe(true);
      // assemblers have 4 input ports; keep recipes within what a machine can be fed
      expect(r.inputs.length).toBeLessThanOrEqual(3);
    }
  });

  it('every non-raw item can be made, and every recipe adds value', () => {
    const raw = new Set<string | null>([...RESOURCES.map((r) => r.item), ...BUILDINGS.map((b) => b.fluid?.output ?? null)]);
    const made = new Set(RECIPES.flatMap((r) => r.outputs.map((o) => o.item)));
    for (const it of ITEMS) expect(raw.has(it.id) || made.has(it.id), `${it.id} has no source`).toBe(true);
    for (const r of RECIPES) {
      const cost = [...r.inputs, ...(r.fluidIn ? [r.fluidIn] : [])].reduce((a, s) => a + ITEM[s.item].price * s.amount, 0);
      const value = r.outputs.reduce((a, s) => a + ITEM[s.item].price * s.amount, 0);
      expect(value, `${r.id} should be worth more than its inputs`).toBeGreaterThan(cost);
    }
  });

  it('every intermediate feeds something (no dead-end products except sellable end goods)', () => {
    const used = new Set(RECIPES.flatMap((r) => [...r.inputs, ...(r.fluidIn ? [r.fluidIn] : [])].map((s) => s.item)));
    const ends = new Set(['display', 'robot']);
    for (const it of ITEMS) {
      if (it.fuel) continue;
      expect(used.has(it.id) || ends.has(it.id), `${it.id} is never used`).toBe(true);
    }
  });

  it('research references real content and its prerequisites sit in earlier tiers', () => {
    for (const r of RESEARCH) {
      for (const q of r.requires) {
        expect(RESEARCH_BY_ID[q], `${r.id} requires ${q}`).toBeDefined();
        expect(RESEARCH_BY_ID[q].tier).toBeLessThan(r.tier);
      }
      for (const b of r.unlocks.buildings ?? []) expect(BUILDING[b], `${r.id} unlocks ${b}`).toBeDefined();
      for (const x of r.unlocks.recipes ?? []) expect(RECIPE[x], `${r.id} unlocks ${x}`).toBeDefined();
      for (const s of Object.keys(r.samples)) expect(ITEM[s]).toBeDefined();
    }
  });

  it('research samples are only items the player could already make', () => {
    // walk the tree in tier order, tracking what is craftable with the projects done so far
    const lockedRecipes = new Set(RESEARCH.flatMap((r) => r.unlocks.recipes ?? []));
    const known = new Set(RECIPES.filter((r) => !lockedRecipes.has(r.id)).map((r) => r.id));
    const done = new Set<string>();
    const makeable = () => {
      const items = new Set<string | null>([...RESOURCES.map((r) => r.item), 'water', 'crude_oil']);
      for (let k = 0; k < 10; k++)
        for (const r of RECIPES)
          if (known.has(r.id) && [...r.inputs, ...(r.fluidIn ? [r.fluidIn] : [])].every((s) => items.has(s.item))) r.outputs.forEach((o) => items.add(o.item));
      return items;
    };
    for (const r of [...RESEARCH].sort((a, b) => a.tier - b.tier)) {
      expect(r.requires.every((q) => done.has(q)), `${r.id} prerequisites`).toBe(true);
      const can = makeable();
      for (const s of Object.keys(r.samples)) expect(can.has(s), `${r.id} needs ${s} before it is craftable`).toBe(true);
      done.add(r.id);
      for (const x of r.unlocks.recipes ?? []) known.add(x);
    }
  });
});
