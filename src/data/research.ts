/**
 * Research tree. Starting a project costs credits; it completes once R&D Labs have
 * received every listed sample item. Everything a project unlocks is data here.
 */
export interface ResearchDef {
  id: string;
  name: string;
  description: string;
  requires: string[];
  credits: number;
  samples: Record<string, number>;
  unlocks: { buildings?: string[]; recipes?: string[] };
  /** multiplicative bonuses applied while researched */
  bonus?: { miningSpeed?: number; craftSpeed?: number };
  /** column in the tree view */
  tier: number;
}

export const RESEARCH: ResearchDef[] = [
  { id: 'logistics', name: 'Belt Logistics', tier: 0, requires: [], credits: 1500, samples: { iron_plate: 30 }, description: 'Splitters and underground belts for denser layouts.', unlocks: { buildings: ['splitter', 'tunnel'] } },
  { id: 'masonry', name: 'Masonry & Glass', tier: 0, requires: [], credits: 1000, samples: { stone: 40, sand: 40 }, description: 'Kiln recipes for stone bricks and glass panes.', unlocks: { recipes: ['smelt_brick', 'smelt_glass'] } },
  { id: 'fast_belts', name: 'Fast Belts', tier: 1, requires: ['logistics'], credits: 2500, samples: { iron_gear: 40, iron_plate: 40 }, description: 'Geared conveyor drives: Fast Belts at twice the throughput.', unlocks: { buildings: ['belt_fast'] } },
  { id: 'fluid_handling', name: 'Fluid Handling', tier: 1, requires: ['logistics'], credits: 3500, samples: { iron_plate: 60, copper_plate: 30 }, description: 'Pipes, offshore pumps, oil pumpjacks and storage tanks.', unlocks: { buildings: ['pipe', 'pump', 'pumpjack', 'tank'] } },
  { id: 'electrification', name: 'Electrification', tier: 1, requires: ['logistics'], credits: 3000, samples: { copper_wire: 60, iron_gear: 20 }, description: 'Coal generators and power poles: the electric grid.', unlocks: { buildings: ['generator', 'pole'] } },
  { id: 'steelmaking', name: 'Steelmaking', tier: 1, requires: [], credits: 4000, samples: { iron_plate: 80, iron_gear: 20 }, description: 'Long-burn carbon steel and steel plate pressing.', unlocks: { recipes: ['smelt_steel', 'press_steel_plate'] } },
  { id: 'assembly', name: 'Assembly Lines', tier: 2, requires: ['electrification'], credits: 6000, samples: { iron_gear: 40, copper_wire: 100 }, description: 'Electric Assembly Plants, circuit boards and reinforced frames.', unlocks: { buildings: ['assembler'], recipes: ['asm_circuit', 'asm_frame'] } },
  { id: 'drill_bits', name: 'Hardened Drill Bits', tier: 2, requires: ['steelmaking'], credits: 5000, samples: { steel_plate: 30 }, description: 'Steel-tipped augers: all drills mine 25% faster.', unlocks: {}, bonus: { miningSpeed: 1.25 } },
  { id: 'light_metals', name: 'Light Metals', tier: 2, requires: ['steelmaking'], credits: 7000, samples: { steel_plate: 40 }, description: 'Bauxite smelting and aluminium sheet.', unlocks: { recipes: ['smelt_aluminum', 'press_aluminum_sheet'] } },
  { id: 'motors', name: 'Electric Motors', tier: 3, requires: ['assembly'], credits: 9000, samples: { circuit: 40 }, description: 'Wound motors from gears, plates and wire.', unlocks: { recipes: ['asm_motor'] } },
  { id: 'petrochemistry', name: 'Petrochemistry', tier: 3, requires: ['fluid_handling', 'electrification'], credits: 9000, samples: { iron_gear: 40, stone_brick: 40 }, description: 'The Refinery: plastic, solid fuel and concrete — plus cheaper plastic circuits and concrete frames.', unlocks: { buildings: ['refinery'], recipes: ['refine_plastic', 'refine_solid_fuel', 'mix_concrete', 'asm_circuit_plastic', 'asm_frame_concrete'] } },
  { id: 'precision_parts', name: 'Precision Parts', tier: 3, requires: ['steelmaking', 'light_metals', 'assembly'], credits: 10000, samples: { steel_plate: 60, aluminum_sheet: 40 }, description: 'Hardened steel gears and bonded heat sinks.', unlocks: { recipes: ['press_steel_gear', 'asm_heat_sink'] } },
  { id: 'rare_earths', name: 'Rare Earth Metallurgy', tier: 3, requires: ['light_metals'], credits: 9000, samples: { aluminum_sheet: 40, copper_plate: 60 }, description: 'Refine rare earth ore and sinter permanent magnets.', unlocks: { recipes: ['smelt_rare', 'press_magnet'] } },
  { id: 'express_belts', name: 'Express Belts', tier: 4, requires: ['motors', 'fast_belts'], credits: 8000, samples: { motor: 20, steel_plate: 40 }, description: 'Motor-driven Express Belts: 22.5 items/s.', unlocks: { buildings: ['belt_express'] } },
  { id: 'process_control', name: 'Process Control', tier: 3, requires: ['assembly'], credits: 12000, samples: { circuit: 60, frame: 10 }, description: 'Automated feedback loops: Logic Sensors, and every furnace, press and assembler crafts 20% faster.', unlocks: { buildings: ['sensor'] }, bonus: { craftSpeed: 1.2 } },
  { id: 'optics', name: 'Optics & Displays', tier: 4, requires: ['motors', 'light_metals', 'masonry'], credits: 16000, samples: { motor: 20, aluminum_sheet: 40, glass: 40 }, description: 'Fused silica and display panels.', unlocks: { recipes: ['smelt_silica', 'asm_display'] } },
  { id: 'photonics', name: 'Photonics', tier: 5, requires: ['optics', 'precision_parts'], credits: 20000, samples: { display: 10, silica: 40, heat_sink: 20 }, description: 'Optical fiber and fiber-linked control units.', unlocks: { recipes: ['press_fiber', 'asm_control_unit'] } },
  { id: 'robotics', name: 'Robotics', tier: 6, requires: ['photonics', 'rare_earths', 'motors'], credits: 30000, samples: { control_unit: 10, motor: 30, magnet: 40 }, description: 'Servo drives and complete robotic units — the most valuable product line.', unlocks: { recipes: ['asm_servo', 'asm_robot'], buildings: ['observatory'] } },
];

export const RESEARCH_BY_ID: Record<string, ResearchDef> = Object.fromEntries(RESEARCH.map((r) => [r.id, r]));

const lockedB = new Set<string>();
const lockedR = new Set<string>();
for (const r of RESEARCH) {
  for (const b of r.unlocks.buildings ?? []) lockedB.add(b);
  for (const x of r.unlocks.recipes ?? []) lockedR.add(x);
}
/** buildings / recipes that start locked in career mode */
export const LOCKED_BUILDINGS: ReadonlySet<string> = lockedB;
export const LOCKED_RECIPES: ReadonlySet<string> = lockedR;

export function researchFor(kind: 'building' | 'recipe', id: string): ResearchDef | undefined {
  return RESEARCH.find((r) => (kind === 'building' ? r.unlocks.buildings : r.unlocks.recipes)?.includes(id));
}
