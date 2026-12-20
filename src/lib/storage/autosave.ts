import { openDB, type IDBPDatabase } from 'idb';

export interface StoredDocument {
  xml: string;
  name: string;
  updatedAt: number;
}

const DB_NAME = 'bpm-editor';
const STORE = 'documents';
const KEY = 'current';

let dbPromise: Promise<IDBPDatabase> | undefined;

function getDb(): Promise<IDBPDatabase> {
  dbPromise ??= openDB(DB_NAME, 1, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE);
      }
    }
  });
  return dbPromise;
}

export async function loadDocument(): Promise<StoredDocument | undefined> {
  const db = await getDb();
  return (await db.get(STORE, KEY)) as StoredDocument | undefined;
}

const SNAPSHOT_PREFIX = 'snapshot:';
const MAX_SNAPSHOTS = 8;

export async function saveDocument(document: StoredDocument): Promise<void> {
  const db = await getDb();
  await db.put(STORE, document, KEY);
  await db.put(STORE, document, `${SNAPSHOT_PREFIX}${document.updatedAt}`);

  const keys = (await db.getAllKeys(STORE))
    .filter((key): key is string => typeof key === 'string' && key.startsWith(SNAPSHOT_PREFIX))
    .sort();
  for (const old of keys.slice(0, Math.max(0, keys.length - MAX_SNAPSHOTS))) {
    await db.delete(STORE, old);
  }
}

export interface RecentDocument {
  name: string;
  updatedAt: number;
}

export async function loadRecentDocuments(): Promise<RecentDocument[]> {
  const db = await getDb();
  const values = (await db.getAll(STORE)) as StoredDocument[];
  const seen = new Set<string>();

  return values
    .filter((doc) => doc && typeof doc.name === 'string' && typeof doc.updatedAt === 'number')
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .filter((doc) => {
      if (seen.has(doc.name)) return false;
      seen.add(doc.name);
      return true;
    })
    .slice(0, 5)
    .map(({ name, updatedAt }) => ({ name, updatedAt }));
}

export async function loadSnapshot(name: string): Promise<StoredDocument | undefined> {
  const db = await getDb();
  const values = (await db.getAll(STORE)) as StoredDocument[];
  return values
    .filter((doc) => doc?.name === name && typeof doc.xml === 'string')
    .sort((a, b) => b.updatedAt - a.updatedAt)[0];
}

export async function clearDocument(): Promise<void> {
  const db = await getDb();
  await db.delete(STORE, KEY);
}
export interface StoredSnapshot extends StoredDocument {
  key: string;
}

export async function loadSnapshots(): Promise<StoredSnapshot[]> {
  const db = await getDb();
  const [keys, values] = await Promise.all([db.getAllKeys(STORE), db.getAll(STORE)]);
  return keys
    .map((key, index) => ({ key: String(key), ...(values[index] as StoredDocument) }))
    .filter(
      (doc) =>
        doc.key.startsWith(SNAPSHOT_PREFIX) &&
        typeof doc.name === 'string' &&
        typeof doc.updatedAt === 'number'
    )
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_SNAPSHOTS);
}

export async function loadSnapshotByKey(key: string): Promise<StoredDocument | undefined> {
  const db = await getDb();
  return (await db.get(STORE, key)) as StoredDocument | undefined;
}


export async function renameDocument(oldName: string, newName: string): Promise<void> {
  if (!newName || oldName === newName) return;
  const db = await getDb();
  const [keys, values] = await Promise.all([db.getAllKeys(STORE), db.getAll(STORE)]);

  const transaction = db.transaction(STORE, 'readwrite');
  keys.forEach((key, index) => {
    const doc = values[index] as StoredDocument | undefined;
    if (doc?.name === oldName) {
      transaction.objectStore(STORE).put({ ...doc, name: newName }, key);
    }
  });
  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
}

export async function deleteDocument(name: string): Promise<void> {
  const db = await getDb();
  const [keys, values] = await Promise.all([db.getAllKeys(STORE), db.getAll(STORE)]);

  const transaction = db.transaction(STORE, 'readwrite');
  keys.forEach((key, index) => {
    if ((values[index] as StoredDocument | undefined)?.name === name) {
      transaction.objectStore(STORE).delete(key);
    }
  });
  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
}
