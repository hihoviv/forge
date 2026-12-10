import type { Dir } from '../core/types';

/** A connection port, defined in the building's local frame for rotation 0 (facing East). */
export interface PortDef {
  x: number;
  y: number;
  /** outward-facing direction of the port */
  dir: Dir;
}

export type BuildingCategory = 'logistics' | 'extraction' | 'production' | 'power' | 'fluids' | 'storage';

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
  /** `electric` crafters draw powerKW from the grid instead of burning fuel */
  crafter?: { categories: string[]; speed: number; powerKW: number; fuelSlots: number; outCap: number; electric?: boolean };
  /** burns fuel to supply up to maxKW to its electric network */
  generator?: { maxKW: number; fuelSlots: number };
  /** connects to other poles within `reach` tiles; powers buildings overlapping its (2·supply+1)² area */
  pole?: { reach: number; supply: number };
  storage?: { slots: number };
  /** rail: accent colour of the side rails (tier marking) */
  belt?: { speed: number; rail: string };
  inserter?: { swingTime: number };
  /** takes items from behind; deals them round-robin to front / left / right (filter: matching → front only) */
  splitter?: { buffer: number };
  /** underground belt: an entrance pairs with the next exit placed up to maxGap tiles ahead */
  tunnel?: { maxGap: number };
  /** consumes research samples for the active project */
  lab?: true;
  /** the Grand Observatory construction site (accepts the current stage's goods) */
  mega?: true;
  /**
   * joins the fluid network of every adjacent fluid building (pipes, pumps, tanks, refineries).
   * cap = units this building adds to its network's capacity; rate = units/s a pump or pumpjack produces.
   */
  fluid?: { role: 'pipe' | 'pump' | 'pumpjack' | 'tank' | 'machine'; cap: number; rate?: number; output?: string };
  /** logic sensor: controls switchable machines within `range` tiles */
  sensor?: { range: number };
  seller?: true;
  /** running cost in credits per minute at full load (career) */
  upkeep?: number;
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
    belt: { speed: 1.875, rail: '#8794a2' },
  },
  {
    id: 'belt_fast',
    name: 'Fast Belt',
    category: 'logistics',
    w: 1,
    h: 1,
    cost: 20,
    hotkey: 'b',
    description: 'Moves items at 15 items/s — twice a standard belt. Drag over existing belts to upgrade them in place (items stay on).',
    inputs: [],
    outputs: [],
    belt: { speed: 3.75, rail: '#e0a93a' },
  },
  {
    id: 'belt_express',
    name: 'Express Belt',
    category: 'logistics',
    w: 1,
    h: 1,
    cost: 60,
    hotkey: 'm',
    description: 'Moves items at 22.5 items/s. Drag over existing belts to upgrade them in place.',
    inputs: [],
    outputs: [],
    belt: { speed: 5.625, rail: '#3fc9e8' },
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
    id: 'splitter',
    name: 'Belt Splitter',
    category: 'logistics',
    w: 1,
    h: 1,
    cost: 80,
    hotkey: 'j',
    description: 'Takes items from the belt behind it and deals them round-robin to belts in front, left and right, skipping blocked exits. Set a filter to send one item straight ahead and everything else sideways.',
    inputs: [],
    outputs: [],
    splitter: { buffer: 2 },
  },
  {
    id: 'tunnel',
    name: 'Underground Belt',
    category: 'logistics',
    w: 1,
    h: 1,
    cost: 60,
    hotkey: 'u',
    description: 'Place one as an entrance, then a second facing the same way up to 5 tiles ahead as the exit. Items travel underground at belt speed, passing under anything.',
    inputs: [],
    outputs: [],
    tunnel: { maxGap: 5 },
  },
  {
    id: 'drill',
    name: 'Excavator Drill',
    category: 'extraction',
    w: 3,
    h: 3,
    cost: 600,
    upkeep: 6,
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
    upkeep: 4,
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
    upkeep: 6,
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
    id: 'assembler',
    name: 'Assembly Plant',
    category: 'production',
    w: 3,
    h: 3,
    cost: 1600,
    upkeep: 18,
    hotkey: '0',
    description: 'Electric. Assembles components (circuits, motors, frames, displays) from up to three ingredients. Draws 150 kW from a powered pole.',
    inputs: [
      { x: 0, y: 0, dir: 2 },
      { x: 0, y: 2, dir: 2 },
      { x: 1, y: 0, dir: 3 },
      { x: 1, y: 2, dir: 1 },
    ],
    outputs: [{ x: 2, y: 1, dir: 0 }],
    crafter: { categories: ['assembly'], speed: 1, powerKW: 150, fuelSlots: 0, outCap: 10, electric: true },
  },
  {
    id: 'generator',
    name: 'Coal Generator',
    category: 'power',
    w: 2,
    h: 2,
    cost: 1800,
    upkeep: 20,
    hotkey: '8',
    description: 'Burns coal to supply up to 900 kW to its power network. Burns only what the network draws. Accepts fuel on every side.',
    inputs: [],
    outputs: [],
    acceptsAnySide: true,
    generator: { maxKW: 900, fuelSlots: 10 },
    chimney: true,
  },
  {
    id: 'pole',
    name: 'Power Pole',
    category: 'power',
    w: 1,
    h: 1,
    cost: 60,
    hotkey: '9',
    description: 'Wires automatically to poles within 9 tiles. Powers generators and electric machines that overlap its 7×7 supply area.',
    inputs: [],
    outputs: [],
    pole: { reach: 9, supply: 3 },
  },
  {
    id: 'pipe',
    name: 'Pipe',
    category: 'fluids',
    w: 1,
    h: 1,
    cost: 15,
    hotkey: 'i',
    description: 'Connects to adjacent pipes, pumps, tanks and refineries. Everything joined by pipe shares one pool of a single fluid.',
    inputs: [],
    outputs: [],
    fluid: { role: 'pipe', cap: 100 },
  },
  {
    id: 'pump',
    name: 'Offshore Pump',
    category: 'fluids',
    w: 1,
    h: 1,
    cost: 300,
    hotkey: 'v',
    description: 'Place on the shore, touching water. Pumps 30 units of water per second into its pipe network.',
    inputs: [],
    outputs: [],
    fluid: { role: 'pump', cap: 100, rate: 30, output: 'water' },
  },
  {
    id: 'pumpjack',
    name: 'Oil Pumpjack',
    category: 'fluids',
    w: 2,
    h: 2,
    cost: 900,
    hotkey: 'e',
    upkeep: 5,
    description: 'Place over a crude oil seep. Extracts 10 units of crude oil per second into its pipe network until the seep runs dry.',
    inputs: [],
    outputs: [],
    fluid: { role: 'pumpjack', cap: 200, rate: 10, output: 'crude_oil' },
  },
  {
    id: 'tank',
    name: 'Storage Tank',
    category: 'fluids',
    w: 2,
    h: 2,
    cost: 400,
    hotkey: 'f',
    description: 'Adds 5,000 units of buffer to the pipe network it touches.',
    inputs: [],
    outputs: [],
    fluid: { role: 'tank', cap: 5000 },
  },
  {
    id: 'refinery',
    name: 'Refinery',
    category: 'fluids',
    w: 3,
    h: 3,
    cost: 2400,
    hotkey: 'z',
    upkeep: 16,
    description: 'Electric plant that draws fluid from an adjacent pipe network: plastic and solid fuel from crude oil, concrete from water. Items enter at the back, products leave at the front.',
    inputs: [
      { x: 0, y: 0, dir: 2 },
      { x: 0, y: 2, dir: 2 },
    ],
    outputs: [{ x: 2, y: 1, dir: 0 }],
    crafter: { categories: ['refining'], speed: 1, powerKW: 220, fuelSlots: 0, outCap: 10, electric: true },
    fluid: { role: 'machine', cap: 200 },
    chimney: true,
  },
  {
    id: 'sensor',
    name: 'Logic Sensor',
    category: 'power',
    w: 1,
    h: 1,
    cost: 150,
    hotkey: 'y',
    description: 'Reads the stock of one item in the building behind it. While its condition (e.g. “iron plate < 50”) is false, it holds every machine within 4 tiles. Use it to stop over-production or save fuel.',
    inputs: [],
    outputs: [],
    sensor: { range: 4 },
  },
  {
    id: 'lab',
    name: 'R&D Lab',
    category: 'storage',
    w: 2,
    h: 2,
    cost: 1200,
    hotkey: 'k',
    description: 'Accepts the sample items the active research project needs (belts on any side, or arms). Open Research with T.',
    inputs: [],
    outputs: [],
    acceptsAnySide: true,
    lab: true,
  },
  {
    id: 'observatory',
    name: 'Grand Observatory',
    category: 'storage',
    w: 5,
    h: 5,
    cost: 25000,
    hotkey: '',
    description: 'The crowning project: build it in four stages by delivering goods (belts on any side, or arms). Each stage pays out; finishing it wins the game.',
    inputs: [],
    outputs: [],
    acceptsAnySide: true,
    mega: true,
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

/** conveyor belt of any tier */
export const isBeltKind = (kind: string): boolean => !!BUILDING[kind]?.belt;
/** buildings laid by dragging a line (belts and pipes) */
export const isLineKind = (kind: string): boolean => isBeltKind(kind) || BUILDING[kind]?.fluid?.role === 'pipe';
