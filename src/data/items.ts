/** Item definitions. All gameplay behaviour keys off these records — no per-item code paths. */
export type ItemShape = 'ore' | 'coal' | 'powder' | 'ingot' | 'plate' | 'gear' | 'brick' | 'glass' | 'wire' | 'crystal' | 'circuit' | 'motor' | 'frame' | 'panel' | 'fluid';

export interface ItemDef {
  id: string;
  name: string;
  shape: ItemShape;
  /** primary / secondary colours used by the procedural icon painter */
  color: string;
  color2: string;
  stack: number;
  /** base sale price in credits at the Freight Terminal (Phase 1: fixed) */
  price: number;
  /** energy released when burned, in joules (undefined = not a fuel) */
  fuel?: number;
  /** fluids live in pipe networks, never on belts; prices are per unit */
  fluid?: true;
  description: string;
}

const MJ = 1_000_000;

export const ITEMS: ItemDef[] = [
  { id: 'iron_ore', name: 'Iron Ore', shape: 'ore', color: '#8a6f63', color2: '#b5876a', stack: 50, price: 1, description: 'Hematite-rich rock. Smelt into iron ingots.' },
  { id: 'copper_ore', name: 'Copper Ore', shape: 'ore', color: '#b0643a', color2: '#4fb39a', stack: 50, price: 1, description: 'Malachite-veined ore. Smelt into copper ingots.' },
  { id: 'coal', name: 'Coal', shape: 'coal', color: '#26262b', color2: '#55555f', stack: 50, price: 2, fuel: 4 * MJ, description: 'Fossil fuel. Burned by furnaces and presses (4 MJ).' },
  { id: 'stone', name: 'Stone', shape: 'ore', color: '#8c8a83', color2: '#b8b4a8', stack: 50, price: 1, description: 'Quarried stone. Fired into bricks.' },
  { id: 'sand', name: 'Sand', shape: 'powder', color: '#d8c38c', color2: '#efe0b0', stack: 100, price: 1, description: 'Fine silica sand. Melts into glass.' },
  { id: 'bauxite', name: 'Bauxite', shape: 'ore', color: '#b4583c', color2: '#e0a57a', stack: 50, price: 2, description: 'Aluminium ore. Requires high-temperature smelting.' },
  { id: 'quartz', name: 'Raw Quartz', shape: 'crystal', color: '#d9e4ec', color2: '#9fc4dc', stack: 50, price: 3, description: 'Clear crystalline quartz.' },
  { id: 'rare_ore', name: 'Rare Earth Ore', shape: 'crystal', color: '#7d4fb0', color2: '#c59af0', stack: 50, price: 9, description: 'Lanthanide-bearing mineral. Valuable even unrefined.' },

  { id: 'iron_ingot', name: 'Iron Ingot', shape: 'ingot', color: '#9aa3ad', color2: '#d5dce3', stack: 100, price: 5, description: 'Cast iron bar.' },
  { id: 'copper_ingot', name: 'Copper Ingot', shape: 'ingot', color: '#c77a45', color2: '#f0b080', stack: 100, price: 5, description: 'Refined copper bar.' },
  { id: 'steel_ingot', name: 'Steel Ingot', shape: 'ingot', color: '#6f7d8c', color2: '#c3d0dc', stack: 100, price: 24, description: 'Carbon steel. Three iron ingots, long burn.' },
  { id: 'aluminum_ingot', name: 'Aluminium Ingot', shape: 'ingot', color: '#c6ccd4', color2: '#f4f7fa', stack: 100, price: 14, description: 'Light, corrosion resistant metal.' },
  { id: 'stone_brick', name: 'Stone Brick', shape: 'brick', color: '#a5765a', color2: '#c99878', stack: 100, price: 4, description: 'Kiln-fired construction brick.' },
  { id: 'glass', name: 'Glass Pane', shape: 'glass', color: '#9fd8e0', color2: '#e6fbff', stack: 100, price: 5, description: 'Float glass for optics and panels.' },
  { id: 'silica', name: 'Fused Silica', shape: 'crystal', color: '#e8eef2', color2: '#ffffff', stack: 100, price: 8, description: 'High-purity melted quartz.' },

  { id: 'iron_plate', name: 'Iron Plate', shape: 'plate', color: '#8d97a1', color2: '#c9d1d9', stack: 100, price: 8, description: 'Pressed structural plate.' },
  { id: 'copper_plate', name: 'Copper Sheet', shape: 'plate', color: '#c07040', color2: '#eaa676', stack: 100, price: 8, description: 'Rolled copper sheet.' },
  { id: 'steel_plate', name: 'Steel Plate', shape: 'plate', color: '#5f6d7c', color2: '#b0bfcc', stack: 100, price: 32, description: 'Hardened load-bearing plate.' },
  { id: 'aluminum_sheet', name: 'Aluminium Sheet', shape: 'plate', color: '#bfc7d0', color2: '#f2f5f8', stack: 100, price: 19, description: 'Lightweight panel sheet.' },
  { id: 'iron_gear', name: 'Iron Gear', shape: 'gear', color: '#7f8992', color2: '#c4ccd4', stack: 100, price: 20, description: 'Stamped drive gear. Two iron plates.' },
  { id: 'circuit', name: 'Circuit Board', shape: 'circuit', color: '#2f7d4f', color2: '#d9b25a', stack: 100, price: 42, description: 'Etched control board. Iron plate substrate, copper traces.' },
  { id: 'motor', name: 'Electric Motor', shape: 'motor', color: '#4f5b68', color2: '#d48448', stack: 50, price: 78, description: 'Wound stator around a geared shaft.' },
  { id: 'frame', name: 'Reinforced Frame', shape: 'frame', color: '#7d8a96', color2: '#a5765a', stack: 50, price: 74, description: 'Brick-ballasted structural frame.' },
  { id: 'display', name: 'Display Panel', shape: 'panel', color: '#2b3a48', color2: '#7fe0e8', stack: 50, price: 150, description: 'Glass display on an aluminium chassis, driven by a circuit board.' },
  { id: 'rare_ingot', name: 'Rare Earth Ingot', shape: 'ingot', color: '#6b3f99', color2: '#c39af0', stack: 100, price: 26, description: 'Refined lanthanide metal. Two rare earth ores.' },
  { id: 'magnet', name: 'Rare Earth Magnet', shape: 'ingot', color: '#a33b4c', color2: '#d9d9e0', stack: 100, price: 16, description: 'Sintered permanent magnet — the heart of a servo.' },
  { id: 'steel_gear', name: 'Steel Gear', shape: 'gear', color: '#4d5a68', color2: '#9fb0c2', stack: 100, price: 40, description: 'Hardened gear cut from steel plate.' },
  { id: 'heat_sink', name: 'Heat Sink', shape: 'plate', color: '#b8c4cf', color2: '#d48448', stack: 100, price: 48, description: 'Finned aluminium block bonded to copper.' },
  { id: 'optical_fiber', name: 'Optical Fiber', shape: 'wire', color: '#7fe0e8', color2: '#e8fbff', stack: 200, price: 7, description: 'Drawn fused-silica fiber.' },
  { id: 'control_unit', name: 'Control Unit', shape: 'circuit', color: '#2a4f8a', color2: '#e3c060', stack: 50, price: 195, description: 'Fiber-linked controller: two circuit boards on a heat sink.' },
  { id: 'servo', name: 'Servo Drive', shape: 'motor', color: '#38424d', color2: '#a33b4c', stack: 50, price: 250, description: 'Precision motor with magnet rotor and steel reduction gears.' },
  { id: 'robot', name: 'Robotic Unit', shape: 'frame', color: '#e08a3c', color2: '#2a4f8a', stack: 20, price: 1000, description: 'A complete industrial robot: frame, two servos and a control unit.' },
  { id: 'water', name: 'Water', shape: 'fluid', color: '#2f7fd0', color2: '#9fd2ff', stack: 1, price: 0.02, fluid: true, description: 'Pumped from lakes and rivers. Used to mix concrete.' },
  { id: 'crude_oil', name: 'Crude Oil', shape: 'fluid', color: '#2a2233', color2: '#7a5c9a', stack: 1, price: 0.2, fluid: true, description: 'Pumped from oil seeps. Refined into plastic and solid fuel.' },
  { id: 'plastic', name: 'Plastic Pellets', shape: 'powder', color: '#e9edf2', color2: '#ffffff', stack: 200, price: 9, description: 'Polymer pellets cracked from crude oil.' },
  { id: 'solid_fuel', name: 'Solid Fuel', shape: 'coal', color: '#8a5a1e', color2: '#ffb347', stack: 50, price: 10, fuel: 12 * MJ, description: 'Dense refined fuel block (12 MJ) — three times the energy of coal.' },
  { id: 'concrete', name: 'Concrete Block', shape: 'brick', color: '#9a9a96', color2: '#c7c7c0', stack: 100, price: 4, description: 'Cast stone, sand and water.' },
  { id: 'copper_wire', name: 'Copper Wire', shape: 'wire', color: '#d48448', color2: '#f7c08f', stack: 200, price: 3, description: 'Drawn conductor wire.' },
];

export const ITEM: Record<string, ItemDef> = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

export function itemName(id: string): string {
  return ITEM[id]?.name ?? id;
}
