import { describe, expect, it } from 'vitest';
import { analyse } from '../src/line/engine/analyse';
import { simulate, spread, STATES } from '../src/line/engine/simulate';
import { improve } from '../src/line/engine/improve';
import { suggest } from '../src/line/engine/suggest';
import { insertAfter, makeInHouse, removeStep } from '../src/line/model/edit';
import { planCsv } from '../src/line/model/csv';
import { EXAMPLES } from '../src/line/model/examples';
import { planFromForgeSave } from '../src/line/model/fromForge';
import { blankPlan, newStep, parsePlan, removeMaterial, type Plan, type Step } from '../src/line/model/plan';
import { quickPlan, readSteps } from '../src/line/model/quick';
import { packPlan, unpackPlan } from '../src/line/model/share';
import { deleteBroken, loadAll, loadPlan, savePlan, type Store } from '../src/line/store/plans';
import { money, whole } from '../src/line/ui/format';
import { layout } from '../src/line/ui/layout';
import { reduce } from '../src/line/ui/usePlan';
import { makePlan } from '../src/sim/planner';
import { flatWorld, must } from './helpers';
import { serializeWorld } from '../src/sim/serialize';

/** raw → A → half → B → done, with plain numbers that can be checked by hand */
function twoStep(a: Partial<Step> = {}, b: Partial<Step> = {}): Plan {
  const p = blankPlan();
  p.materials = [
    { id: 'raw', name: 'Raw', unit: 'kg', cost: 2, price: 0 }, { id: 'half', name: 'Half', unit: 'pcs', cost: 0, price: 0 }, { id: 'done', name: 'Done', unit: 'pcs', cost: 0, price: 10 },
  ];
  const s = (id: string, i: string, o: string, more: Partial<Step>): Step => ({ ...newStep(o), id, name: id.toUpperCase(), inputs: [{ material: i, qty: 1 }], variationPct: 0, people: 0, machinePrice: 1000, ...more });
  p.steps = [s('a', 'raw', 'half', { cycleSec: 60, ...a }), s('b', 'half', 'done', { cycleSec: 120, ...b })];
  return { ...p, target: { material: 'done', perDay: 480 }, hoursPerDay: 10, wagePerHour: 20 };
}
const example = (id: string) => EXAMPLES.find((e) => e.id === id)!.make();

describe('line analysis', () => {
  it('finds the bottleneck and the money by hand-checkable arithmetic', () => {
    const p = twoStep({ people: 1, runCostPerHour: 6 });
    const a = analyse(p);
    expect(a.bottleneck).toBe('b');
    expect(a.maxPerDay).toBeCloseTo(300); // 30/h for 10 h
    expect(a.perDay).toBeCloseTo(300);
    expect(a.loads.b.machinesNeeded).toBe(2);
    expect(a.loads.a.load).toBeCloseTo(0.8); // 480 of 600
    expect(a.costs).toEqual({ materials: 600, running: 30, labour: 200, total: 830 }); // 300 min of A at 6/h
    expect(a.profit).toBeCloseTo(3000 - 830);
  });
  it('charges scrap to every step upstream', () => {
    const a = analyse(twoStep({ scrapPct: 50 }, { scrapPct: 20 }));
    expect(a.loads.b.runsPerUnit).toBeCloseTo(1.25);
    expect(a.loads.a.runsPerUnit).toBeCloseTo(2.5);
    expect(a.bought.raw).toBeCloseTo(2.5);
  });
  it('explains loops, double makers, missing makers and idle steps', () => {
    const p = twoStep();
    const loop = { ...p, steps: [{ ...p.steps[0], inputs: [{ material: 'done', qty: 1 }] }, p.steps[1]] };
    expect(analyse(loop)).toMatchObject({ blocked: true, problems: [{ text: expect.stringMatching(/loop/) }] });
    expect(analyse({ ...p, steps: [...p.steps, { ...p.steps[1], id: 'c' }] }).problems[0].text).toMatch(/both make Done/);
    expect(analyse({ ...p, steps: [] }).problems[0].text).toMatch(/No step makes Done/);
    const none = analyse(twoStep({ machines: 0 }));
    expect(none).toMatchObject({ blocked: false, maxPerDay: 0, bottleneck: 'a', unitCost: 0 });
    expect(none.problems[0].text).toMatch(/no machines/);
  });
  it('agrees with the original FORGE planner on the circuit board chain', () => {
    const p = example('circuits');
    const a = analyse(p);
    const perMin = p.target.perDay / (p.hoursPerDay * 60);
    for (const old of makePlan(flatWorld(16, 'sandbox'), 'circuit', perMin).steps) {
      const s = p.steps.find((x) => x.output.material === old.item)!;
      expect(a.loads[s.id].load * s.machines, old.item).toBeCloseTo(old.machines, 6);
    }
  });
});

describe('suggestions', () => {
  it('buys exactly enough machines to reach the target, and prices them', () => {
    const p = twoStep();
    const s = suggest(p, analyse(p)).find((x) => x.kind === 'reach-target')!;
    expect(s.machines).toEqual({ b: 1 });
    expect(s.after.perDay).toBe(480);
    expect(s.cost).toBe(1000);
    expect(s.profitGain).toBeCloseTo(180 * 8); // 180 more units, 10 price − 2 material
    expect(s.paybackDays).toBeCloseTo(1000 / 1440);
  });
  it('offers a faster cycle that lands on the target, and spots spare machines', () => {
    const p = twoStep({ machines: 3 }, { cycleSec: 90 });
    const all = suggest(p, analyse(p));
    expect(all.find((x) => x.kind === 'speed-up')!.cycleSec).toBeCloseTo(75);
    expect(all.find((x) => x.kind === 'speed-up')!.after.perDay).toBeCloseTo(480);
    const spare = all.find((x) => x.kind === 'spare')!;
    expect(spare.step).toBe('a');
    expect(spare.after.maxPerDay).toBeCloseTo(analyse(p).maxPerDay);
  });
});

describe('simulation', () => {
  it('matches exact timing when nothing varies', () => {
    const r = simulate(twoStep(), 1, 1);
    expect(r.firstOutSec).toBe(180);
    expect(r.total).toBe(29); // 180 s, then one every 120 s up to 3600
    expect(r.steps.b.share.working).toBeCloseTo((3600 - 60) / 3600, 6);
  });
  it('approaches the calculated capacity on long runs with breakdowns, scrap and variation', () => {
    const p = twoStep({ buffer: 50, uptimePct: 95 }, { scrapPct: 10, uptimePct: 85, repairMin: 10, variationPct: 30, buffer: 5 });
    const hours = 2000;
    const perHour = analyse(p).maxPerDay / p.hoursPerDay;
    expect(simulate(p, hours, 7).total / hours / perHour).toBeGreaterThan(0.97);
    expect(simulate(p, hours, 7).total / hours / perHour).toBeLessThan(1.02);
  });
  it('conserves material and accounts for all machine time in every example', () => {
    for (const { id, make } of EXAMPLES) {
      const p = { ...make(), carryOver: undefined }; // from empty, so everything used was made that day
      const r = simulate(p, 8, 3);
      for (const s of p.steps) {
        const tr = r.steps[s.id];
        expect(STATES.reduce((n, k) => n + tr.share[k], 0), `${id} ${s.name}`).toBeCloseTo(1, 6);
        expect(Math.min(...tr.stock)).toBeGreaterThanOrEqual(0);
        expect(tr.stock.length).toBe(240);
        const taken = tr.made - tr.stock.at(-1)!;
        const users = p.steps.flatMap((c) => c.inputs.filter((i) => i.material === s.output.material).map((i) => ({ c, qty: i.qty })));
        const batches = users.reduce((n, u) => n + ((r.steps[u.c.id].made + r.steps[u.c.id].scrapped) / u.c.output.qty) * u.qty, 0);
        const inProgress = users.reduce((n, u) => n + u.c.machines * u.qty, 0);
        expect(taken, `${id} ${s.name}`).toBeGreaterThanOrEqual(batches - 1e-6);
        const held = s.machines * s.output.qty; // finished, but still in the machine
        expect(taken, `${id} ${s.name}`).toBeLessThanOrEqual(batches + inProgress + held + 1e-6);
      }
    }
  });
  it('stops at a full store, never locks up on a tiny one, and repeats exactly for a seed', () => {
    const full = simulate(twoStep({ buffer: 4 }), 10, 1);
    expect(Math.max(...full.steps.a.stock)).toBeLessThanOrEqual(4);
    expect(full.steps.a.share.full).toBeGreaterThan(0.4);
    const p = twoStep({ buffer: 0, output: { material: 'half', qty: 12 } });
    p.steps[1].inputs[0].qty = 20;
    expect(simulate(p, 10, 1).total).toBeGreaterThan(200);
    const same = example('stools');
    expect(simulate(same, 8, 5)).toEqual(simulate(same, 8, 5));
    expect(simulate(same, 8, 6)).not.toEqual(simulate(same, 8, 5));
  });
  it('shares a common part fairly between two users', () => {
    const p = twoStep({ cycleSec: 30 });
    p.materials.push({ id: 'x', name: 'X', unit: 'pcs', cost: 0, price: 0 }, { id: 'y', name: 'Y', unit: 'pcs', cost: 0, price: 0 });
    p.steps[1].inputs = [{ material: 'x', qty: 1 }, { material: 'y', qty: 1 }];
    p.steps.push(...['x', 'y'].map((o) => ({ ...p.steps[0], id: o, cycleSec: 10, inputs: [{ material: 'half', qty: 1 }], output: { material: o, qty: 1 } })));
    expect(simulate(p, 10, 1).total).toBeGreaterThan(290);
  });
  it('reports the spread over many days, and refuses runs that are too long', () => {
    const p = example('bakery');
    const s = spread(p, 10, 480, 20, 1);
    expect(s.low).toBeLessThanOrEqual(s.typical);
    expect(s.typical).toBeLessThanOrEqual(s.high);
    expect(s.high).toBeLessThanOrEqual(analyse(p).maxPerDay);
    expect(s.hit).toBe(0);
    expect(() => simulate(twoStep({ cycleSec: 0.1 }), 168, 1)).toThrow(/too many/);
  });
});

describe('plan files and storage', () => {
  const mem = (init: Record<string, string> = {}): Store => {
    const m = new Map(Object.entries(init));
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; } };
  };
  it('round-trips every example without repairs', () => {
    for (const e of EXAMPLES) {
      const p = e.make();
      expect(parsePlan(JSON.parse(JSON.stringify(p)))).toEqual({ plan: p, repairs: [] });
      expect(analyse(p).problems.filter((x) => x.level === 'error')).toEqual([]);
    }
  });
  it('repairs bad values, says so, and rejects things that are not plans', () => {
    const p = JSON.parse(JSON.stringify(twoStep()));
    p.steps[0].cycleSec = -5;
    p.steps[0].machines = 'three';
    p.steps[1].inputs.push({ material: 'ghost', qty: 1 });
    p.steps.push(null, { id: 'z' });
    const r = parsePlan(p);
    expect(r.plan.steps.length).toBe(2);
    expect(r.plan.steps[0]).toMatchObject({ cycleSec: 0.1, machines: 1 });
    expect(r.plan.steps[1].inputs.length).toBe(1);
    expect(r.repairs.length).toBe(5);
    expect(analyse(r.plan).blocked).toBe(false);
    for (const bad of [null, 4, [], {}, { materials: [], steps: [], target: {}, schema: 1 }, { ...twoStep(), schema: 2 }]) expect(() => parsePlan(bad)).toThrow();
  });
  it('saves, loads and keeps unreadable entries for recovery', () => {
    const s = mem({ 'forge.plan.bad': '{oops', 'forge.scenarioBest': '{}' });
    const p = twoStep();
    savePlan(p, s);
    expect(loadPlan(p.id, s)).toEqual(p);
    expect(loadPlan('bad', s)).toBeNull();
    const lib = loadAll(s);
    expect(lib.plans.map((x) => x.id)).toEqual([p.id]);
    expect(lib.broken).toEqual([{ key: 'forge.plan.bad', raw: '{oops' }]);
    deleteBroken('forge.plan.bad', s);
    expect(loadAll(s).broken).toEqual([]);
  });
  it('will not remove a material the line depends on', () => {
    const p = twoStep();
    expect(removeMaterial(p, 'half')).toBe(p);
    expect(removeMaterial(p, 'raw').steps[0].inputs).toEqual([]);
  });
  it('writes CSV that spreadsheets read safely', () => {
    const p = twoStep({ name: '=HYPERLINK("x")' });
    const csv = planCsv(p, analyse(p));
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv.split('\r\n')[2]).toMatch(/^B,Workstation,1,2,120,Done,480,300,160$/);
  });
  it('opens a factory saved in the game', () => {
    const w = flatWorld(32, 'sandbox');
    for (const [kind, recipe, y] of [['furnace', 'smelt_iron', 2], ['furnace', 'smelt_iron', 6], ['press', 'press_iron_plate', 10], ['press', 'press_gear', 14]] as const) {
      const e = must(w.build(kind, 4, y, 0));
      w.setRecipe(e, recipe);
    }
    const { plan } = planFromForgeSave(JSON.parse(JSON.stringify(serializeWorld(w, 'Gears'))));
    expect(plan).toMatchObject({ name: 'Gears', target: { material: 'iron_gear' } });
    expect(plan.steps.find((s) => s.output.material === 'iron_ingot')!.machines).toBe(2);
    expect(analyse(plan)).toMatchObject({ blocked: false });
    const idle = planFromForgeSave({ entities: [{ crafter: { recipe: 'smelt_iron' } }, { crafter: { recipe: null, auto: true } }] });
    expect(idle.notes[0]).toMatch(/One furnace was empty/);
    expect(() => planFromForgeSave({ entities: [] })).toThrow(/no running machines/);
  });
});

describe('editing the line', () => {
  it('inserts a step in the middle or at the end, and removing it restores the line', () => {
    const p = twoStep();
    for (const id of ['a', 'b']) {
      const { plan, step } = insertAfter(p, id);
      expect(analyse(plan).order).toHaveLength(3);
      expect(analyse(plan).order.indexOf(step)).toBe(id === 'a' ? 1 : 2);
      expect(analyse(plan).revenue).toBeGreaterThan(0);
      expect(removeStep(plan, step)).toEqual(p);
    }
  });
  it('turns a bought material into a made one and back', () => {
    const p = twoStep();
    const { plan, step } = makeInHouse(p, 'raw');
    expect(analyse(plan).order[0]).toBe(step);
    expect(analyse(plan).bought).toEqual({});
    expect(removeStep(plan, step)).toEqual(p);
  });
});

describe('advice tested in simulated days', () => {
  it('carries work over from the day before, so nothing is lost to starting up', () => {
    // B needs 120 s a unit: 300 in 10 hours once running, one fewer when it first waits for A
    const p = twoStep({ buffer: 5 });
    expect(simulate(p, 10, 1).total).toBe(299);
    const next = simulate({ ...p, carryOver: true }, 10, 1);
    expect(next.total).toBe(300);
    expect(next.steps.b.made).toBe(300);
    expect(next.steps.b.share.working).toBeCloseTo(1);
    expect(parsePlan(JSON.parse(JSON.stringify({ ...p, carryOver: true }))).plan.carryOver).toBe(true);
  });
  it('recommends the change that works and prices it', () => {
    const p = { ...twoStep({ buffer: 50 }), target: { material: 'done', perDay: 400 } };
    const r = improve(p, 1);
    expect(r.singles[0].moves).toEqual([{ step: 'b', machines: 1 }]);
    expect(r.combined).toMatchObject({ moves: [{ step: 'b', machines: 1 }], hit: 1, cost: 1000 });
    expect(improve(r.combined!.plan, 1).combined).toBeNull();
  });
  it('sees that the oven alone, enough on paper, usually falls short in the bakery', () => {
    const p = example('bakery'), oven = p.steps.find((s) => s.name === 'Bake')!.id;
    expect(suggest(p, analyse(p))[0].after.perDay).toBe(480);
    const r = improve(p, 1);
    expect(r.singles[0].moves).toEqual([{ step: oven, machines: 1 }]);
    expect(r.singles[0].hit).toBeLessThan(0.5);
    expect(r.combined!.moves).toHaveLength(2);
    expect(r.combined!.hit).toBeGreaterThanOrEqual(0.9);
  });
  it('lets a machine hold its own batch: a small store after it does not stop the others', () => {
    // four slow racks feeding a quick step through a store with room for one
    const p = twoStep({ machines: 4, cycleSec: 3600, buffer: 1 }, { cycleSec: 60 });
    const r = simulate(p, 10, 1);
    expect(r.steps.a.share.working).toBeGreaterThan(0.9);
    expect(r.total).toBeGreaterThanOrEqual(35);
  });
});

describe('a team that shares the work', () => {
  // each unit takes 60 s of a person at A and 30 s at B: 90 s, so one person manages 400 in 10 hours
  const shared = (team: number) => ({ ...twoStep({ buffer: 20 }, { cycleSec: 60, handsSec: 30 }), team });
  it('finds that people, not machines, are the limit, and what more people cost', () => {
    const a = analyse(shared(1));
    expect(a).toMatchObject({ teamIsLimit: true, bottleneck: null, maxPerDay: 400, team: { needed: 2 } });
    expect(a.costs.labour).toBe(200);
    expect(suggest(shared(1), a)[0]).toMatchObject({ kind: 'reach-target', people: 1, machines: {}, after: { perDay: 480 } });
    expect(analyse(shared(2))).toMatchObject({ teamIsLimit: false, maxPerDay: 600 });
  });
  it('never has the simulated team in two places at once', () => {
    const one = simulate(shared(1), 10, 1), two = simulate(shared(2), 10, 1);
    expect(one.total).toBeGreaterThan(385);
    expect(one.total).toBeLessThanOrEqual(400);
    expect(two.total).toBeGreaterThan(580);
    expect(Math.max(...one.team)).toBeLessThanOrEqual(1 + 1e-9);
    expect(one.steps.a.share.nobody + one.steps.b.share.nobody).toBeGreaterThan(0.3);
    const need = (one.steps.a.made * 60 + one.steps.b.made * 30) / 36000;
    expect(one.team.reduce((x, y) => x + y, 0) / one.team.length).toBeCloseTo(need, 1);
  });
  it('sends a person back to the machine they just finished with, not off to make spare parts', () => {
    const q = { product: 'Tote', perDay: 40, price: 24, materialCost: 5, team: 2, hoursPerDay: 8, wagePerHour: 18 };
    const p = quickPlan(q, readSteps('Cut, 10 min for 6\nSew, 25 min, 2 machines\nPack, 3 min'))!;
    const r = simulate(p, 8, 1), made = p.steps.map((s) => r.steps[s.id].made);
    expect(made[0] - made[1]).toBeLessThanOrEqual(12);
  });
  it('keeps a team near its limit over many days, and never above it', () => {
    const q = { product: 'Jam', perDay: 200, price: 9, materialCost: 2, team: 1, hoursPerDay: 8, wagePerHour: 18 };
    const jam = quickPlan(q, readSteps('Chop, 1 min\nCook, 40 min for 20, 5 min hands-on\nFill, 1 min\nSteam, 30 min for 40, 3 min hands-on\nLabel, 0.5 min'))!;
    for (const p of [jam, { ...jam, team: 2 }, { ...example('candles'), team: 2 }]) {
      const share = simulate({ ...p, carryOver: true }, 200, 1).total / 25 / analyse(p).maxPerDay;
      expect(share).toBeGreaterThan(0.9);
      expect(share).toBeLessThan(1.02);
    }
  });
  it('advises another person when that is what helps, wages included', () => {
    const r = improve(shared(1), 1);
    expect(r.combined).toMatchObject({ moves: [{ people: 1 }], wages: 200, cost: 0 });
    expect(parsePlan(JSON.parse(JSON.stringify(shared(1)))).plan).toMatchObject({ team: 1, steps: [{}, { handsSec: 30 }] });
  });
});

describe('typing steps', () => {
  it('reads them the way people write them', () => {
    expect(readSteps('1. Mix dough, 20 min for 40\n\n- Proof 1 h 30 min for 24, 4 machines, 2 min hands-on\nBag: 24s x2\nGlaze - 1.5 minutes makes 3')).toEqual([
      { name: 'Mix dough', cycleSec: 1200, qty: 40, machines: 1 },
      { name: 'Proof', cycleSec: 5400, qty: 24, machines: 4, handsSec: 120 },
      { name: 'Bag', cycleSec: 24, qty: 1, machines: 2 },
      { name: 'Glaze', cycleSec: 90, qty: 3, machines: 1 },
    ]);
    expect(readSteps('Paint\n20 min\nWait, 0 min').map((s) => s.problem)).toEqual([expect.stringMatching(/time/), expect.stringMatching(/name/), expect.stringMatching(/range/)]);
  });
  it('turns them into a working plan that survives saving', () => {
    const q = { product: 'Tote', perDay: 40, price: 24, materialCost: 5, team: 1, hoursPerDay: 8, wagePerHour: 18 };
    const p = quickPlan(q, readSteps('Cut, 5 min for 5\nSew, 10 min'))!;
    // 11 minutes of one person's time each
    expect(analyse(p)).toMatchObject({ blocked: false, teamIsLimit: true });
    expect(analyse(p).maxPerDay).toBeCloseTo(480 / 11);
    expect(parsePlan(JSON.parse(JSON.stringify(p)))).toEqual({ plan: p, repairs: [] });
    expect(quickPlan(q, readSteps('Cut'))).toBeNull();
  });
});

describe('share links', () => {
  it('carries a whole plan, and refuses a cut-off link', async () => {
    const p = { ...example('stools'), name: 'Hocker & Söhne 🪑' };
    const text = await packPlan(p);
    expect(text).toMatch(/^[\w-]+$/);
    expect(text.length).toBeLessThan(2000);
    expect(await unpackPlan(text)).toEqual({ plan: p, repairs: [] });
    await expect(unpackPlan(text.slice(0, 200))).rejects.toThrow(/damaged/);
    await expect(unpackPlan('')).rejects.toThrow(/damaged/);
  });
});

describe('the screen', () => {
  it('undoes a burst of typing as one step and forgets redo after a new edit', () => {
    const a = blankPlan(), b = { ...a, name: 'b' }, c = { ...a, name: 'bc' }, d = { ...a, name: 'd' };
    let s: Parameters<typeof reduce>[0] = { past: [], plan: a, future: [], key: null, at: 0 };
    s = reduce(s, { type: 'edit', plan: b, key: 'name', at: 5000 });
    s = reduce(s, { type: 'edit', plan: c, key: 'name', at: 5200 });
    s = reduce(s, { type: 'undo' });
    expect(s.plan).toBe(a);
    expect(reduce(s, { type: 'redo' }).plan).toBe(c);
    expect(reduce(s, { type: 'edit', plan: d, key: null, at: 9000 }).future).toEqual([]);
  });
  it('lays the line out left to right, even when steps feed each other in a loop', () => {
    const p = twoStep();
    const g = layout(p, 1000);
    expect(g.nodes.find((n) => n.id === 'a')!.x).toBeLessThan(g.nodes.find((n) => n.id === 'b')!.x);
    expect(g.width).toBeLessThanOrEqual(1000);
    p.steps[0].inputs = [{ material: 'done', qty: 1 }];
    expect(layout(p, 1000).nodes).toHaveLength(2);
  });
  it('never rounds a shortfall up to the target', () => {
    expect(whole(479.9)).toBe('479');
    expect(money('$', -0.001)).toBe('$0.00');
  });
});
