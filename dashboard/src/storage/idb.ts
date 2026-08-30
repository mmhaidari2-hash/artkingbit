import { mergeRecords } from './codec';
import type { ManualRecord } from './types';

const DB_NAME = 'artkingbit';
const DB_VERSION = 1;
const STORE = 'manual_records';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'id' });
        store.createIndex('updatedAt', 'updatedAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

function requestToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB request failed'));
  });
}

function waitForTransaction(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
  });
}

export async function listManualRecords(): Promise<ManualRecord[]> {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE, 'readonly');
    const rows = await requestToPromise(tx.objectStore(STORE).getAll());
    return (rows as ManualRecord[]).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } finally {
    db.close();
  }
}

export async function putManualRecord(record: ManualRecord): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(record);
    await waitForTransaction(tx);
  } finally {
    db.close();
  }
}

export async function deleteManualRecord(id: string): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(id);
    await waitForTransaction(tx);
  } finally {
    db.close();
  }
}

export async function replaceManualRecords(records: ManualRecord[]): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    await requestToPromise(store.clear());
    for (const record of records) {
      store.put(record);
    }
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('IndexedDB replace failed'));
      tx.onabort = () => reject(tx.error || new Error('IndexedDB replace aborted'));
    });
  } finally {
    db.close();
  }
}

export async function upsertManualRecords(records: ManualRecord[]): Promise<ManualRecord[]> {
  const existing = await listManualRecords();
  const merged = mergeRecords(existing, records);
  await replaceManualRecords(merged);
  return merged;
}
