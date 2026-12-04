// Saved scores in this browser's IndexedDB. Nothing is sent anywhere. Every read is validated (core/library).
import { parseSaved, type SavedScore } from "../core/library";

const DB = "rubatone", STORE = "scores";

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE, { keyPath: "key" }); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((res, rej) => {
    const req = run(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
}

/** All saved scores, newest first. Storage that is blocked or broken gives an empty list, never an error. */
export async function listSaved(): Promise<SavedScore[]> {
  try {
    const all = await tx<unknown[]>("readonly", (s) => s.getAll());
    return all.map(parseSaved).filter((x): x is SavedScore => x !== null).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  } catch { return []; }
}
export async function getSaved(key: string): Promise<SavedScore | null> {
  try { return parseSaved(await tx<unknown>("readonly", (s) => s.get(key))); } catch { return null; }
}
export async function putSaved(e: SavedScore): Promise<void> {
  try { await tx("readwrite", (s) => s.put(e)); } catch { /* storage full or blocked: the score still works for this visit */ }
}
export async function deleteSaved(key: string): Promise<void> {
  try { await tx("readwrite", (s) => s.delete(key)); } catch { /* ignore */ }
}
