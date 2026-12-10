/** Data-driven recipe table. Machines pick recipes by `category`; nothing here is special-cased in code. */
export interface Stack {
  item: string;
  amount: number;
}
export interface RecipeDef {
  id: string;
  name: string;
  category: 'smelting' | 'pressing' | 'assembly' | 'refining';
  /** fluid drawn from the machine's pipe network when a craft starts */
  fluidIn?: Stack;
  /** seconds at crafting speed 1 */
  time: number;
  inputs: Stack[];
  outputs: Stack[];
}

const r = (id: string, name: string, category: RecipeDef['category'], time: number, inputs: [string, number][], outputs: [string, number][], fluidIn?: [string, number]): RecipeDef => ({
  id,
  name,
  category,
  time,
  inputs: inputs.map(([item, amount]) => ({ item, amount })),
  outputs: outputs.map(([item, amount]) => ({ item, amount })),
  ...(fluidIn ? { fluidIn: { item: fluidIn[0], amount: fluidIn[1] } } : {}),
});

export const RECIPES: RecipeDef[] = [
  r('smelt_iron', 'Iron Ingot', 'smelting', 3.2, [['iron_ore', 1]], [['iron_ingot', 1]]),
  r('smelt_copper', 'Copper Ingot', 'smelting', 3.2, [['copper_ore', 1]], [['copper_ingot', 1]]),
  r('smelt_steel', 'Steel Ingot', 'smelting', 9.6, [['iron_ingot', 3]], [['steel_ingot', 1]]),
  r('smelt_brick', 'Stone Brick', 'smelting', 3.2, [['stone', 2]], [['stone_brick', 1]]),
  r('smelt_glass', 'Glass Pane', 'smelting', 4, [['sand', 2]], [['glass', 1]]),
  r('smelt_aluminum', 'Aluminium Ingot', 'smelting', 6.4, [['bauxite', 2]], [['aluminum_ingot', 1]]),
  r('smelt_silica', 'Fused Silica', 'smelting', 4.8, [['quartz', 1]], [['silica', 1]]),
  r('smelt_rare', 'Rare Earth Ingot', 'smelting', 6.4, [['rare_ore', 2]], [['rare_ingot', 1]]),

  r('press_iron_plate', 'Iron Plate', 'pressing', 2, [['iron_ingot', 1]], [['iron_plate', 1]]),
  r('press_copper_plate', 'Copper Sheet', 'pressing', 2, [['copper_ingot', 1]], [['copper_plate', 1]]),
  r('press_steel_plate', 'Steel Plate', 'pressing', 3, [['steel_ingot', 1]], [['steel_plate', 1]]),
  r('press_aluminum_sheet', 'Aluminium Sheet', 'pressing', 2, [['aluminum_ingot', 1]], [['aluminum_sheet', 1]]),
  r('press_gear', 'Iron Gear', 'pressing', 2.5, [['iron_plate', 2]], [['iron_gear', 1]]),
  r('press_wire', 'Copper Wire', 'pressing', 1.5, [['copper_ingot', 1]], [['copper_wire', 2]]),
  r('press_steel_gear', 'Steel Gear', 'pressing', 3, [['steel_plate', 1]], [['steel_gear', 1]]),
  r('press_magnet', 'Rare Earth Magnet', 'pressing', 3, [['rare_ingot', 1]], [['magnet', 2]]),
  r('press_fiber', 'Optical Fiber', 'pressing', 2, [['silica', 1]], [['optical_fiber', 2]]),

  r('asm_circuit', 'Circuit Board', 'assembly', 4, [['iron_plate', 1], ['copper_wire', 3]], [['circuit', 1]]),
  r('asm_motor', 'Electric Motor', 'assembly', 6, [['iron_gear', 1], ['iron_plate', 1], ['copper_wire', 4]], [['motor', 1]]),
  r('asm_frame', 'Reinforced Frame', 'assembly', 6, [['iron_plate', 4], ['stone_brick', 2]], [['frame', 1]]),
  r('asm_display', 'Display Panel', 'assembly', 8, [['glass', 1], ['circuit', 1], ['aluminum_sheet', 1]], [['display', 1]]),
  // alternates: cheaper routes that need the oil / water chains
  r('asm_circuit_plastic', 'Circuit Board (plastic)', 'assembly', 3, [['plastic', 1], ['copper_wire', 3]], [['circuit', 1]]),
  r('asm_frame_concrete', 'Reinforced Frame (concrete)', 'assembly', 5, [['iron_plate', 3], ['concrete', 2]], [['frame', 1]]),
  r('asm_heat_sink', 'Heat Sink', 'assembly', 4, [['aluminum_sheet', 1], ['copper_plate', 2]], [['heat_sink', 1]]),
  r('asm_control_unit', 'Control Unit', 'assembly', 10, [['circuit', 2], ['optical_fiber', 2], ['heat_sink', 1]], [['control_unit', 1]]),
  r('asm_servo', 'Servo Drive', 'assembly', 10, [['motor', 1], ['magnet', 2], ['steel_gear', 2]], [['servo', 1]]),
  r('asm_robot', 'Robotic Unit', 'assembly', 20, [['frame', 1], ['servo', 2], ['control_unit', 1]], [['robot', 1]]),

  r('refine_plastic', 'Plastic Pellets', 'refining', 5, [['coal', 1]], [['plastic', 2]], ['crude_oil', 40]),
  r('refine_solid_fuel', 'Solid Fuel', 'refining', 3, [], [['solid_fuel', 1]], ['crude_oil', 30]),
  r('mix_concrete', 'Concrete Block', 'refining', 4, [['stone', 2], ['sand', 1]], [['concrete', 2]], ['water', 40]),
];

export const RECIPE: Record<string, RecipeDef> = Object.fromEntries(RECIPES.map((x) => [x.id, x]));

export function recipesFor(categories: readonly string[]): RecipeDef[] {
  return RECIPES.filter((x) => categories.includes(x.category));
}
