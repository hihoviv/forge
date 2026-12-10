import type { Dir } from '../core/types';
import type { WorldPort } from './geometry';

export interface Transform {
  kind: string;
  x: number;
  y: number;
  rot: Dir;
  /** rotated footprint size */
  w: number;
  h: number;
  inPorts: WorldPort[];
  outPorts: WorldPort[];
  /** tick the entity was built (render uses it for the construction animation) */
  builtAt: number;
}

export type BeltShape = 'straight' | 'left' | 'right';

export interface BeltC {
  dir: Dir;
  speed: number;
  /** item ids, index 0 = front-most */
  items: string[];
  /** progress along the tile 0..1, same order as items (descending) */
  pos: number[];
  shape: BeltShape;
  /** throughput accounting for overlays: items that left this tile in the current second */
  movedAcc: number;
  moved: number;
  /** ticks the front item spent blocked during the last second */
  blockedAcc: number;
  blocked: number;
}

export type MachineStatus = 'working' | 'no_recipe' | 'starved' | 'no_fuel' | 'no_power' | 'blocked' | 'depleted' | 'idle' | 'off';

export interface UtilTracker {
  acc: number;
  /** utilisation samples (0..1), one per second, newest last */
  hist: number[];
}

export interface CrafterC {
  recipe: string | null;
  /** furnaces pick their recipe from the first ingredient that arrives */
  auto: boolean;
  inputs: Record<string, number>;
  outputs: Record<string, number>;
  working: boolean;
  /** seconds of progress on the current craft */
  progress: number;
  fuelItem: string | null;
  fuelCount: number;
  /** joules left in the firebox */
  energy: number;
  status: MachineStatus;
  /** items missing for the next craft (for the inspector) */
  missing: string[];
  crafted: number;
  outCursor: number;
  util: UtilTracker;
  /** electric crafters: fraction of demanded power received this tick (0..1) */
  power: number;
}

export interface DrillC {
  progress: number;
  /** mined items waiting to leave */
  out: string[];
  cursor: number;
  status: MachineStatus;
  mined: number;
  util: UtilTracker;
}

export interface StorageC {
  items: Record<string, number>;
}

export type InserterState = 'to_pick' | 'to_drop';

export interface InserterC {
  dir: Dir;
  /** 0 = at pickup (behind), 1 = at drop (front) */
  arm: number;
  held: string | null;
  state: InserterState;
  status: 'working' | 'no_source' | 'no_target' | 'waiting' | 'stocked' | 'off';
  moved: number;
  /** only move this item (null = anything) */
  filter: string | null;
  /** stop delivering once the target holds this many of the item (null = no limit) */
  limit: number | null;
}

export interface SellerC {
  sold: Record<string, number>;
  revenue: number;
}

export const newUtil = (): UtilTracker => ({ acc: 0, hist: [] });

export interface GeneratorC {
  fuelItem: string | null;
  fuelCount: number;
  /** joules left from the fuel item currently burning */
  energy: number;
  /** kW delivered this tick */
  loadKW: number;
  status: 'working' | 'idle' | 'no_fuel' | 'unconnected' | 'off';
  /** total energy supplied, joules */
  supplied: number;
  util: UtilTracker;
}

export interface PoleC {
  /** network index into World.power.networks (-1 = none) */
  net: number;
}

export interface SplitterC {
  dir: import('../core/types').Dir;
  buf: string[];
  /** round-robin position over the exits */
  cursor: number;
  /** item sent straight ahead; everything else goes to the sides */
  filter: string | null;
  movedAcc: number;
  moved: number;
  /** tick of the last item handed on */
  lastMove: number;
}

export interface TunnelC {
  dir: import('../core/types').Dir;
  mode: 'in' | 'out';
  /** paired tunnel (0 = unpaired) */
  partner: number;
  /** entrance only: items underground, front first, with distance travelled in tiles */
  items: string[];
  pos: number[];
}

/** Logic sensor: reads `item` stock in the building behind it; holds machines in range while the condition is false. */
export interface SensorC {
  dir: Dir;
  item: string | null;
  op: '<' | '>';
  threshold: number;
  /** last reading */
  value: number;
  /** condition result (machines run while true) */
  out: boolean;
}
