/** Cardinal directions. 0=East(+x) 1=South(+y) 2=West(-x) 3=North(-y). */
export type Dir = 0 | 1 | 2 | 3;
export const DX = [1, 0, -1, 0] as const;
export const DY = [0, 1, 0, -1] as const;
export const DIR_NAMES = ['East', 'South', 'West', 'North'] as const;
export const opposite = (d: Dir): Dir => ((d + 2) & 3) as Dir;
export const rotCW = (d: Dir, n = 1): Dir => ((d + n) & 3) as Dir;
export type Entity = number;
export const NO_ENTITY = 0;
