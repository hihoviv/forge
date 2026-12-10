/** Personal bests for challenge scenarios: fastest winning time in seconds, kept in localStorage. */
export const RECORDS_KEY = 'forge.scenarioBest';

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const store = (): Store | null => (typeof localStorage === 'undefined' ? null : localStorage);

export function loadRecords(s: Store | null = store()): Record<string, number> {
  try {
    const x = JSON.parse(s?.getItem(RECORDS_KEY) ?? '{}');
    if (!x || typeof x !== 'object' || Array.isArray(x)) return {};
    return Object.fromEntries(Object.entries(x).filter(([, v]) => typeof v === 'number' && v > 0)) as Record<string, number>;
  } catch {
    return {};
  }
}

/** Record a win; returns true when it beats (or sets) the personal best. */
export function recordWin(id: string, seconds: number, s: Store | null = store()): boolean {
  const r = loadRecords(s);
  if (r[id] !== undefined && r[id] <= seconds) return false;
  r[id] = Math.round(seconds);
  s?.setItem(RECORDS_KEY, JSON.stringify(r));
  return true;
}
