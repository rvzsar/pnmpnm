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

export async function saveDocument(document: StoredDocument): Promise<void> {
  const db = await getDb();
  await db.put(STORE, document, KEY);
}

export async function clearDocument(): Promise<void> {
  const db = await getDb();
  await db.delete(STORE, KEY);
}