import { BUILDING, type BuildingDef, type PortDef } from '../data/buildings';
import { DX, DY, rotCW, type Dir } from '../core/types';

export interface WorldPort {
  /** tile inside the footprint */
  x: number;
  y: number;
  /** outward direction */
  dir: Dir;
}

export function footprint(def: BuildingDef, rot: Dir): { w: number; h: number } {
  return rot & 1 ? { w: def.h, h: def.w } : { w: def.w, h: def.h };
}

/** Map an integer local tile (u,v) (rotation-0 frame) to a footprint-relative tile offset. */
export function rotateTile(w: number, h: number, rot: Dir, u: number, v: number): [number, number] {
  switch (rot) {
    case 0: return [u, v];
    case 1: return [h - 1 - v, u];
    case 2: return [w - 1 - u, h - 1 - v];
    default: return [v, w - 1 - u];
  }
}

/** Continuous version for rendering: local (u,v) in [0,w]x[0,h] → footprint-relative coordinates. */
export function rotatePoint(w: number, h: number, rot: Dir, u: number, v: number): [number, number] {
  switch (rot) {
    case 0: return [u, v];
    case 1: return [h - v, u];
    case 2: return [w - u, h - v];
    default: return [v, w - u];
  }
}

export function worldPorts(kind: string, x: number, y: number, rot: Dir, which: 'inputs' | 'outputs'): WorldPort[] {
  const def = BUILDING[kind];
  return def[which].map((p: PortDef) => {
    const [ox, oy] = rotateTile(def.w, def.h, rot, p.x, p.y);
    return { x: x + ox, y: y + oy, dir: rotCW(p.dir, rot) };
  });
}

/** The tile just outside a port. */
export function portTarget(p: WorldPort): [number, number] {
  return [p.x + DX[p.dir], p.y + DY[p.dir]];
}
