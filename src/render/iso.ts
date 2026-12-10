/** Isometric projection constants shared by art generation, rendering and picking. */
export const TW = 64;
export const TH = 32;
export const HALF_W = TW / 2;
export const HALF_H = TH / 2;
/** screen pixels per world unit of building height */
export const Z_PX = 32;
/** screen pixels per terrain height level */
export const LEVEL_PX = 12;

export function isoX(x: number, y: number): number {
  return (x - y) * HALF_W;
}
export function isoY(x: number, y: number, z = 0): number {
  return (x + y) * HALF_H - z * Z_PX;
}
/** vertical offset of terrain level `h` */
export function elev(h: number): number {
  return h * LEVEL_PX;
}

/** Screen → tile for a given terrain level. */
export function screenToTile(sx: number, sy: number, level: number): [number, number] {
  const y = sy + elev(level);
  const fx = (sx / HALF_W + y / HALF_H) / 2;
  const fy = (y / HALF_H - sx / HALF_W) / 2;
  return [fx, fy];
}
