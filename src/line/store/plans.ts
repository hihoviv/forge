import { parsePlan, type Plan } from '../model/plan';

/** Plans live in the browser, one storage key each, so two open tabs cannot overwrite each other's plans. */
const PREFIX = 'forge.plan.';
export type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

export interface Library {
  plans: Plan[];
  /** entries that could not be read; kept until the user removes them */
  broken: { key: string; raw: string }[];
}

export function loadAll(s: Store = localStorage): Library {
  const out: Library = { plans: [], broken: [] };
  for (let i = 0; i < s.length; i++) {
    const key = s.key(i)!;
    if (!key.startsWith(PREFIX)) continue;
    const raw = s.getItem(key) ?? '';
    try {
      out.plans.push({ ...parsePlan(JSON.parse(raw)).plan, id: key.slice(PREFIX.length) });
    } catch {
      out.broken.push({ key, raw });
    }
  }
  out.plans.sort((a, b) => b.updatedAt - a.updatedAt);
  return out;
}

/** Null when there is no such plan or it cannot be read. */
export function loadPlan(id: string, s: Store = localStorage): Plan | null {
  try {
    const raw = s.getItem(PREFIX + id);
    return raw ? { ...parsePlan(JSON.parse(raw)).plan, id } : null;
  } catch {
    return null;
  }
}

/** Throws when browser storage is full or switched off; callers must tell the user. */
export function savePlan(p: Plan, s: Store = localStorage): void {
  s.setItem(PREFIX + p.id, JSON.stringify(p));
}

export const deletePlan = (id: string, s: Store = localStorage): void => s.removeItem(PREFIX + id);
export const deleteBroken = (key: string, s: Store = localStorage): void => s.removeItem(key);
