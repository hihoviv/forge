import type { Dir } from '../core/types';

/** A connection port, defined in the building's local frame for rotation 0 (facing East). */
export interface PortDef {
  x: number;
  y: number;
  /** outward-facing direction of the port */
  dir: Dir;
}

export type BuildingCategory = 'logistics' | 'extraction' | 'production' | 'storage';

export interface BuildingDef {
  id: string;
  name: string;
  category: BuildingCategory;
  /** footprint at rotation 0: w along +x (facing direction), h along +y */
  w: number;
  h: number;
  cost: number;
  hotkey: string;
  description: string;
  inputs: PortDef[];
  outputs: PortDef[];
  /** accepts items from belts on any side (storage, terminal) */
  acceptsAnySide?: boolean;
  drill?: { miningTime: number; outCap: number };
  crafter?: { categories: string[]; speed: number; powerKW: number; fuelSlots: number; outCap: number };
  storage?: { slots: number };
  belt?: { speed: number };
  inserter?: { swingTime: number };
  seller?: true;
  /** visual: emits smoke when working */
  chimney?: boolean;
}

export const BUILDINGS: BuildingDef[] = [
  {
    id: 'belt',
    name: 'Conveyor Belt',
    category: 'logistics',
    w: 1,
    h: 1,
    cost: 5,
    hotkey: '1',
    description: 'Moves items at 7.5 items/s. Drag to lay a run. Feeds machine input ports it points into.',
    inputs: [],
    outputs: [],
    belt: { speed: 1.875 },
  },
  {
    id: 'inserter',
    name: 'Robotic Arm',
    category: 'logistics',
    w: 1,
    h: 1,
    cost: 120,
    hotkey: '2',
    description: 'Picks items from the tile behind it and places them in front. Works with any side of a machine, storage or belt.',
    inputs: [],
    outputs: [],
    inserter: { swingTime: 0.55 },
  },
  {
    id: 'drill',
    name: 'Excavator Drill',
    category: 'extraction',
    w: 3,
    h: 3,
    cost: 600,
    hotkey: '3',
    description: 'Mines the ore deposit beneath its 3×3 footprint, one unit every 2 s. Outputs through its front port.',
    inputs: [],
    outputs: [{ x: 2, y: 1, dir: 0 }],
    drill: { miningTime: 2, outCap: 8 },
  },
  {
    id: 'furnace',
    name: 'Blast Furnace',
    category: 'production',
    w: 2,
    h: 3,
    cost: 400,
    hotkey: '4',
    description: 'Burns coal to smelt ore into ingots. Selects its recipe from whatever ore arrives. 90 kW.',
    inputs: [
      { x: 0, y: 0, dir: 2 },
      { x: 0, y: 2, dir: 2 },
    ],
    outputs: [{ x: 1, y: 1, dir: 0 }],
    crafter: { categories: ['smelting'], speed: 1, powerKW: 90, fuelSlots: 5, outCap: 10 },
    chimney: true,
  },
  {
    id: 'press',
    name: 'Hydraulic Press',
    category: 'production',
    w: 2,
    h: 3,
    cost: 900,
    hotkey: '5',
    description: 'Stamps ingots into plates, gears and wire. Choose a recipe in the inspector. Burns coal, 75 kW.',
    inputs: [
      { x: 0, y: 0, dir: 2 },
      { x: 0, y: 2, dir: 2 },
    ],
    outputs: [{ x: 1, y: 1, dir: 0 }],
    crafter: { categories: ['pressing'], speed: 1, powerKW: 75, fuelSlots: 5, outCap: 10 },
  },
  {
    id: 'storage',
    name: 'Storage Silo',
    category: 'storage',
    w: 2,
    h: 2,
    cost: 250,
    hotkey: '6',
    description: '24 stack slots. Accepts belts on any side. Use a Robotic Arm to unload.',
    inputs: [],
    outputs: [],
    acceptsAnySide: true,
    storage: { slots: 24 },
  },
  {
    id: 'terminal',
    name: 'Freight Terminal',
    category: 'storage',
    w: 3,
    h: 3,
    cost: 2500,
    hotkey: '7',
    description: 'Ships any item delivered to it to market for credits. Accepts belts on every side.',
    inputs: [],
    outputs: [],
    acceptsAnySide: true,
    seller: true,
  },
];

export const BUILDING: Record<string, BuildingDef> = Object.fromEntries(BUILDINGS.map((b) => [b.id, b]));
