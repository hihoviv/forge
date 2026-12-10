/** Data-driven recipe table. Machines pick recipes by `category`; nothing here is special-cased in code. */
export interface Stack {
  item: string;
  amount: number;
}
export interface RecipeDef {
  id: string;
  name: string;
  category: 'smelting' | 'pressing' | 'assembly';
  /** seconds at crafting speed 1 */
  time: number;
  inputs: Stack[];
  outputs: Stack[];
}

const r = (id: string, name: string, category: RecipeDef['category'], time: number, inputs: [string, number][], outputs: [string, number][]): RecipeDef => ({
  id,
  name,
  category,
  time,
  inputs: inputs.map(([item, amount]) => ({ item, amount })),
  outputs: outputs.map(([item, amount]) => ({ item, amount })),
});

export const RECIPES: RecipeDef[] = [
  r('smelt_iron', 'Iron Ingot', 'smelting', 3.2, [['iron_ore', 1]], [['iron_ingot', 1]]),
  r('smelt_copper', 'Copper Ingot', 'smelting', 3.2, [['copper_ore', 1]], [['copper_ingot', 1]]),
  r('smelt_steel', 'Steel Ingot', 'smelting', 9.6, [['iron_ingot', 3]], [['steel_ingot', 1]]),
  r('smelt_brick', 'Stone Brick', 'smelting', 3.2, [['stone', 2]], [['stone_brick', 1]]),
  r('smelt_glass', 'Glass Pane', 'smelting', 4, [['sand', 2]], [['glass', 1]]),
  r('smelt_aluminum', 'Aluminium Ingot', 'smelting', 6.4, [['bauxite', 2]], [['aluminum_ingot', 1]]),
  r('smelt_silica', 'Fused Silica', 'smelting', 4.8, [['quartz', 1]], [['silica', 1]]),

  r('press_iron_plate', 'Iron Plate', 'pressing', 2, [['iron_ingot', 1]], [['iron_plate', 1]]),
  r('press_copper_plate', 'Copper Sheet', 'pressing', 2, [['copper_ingot', 1]], [['copper_plate', 1]]),
  r('press_steel_plate', 'Steel Plate', 'pressing', 3, [['steel_ingot', 1]], [['steel_plate', 1]]),
  r('press_aluminum_sheet', 'Aluminium Sheet', 'pressing', 2, [['aluminum_ingot', 1]], [['aluminum_sheet', 1]]),
  r('press_gear', 'Iron Gear', 'pressing', 2.5, [['iron_plate', 2]], [['iron_gear', 1]]),
  r('press_wire', 'Copper Wire', 'pressing', 1.5, [['copper_ingot', 1]], [['copper_wire', 2]]),

  r('asm_circuit', 'Circuit Board', 'assembly', 4, [['iron_plate', 1], ['copper_wire', 3]], [['circuit', 1]]),
  r('asm_motor', 'Electric Motor', 'assembly', 6, [['iron_gear', 1], ['iron_plate', 1], ['copper_wire', 4]], [['motor', 1]]),
  r('asm_frame', 'Reinforced Frame', 'assembly', 6, [['iron_plate', 4], ['stone_brick', 2]], [['frame', 1]]),
  r('asm_display', 'Display Panel', 'assembly', 8, [['glass', 1], ['circuit', 1], ['aluminum_sheet', 1]], [['display', 1]]),
];

export const RECIPE: Record<string, RecipeDef> = Object.fromEntries(RECIPES.map((x) => [x.id, x]));

export function recipesFor(categories: readonly string[]): RecipeDef[] {
  return RECIPES.filter((x) => categories.includes(x.category));
}
