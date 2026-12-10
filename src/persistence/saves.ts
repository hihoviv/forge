import type { SaveFile } from '../sim/serialize';

/** IndexedDB-backed save slots. */
const DB = 'forge-saves';
const STORE = 'saves';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'name' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const r = fn(t.objectStore(STORE));
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      }),
  );
}

export interface SaveMeta {
  name: string;
  savedAt: number;
  mode: string;
  tick: number;
  credits: number | null;
  buildings: number;
}

export async function writeSave(save: SaveFile): Promise<void> {
  await tx('readwrite', (s) => s.put(save));
}
export async function readSave(name: string): Promise<SaveFile | undefined> {
  return tx<SaveFile | undefined>('readonly', (s) => s.get(name) as IDBRequest<SaveFile | undefined>);
}
export async function deleteSave(name: string): Promise<void> {
  await tx('readwrite', (s) => s.delete(name));
}
export async function listSaves(): Promise<SaveMeta[]> {
  const all = await tx<SaveFile[]>('readonly', (s) => s.getAll() as IDBRequest<SaveFile[]>);
  return all
    .map((f) => ({ name: f.name, savedAt: f.savedAt, mode: f.mode, tick: f.tick, credits: f.credits, buildings: f.entities.length }))
    .sort((a, b) => b.savedAt - a.savedAt);
}

export const AUTOSAVE_SUFFIX = ' (autosave)';
export const AUTOSAVE_KEEP = 5;

/** Names of autosaves beyond the newest `keep` (manual saves are never included). */
export function excessAutosaves(saves: Pick<SaveMeta, 'name' | 'savedAt'>[], keep = AUTOSAVE_KEEP): string[] {
  return saves
    .filter((s) => s.name.endsWith(AUTOSAVE_SUFFIX))
    .sort((a, b) => b.savedAt - a.savedAt)
    .slice(keep)
    .map((s) => s.name);
}

/** Delete old autosaves so quick test games do not pile up in the save list. */
export async function pruneAutosaves(keep = AUTOSAVE_KEEP): Promise<void> {
  for (const name of excessAutosaves(await listSaves(), keep)) await deleteSave(name);
}

/** Download a save as a portable .forge.json file. */
export function exportSave(save: SaveFile): void {
  const blob = new Blob([JSON.stringify(save)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${save.name.replace(/[^\w\- ]+/g, '').trim() || 'factory'}.forge.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Check that parsed JSON looks like a FORGE save. Returns an error message or null. */
export function validateSave(x: unknown, version: number): string | null {
  if (!x || typeof x !== 'object') return 'Not a FORGE save file';
  const s = x as Partial<SaveFile>;
  if (typeof s.version !== 'number' || typeof s.seed !== 'number' || !Array.isArray(s.entities) || typeof s.name !== 'string') return 'Not a FORGE save file';
  if (s.version !== version) return `This save is from a different version of FORGE (v${s.version}, this game reads v${version})`;
  return null;
}

/** Store an imported save, renaming it if the name is taken. Returns the name used. */
export async function importSave(save: SaveFile): Promise<string> {
  const names = new Set((await listSaves()).map((s) => s.name));
  let name = save.name, n = 2;
  while (names.has(name)) name = `${save.name} (${n++})`;
  await writeSave({ ...save, name });
  return name;
}
