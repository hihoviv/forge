import { BUILDING } from '../data/buildings';
import type { Blueprint } from '../sim/blueprint';

/** A named blueprint kept across games (in localStorage). */
export interface SavedBlueprint {
  name: string;
  created: number;
  bp: Blueprint;
}

export const BP_KEY = 'forge.blueprints';
export const BP_MAX = 40;

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const store = (): Store | null => (typeof localStorage === 'undefined' ? null : localStorage);

/** Keep only well-formed entries whose buildings still exist in the game data. */
export function sanitizeLibrary(x: unknown): SavedBlueprint[] {
  if (!Array.isArray(x)) return [];
  const out: SavedBlueprint[] = [];
  for (const s of x) {
    const bp = s?.bp;
    if (typeof s?.name !== 'string' || !bp || !Array.isArray(bp.items) || typeof bp.w !== 'number' || typeof bp.h !== 'number') continue;
    const items = bp.items.filter((i: { kind?: unknown; x?: unknown; y?: unknown }) => typeof i?.kind === 'string' && BUILDING[i.kind] && typeof i.x === 'number' && typeof i.y === 'number');
    if (!items.length) continue;
    out.push({ name: s.name.slice(0, 40), created: Number(s.created) || 0, bp: { ...bp, items } });
  }
  return out.slice(0, BP_MAX);
}

export function loadLibrary(s: Store | null = store()): SavedBlueprint[] {
  try {
    return sanitizeLibrary(JSON.parse(s?.getItem(BP_KEY) ?? '[]'));
  } catch {
    return [];
  }
}

function write(list: SavedBlueprint[], s: Store | null): void {
  s?.setItem(BP_KEY, JSON.stringify(list));
}

/** Add (or replace by name) a blueprint. Returns the new list, newest first. */
export function saveToLibrary(name: string, bp: Blueprint, s: Store | null = store()): SavedBlueprint[] {
  const n = name.trim().slice(0, 40) || 'Blueprint';
  const list = [{ name: n, created: Date.now(), bp: structuredClone(bp) }, ...loadLibrary(s).filter((x) => x.name !== n)].slice(0, BP_MAX);
  write(list, s);
  return list;
}

export function deleteFromLibrary(name: string, s: Store | null = store()): SavedBlueprint[] {
  const list = loadLibrary(s).filter((x) => x.name !== name);
  write(list, s);
  return list;
}

/** A short default name: the most common machine in it, e.g. "Blast Furnace ×4". */
export function suggestName(bp: Blueprint): string {
  const count: Record<string, number> = {};
  for (const i of bp.items) if (!['belt', 'belt_fast', 'belt_express', 'pole', 'pipe', 'inserter'].includes(i.kind)) count[i.kind] = (count[i.kind] ?? 0) + 1;
  const top = Object.entries(count).sort((a, b) => b[1] - a[1])[0];
  return top ? `${BUILDING[top[0]].name} ×${top[1]}` : `Layout ${bp.w}×${bp.h}`;
}
