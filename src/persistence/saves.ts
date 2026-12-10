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
