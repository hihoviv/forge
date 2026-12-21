import { circuitExample } from './fromForge';
import { newId, type Material, type Plan, type Step } from './plan';

const mat = (id: string, name: string, unit: string, cost: number, price = 0): Material => ({ id, name, unit, cost, price });
const step = (name: string, machine: string, machines: number, cycleMin: number, inputs: [string, number][], output: [string, number], more: Partial<Step> = {}): Step => ({
  id: newId(), name, machine, machines, cycleSec: cycleMin * 60,
  inputs: inputs.map(([material, qty]) => ({ material, qty })), output: { material: output[0], qty: output[1] },
  scrapPct: 0, variationPct: 10, uptimePct: 100, repairMin: 20, buffer: null, people: 0, machinePrice: 0, runCostPerHour: 0, ...more,
});

function bakery(): Plan {
  return {
    schema: 1, id: newId(), name: 'Sourdough bakery', currency: '$', example: true, updatedAt: Date.now(),
    materials: [
      mat('flour', 'Flour', 'kg', 0.95), mat('salt', 'Salt', 'kg', 0.6), mat('bag', 'Paper bag', 'pcs', 0.12),
      mat('dough', 'Dough', 'portions', 0), mat('shaped', 'Shaped loaf', 'pcs', 0), mat('proofed', 'Proofed loaf', 'pcs', 0),
      mat('baked', 'Baked loaf', 'pcs', 0), mat('loaf', 'Bagged loaf', 'pcs', 0, 6.5),
    ],
    steps: [
      step('Mix', 'Spiral mixer', 1, 20, [['flour', 20], ['salt', 0.4]], ['dough', 40], { people: 1, machinePrice: 3200, runCostPerHour: 1.2, buffer: 80 }),
      step('Shape', 'Workbench', 2, 0.75, [['dough', 1]], ['shaped', 1], { people: 2, machinePrice: 400, variationPct: 25, buffer: 80 }),
      step('Proof', 'Proofing rack', 4, 90, [['shaped', 24]], ['proofed', 24], { machinePrice: 650, variationPct: 8, buffer: 48 }),
      step('Bake', 'Deck oven', 1, 35, [['proofed', 24]], ['baked', 24], { people: 1, machinePrice: 8500, runCostPerHour: 4.5, scrapPct: 3, variationPct: 5, uptimePct: 98, buffer: 96 }),
      step('Bag', 'Packing table', 1, 0.4, [['baked', 1], ['bag', 1]], ['loaf', 1], { people: 1, machinePrice: 250, variationPct: 20 }),
    ],
    target: { material: 'loaf', perDay: 480 }, hoursPerDay: 10, wagePerHour: 19,
  };
}

function stools(): Plan {
  return {
    schema: 1, id: newId(), name: 'Oak stool workshop', currency: '$', example: true, updatedAt: Date.now(),
    materials: [
      mat('oak', 'Oak board', 'm', 7.5), mat('screw', 'Screw', 'pcs', 0.04), mat('oil', 'Hard-wax oil', 'L', 32),
      mat('legs', 'Rough leg', 'pcs', 0), mat('seat', 'Rough seat', 'pcs', 0), mat('sleg', 'Sanded leg', 'pcs', 0), mat('sseat', 'Sanded seat', 'pcs', 0),
      mat('frame', 'Assembled stool', 'pcs', 0), mat('stool', 'Oiled stool', 'pcs', 0, 95),
    ],
    steps: [
      step('Cut legs', 'Table saw', 1, 6, [['oak', 2.4]], ['legs', 4], { people: 1, machinePrice: 2800, runCostPerHour: 1.5, scrapPct: 4, uptimePct: 95, buffer: 40 }),
      step('Cut seats', 'Band saw', 1, 5, [['oak', 0.6]], ['seat', 1], { people: 1, machinePrice: 1900, runCostPerHour: 1, scrapPct: 2, uptimePct: 96, buffer: 12 }),
      step('Sand legs', 'Belt sander', 1, 2.5, [['legs', 1]], ['sleg', 1], { people: 1, machinePrice: 750, runCostPerHour: 0.8, variationPct: 20, buffer: 40 }),
      step('Sand seats', 'Orbital sander', 1, 7, [['seat', 1]], ['sseat', 1], { people: 1, machinePrice: 300, runCostPerHour: 0.4, variationPct: 20, buffer: 12 }),
      step('Assemble', 'Assembly bench', 1, 9, [['sleg', 4], ['sseat', 1], ['screw', 8]], ['frame', 1], { people: 1, machinePrice: 500, variationPct: 20, buffer: 8 }),
      step('Oil', 'Finishing stand', 2, 14, [['frame', 1], ['oil', 0.06]], ['stool', 1], { people: 1, machinePrice: 220 }),
    ],
    target: { material: 'stool', perDay: 50 }, hoursPerDay: 8, wagePerHour: 22,
  };
}

function candles(): Plan {
  return {
    schema: 1, id: newId(), name: 'One-person candle studio', currency: '$', example: true, updatedAt: Date.now(), team: 1,
    materials: [
      mat('wax', 'Soy wax', 'kg', 6.2), mat('jar', 'Jar and wick', 'pcs', 1.1), mat('box', 'Box', 'pcs', 0.45),
      mat('melted', 'Melted wax', 'portions', 0), mat('poured', 'Poured candle', 'pcs', 0), mat('set', 'Set candle', 'pcs', 0),
      mat('labelled', 'Labelled candle', 'pcs', 0), mat('candle', 'Boxed candle', 'pcs', 0, 14),
    ],
    steps: [
      step('Melt', 'Wax melter', 1, 45, [['wax', 4.8]], ['melted', 24], { handsSec: 300, machinePrice: 420, runCostPerHour: 0.6, buffer: 48 }),
      step('Pour', 'Pouring table', 1, 0.75, [['melted', 1], ['jar', 1]], ['poured', 1], { variationPct: 20, scrapPct: 2, buffer: 48 }),
      step('Set', 'Cooling rack', 4, 120, [['poured', 24]], ['set', 24], { handsSec: 60, machinePrice: 60, buffer: 96 }),
      step('Trim and label', 'Workbench', 1, 1.5, [['set', 1]], ['labelled', 1], { variationPct: 25, machinePrice: 150, buffer: 48 }),
      step('Box', 'Packing table', 1, 1, [['labelled', 1], ['box', 1]], ['candle', 1], { variationPct: 20, machinePrice: 120 }),
    ],
    target: { material: 'candle', perDay: 160 }, hoursPerDay: 8, wagePerHour: 20, carryOver: true,
  };
}

export const EXAMPLES: { id: string; blurb: string; make: () => Plan }[] = [
  { id: 'bakery', blurb: 'Five steps in a row. A second oven looks like enough. Is it?', make: bakery },
  { id: 'candles', blurb: 'Every machine has time to spare. The one person does not.', make: candles },
  { id: 'stools', blurb: 'Two parts made side by side, then joined at one bench.', make: stools },
  { id: 'circuits', blurb: 'The circuit board chain from the original FORGE game.', make: circuitExample },
];
