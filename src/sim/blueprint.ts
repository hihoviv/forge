import type { Dir, Entity } from '../core/types';
import type { History } from './commands';
import type { World } from './world';

/** A copied group of buildings with their settings, positions relative to the group's top-left tile. */
export interface BpItem {
  kind: string;
  x: number;
  y: number;
  /** rotated footprint size */
  fw: number;
  fh: number;
  rot: Dir;
  recipe?: string | null;
  splitFilter?: string | null;
  arm?: { filter: string | null; limit: number | null };
  sensor?: { item: string | null; op: '<' | '>'; threshold: number };
  off?: boolean;
}

export interface Blueprint {
  w: number;
  h: number;
  items: BpItem[];
}

/** Copy every building whose footprint lies fully inside the rectangle (inclusive tile corners). */
export function captureBlueprint(w: World, ax: number, ay: number, bx: number, by: number): Blueprint | null {
  const x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), y0 = Math.min(ay, by), y1 = Math.max(ay, by);
  const ents = new Set<Entity>();
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const e = w.entityAt(x, y);
      if (!e) continue;
      const t = w.tf.get(e)!;
      if (t.x >= x0 && t.y >= y0 && t.x + t.w - 1 <= x1 && t.y + t.h - 1 <= y1) ents.add(e);
    }
  if (!ents.size) return null;
  // entity order keeps tunnel entrances ahead of their exits so pairing reproduces
  const list = [...ents].sort((a, b) => a - b);
  let mx = Infinity, my = Infinity, Mx = -Infinity, My = -Infinity;
  for (const e of list) {
    const t = w.tf.get(e)!;
    mx = Math.min(mx, t.x);
    my = Math.min(my, t.y);
    Mx = Math.max(Mx, t.x + t.w);
    My = Math.max(My, t.y + t.h);
  }
  const items = list.map((e): BpItem => {
    const t = w.tf.get(e)!;
    const it: BpItem = { kind: t.kind, x: t.x - mx, y: t.y - my, fw: t.w, fh: t.h, rot: t.rot };
    const c = w.crafters.get(e);
    if (c) it.recipe = c.recipe;
    const sp = w.splitters.get(e);
    if (sp) it.splitFilter = sp.filter;
    const ins = w.inserters.get(e);
    if (ins) it.arm = { filter: ins.filter, limit: ins.limit };
    const sn = w.sensors.get(e);
    if (sn) it.sensor = { item: sn.item, op: sn.op, threshold: sn.threshold };
    if (w.disabled.has(e)) it.off = true;
    return it;
  });
  return { w: Mx - mx, h: My - my, items };
}

/** Rotate a blueprint 90° clockwise (east → south). */
export function rotateBlueprint(bp: Blueprint): Blueprint {
  return {
    w: bp.h,
    h: bp.w,
    items: bp.items.map((it) => ({ ...it, x: bp.h - it.y - it.fh, y: it.x, fw: it.fh, fh: it.fw, rot: ((it.rot + 1) & 3) as Dir })),
  };
}

/** World placement of each item when the blueprint's top-left sits at (ox, oy). */
export function blueprintPlacements(bp: Blueprint, ox: number, oy: number): (BpItem & { wx: number; wy: number })[] {
  return bp.items.map((it) => ({ ...it, wx: ox + it.x, wy: oy + it.y }));
}

/** Build the blueprint (one undo step). Items whose tiles are blocked are skipped. */
export function pasteBlueprint(w: World, history: History, bp: Blueprint, ox: number, oy: number): { placed: number; skipped: number; reason: string } {
  let placed = 0, skipped = 0, reason = '';
  history.begin();
  for (const it of blueprintPlacements(bp, ox, oy)) {
    const chk = w.checkPlacement(it.kind, it.wx, it.wy, it.rot);
    if (!chk.ok) {
      skipped++;
      reason ||= chk.reason;
      continue;
    }
    const e = history.build(it.kind, it.wx, it.wy, it.rot);
    if (!e) {
      skipped++;
      continue;
    }
    placed++;
    if (it.recipe) history.setRecipe(e, it.recipe);
    if (it.splitFilter !== undefined) w.setFilter(e, it.splitFilter);
    if (it.arm) Object.assign(w.inserters.get(e)!, it.arm);
    if (it.sensor) Object.assign(w.sensors.get(e)!, it.sensor);
    if (it.off) history.setEnabled(e, false);
  }
  history.end();
  return { placed, skipped, reason };
}
