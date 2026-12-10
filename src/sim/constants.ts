export const TICK_RATE = 60;
export const DT = 1 / TICK_RATE;
/** minimum distance between item centres on a belt, in tiles */
export const BELT_SPACING = 0.25;
/** game ticks per in-game day (8 real minutes at 1x) */
export const DAY_TICKS = TICK_RATE * 60 * 8;
export const EXPLORE_RADIUS = 12;
export const TREE_CLEAR_COST = 15;
/** terrain preparation: cost per tile raised or lowered to level a footprint */
export const LEVEL_COST = 25;
export const STARTING_CREDITS = 15000;
export const MAP_SIZE = 256;
export const CHUNK = 16;
export const HISTORY_SECONDS = 600;
export const MAX_TICKS_PER_FRAME = 40;
export const SPEEDS = [0, 1, 2, 5, 10] as const;

/** Terrain ground types */
export const G_GRASS = 0, G_MEADOW = 1, G_DIRT = 2, G_SAND = 3, G_ROCK = 4, G_WATER = 5, G_SNOW = 6;
export const GROUND_NAMES = ['Grassland', 'Meadow', 'Dry Earth', 'Sand', 'Rock', 'Water', 'Snowcap'];
/** Height levels: 0 = water, 1..3 = buildable land, 4 = mountain */
export const H_WATER = 0, H_MOUNTAIN = 4;
