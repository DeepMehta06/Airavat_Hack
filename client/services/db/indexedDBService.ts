/**
 * IndexedDB Schema & Storage Service
 * Frontend offline-first local persistence
 */

import { Patient, Session, CHWProfile, AuditLogEntry, SyncQueueItem } from "@shared/api";

const DB_NAME = "HealthcareMesh";
const DB_VERSION = 1;

// Object store names
const STORES = {
  CHW_PROFILES: "chw_profiles",
  PATIENTS: "patients",
  SESSIONS: "sessions",
  MATERNAL_CASES: "maternal_cases",
  TB_ADHERENCE: "tb_adherence",
  PESTICIDE_CASES: "pesticide_cases",
  AUDIT_LOGS: "audit_logs",
  SYNC_QUEUE: "sync_queue",
  CHAT_HISTORY: "chat_history",
};

let db: IDBDatabase | null = null;

/**
 * Initialize IndexedDB
 */
export async function initializeIndexedDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => {
      console.error("IndexedDB error:", request.error);
      reject(request.error);
    };

    request.onsuccess = () => {
      db = request.result;
      console.log("IndexedDB initialized successfully");
      resolve(db);
    };

    request.onupgradeneeded = (event) => {
      const database = (event.target as IDBOpenDBRequest).result;
      createObjectStores(database);
    };
  });
}

/**
 * Create object stores
 */
function createObjectStores(database: IDBDatabase): void {
  // CHW Profiles
  if (!database.objectStoreNames.contains(STORES.CHW_PROFILES)) {
    database.createObjectStore(STORES.CHW_PROFILES, { keyPath: "id" });
  }

  // Patients
  if (!database.objectStoreNames.contains(STORES.PATIENTS)) {
    const patientStore = database.createObjectStore(STORES.PATIENTS, {
      keyPath: "id",
    });
    patientStore.createIndex("chwId", "chwId", { unique: false });
  }

  // Sessions
  if (!database.objectStoreNames.contains(STORES.SESSIONS)) {
    const sessionStore = database.createObjectStore(STORES.SESSIONS, {
      keyPath: "id",
    });
    sessionStore.createIndex("patientId", "patientId", { unique: false });
    sessionStore.createIndex("chwId", "chwId", { unique: false });
    sessionStore.createIndex("timestamp", "timestamp", { unique: false });
  }

  // Maternal Cases
  if (!database.objectStoreNames.contains(STORES.MATERNAL_CASES)) {
    const maternalStore = database.createObjectStore(STORES.MATERNAL_CASES, {
      keyPath: "id",
    });
    maternalStore.createIndex("patientId", "patientId", { unique: false });
    maternalStore.createIndex("sessionId", "sessionId", { unique: false });
  }

  // TB Adherence
  if (!database.objectStoreNames.contains(STORES.TB_ADHERENCE)) {
    const tbStore = database.createObjectStore(STORES.TB_ADHERENCE, {
      keyPath: "id",
    });
    tbStore.createIndex("patientId", "patientId", { unique: false });
    tbStore.createIndex("sessionId", "sessionId", { unique: false });
  }

  // Pesticide Cases
  if (!database.objectStoreNames.contains(STORES.PESTICIDE_CASES)) {
    const pesticideStore = database.createObjectStore(STORES.PESTICIDE_CASES, {
      keyPath: "id",
    });
    pesticideStore.createIndex("patientId", "patientId", { unique: false });
    pesticideStore.createIndex("sessionId", "sessionId", { unique: false });
  }

  // Audit Logs
  if (!database.objectStoreNames.contains(STORES.AUDIT_LOGS)) {
    const auditStore = database.createObjectStore(STORES.AUDIT_LOGS, {
      keyPath: "id",
    });
    auditStore.createIndex("sessionId", "sessionId", { unique: false });
    auditStore.createIndex("timestamp", "timestamp", { unique: false });
  }

  // Sync Queue
  if (!database.objectStoreNames.contains(STORES.SYNC_QUEUE)) {
    const syncStore = database.createObjectStore(STORES.SYNC_QUEUE, {
      keyPath: "id",
    });
    syncStore.createIndex("status", "status", { unique: false });
    syncStore.createIndex("sessionId", "sessionId", { unique: false });
  }

  // Chat History
  if (!database.objectStoreNames.contains(STORES.CHAT_HISTORY)) {
    const chatStore = database.createObjectStore(STORES.CHAT_HISTORY, {
      keyPath: "id",
    });
    chatStore.createIndex("sessionId", "sessionId", { unique: false });
    chatStore.createIndex("timestamp", "timestamp", { unique: false });
  }

  console.log("IndexedDB object stores created");
}

/**
 * Ensure database is initialized
 */
export async function ensureDB(): Promise<IDBDatabase> {
  if (!db) {
    db = await initializeIndexedDB();
  }
  return db;
}

/**
 * Generic get operation
 */
export async function getFromStore<T>(
  storeName: string,
  key: string | number
): Promise<T | undefined> {
  const database = await ensureDB();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction([storeName], "readonly");
    const store = transaction.objectStore(storeName);
    const request = store.get(key);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

/**
 * Generic put operation
 */
export async function putInStore<T>(
  storeName: string,
  value: T
): Promise<void> {
  const database = await ensureDB();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction([storeName], "readwrite");
    const store = transaction.objectStore(storeName);
    const request = store.put(value);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve();
  });
}

/**
 * Generic getAll operation
 */
export async function getAllFromStore<T>(storeName: string): Promise<T[]> {
  const database = await ensureDB();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction([storeName], "readonly");
    const store = transaction.objectStore(storeName);
    const request = store.getAll();

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

/**
 * Get all by index
 */
export async function getAllByIndex<T>(
  storeName: string,
  indexName: string,
  value: any
): Promise<T[]> {
  const database = await ensureDB();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction([storeName], "readonly");
    const store = transaction.objectStore(storeName);
    const index = store.index(indexName);
    const request = index.getAll(value);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

/**
 * Delete from store
 */
export async function deleteFromStore(
  storeName: string,
  key: string | number
): Promise<void> {
  const database = await ensureDB();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction([storeName], "readwrite");
    const store = transaction.objectStore(storeName);
    const request = store.delete(key);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve();
  });
}

/**
 * Clear entire store
 */
export async function clearStore(storeName: string): Promise<void> {
  const database = await ensureDB();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction([storeName], "readwrite");
    const store = transaction.objectStore(storeName);
    const request = store.clear();

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve();
  });
}

export { STORES };
