import { CHWProfile, Session, DecisionResult, PatientInput } from "@shared/api";

/**
 * IndexedDB Storage Service
 * Enables offline-first functionality with local data persistence
 */
export class StorageService {
  private dbName = "HealthcarePWA";
  private dbVersion = 1;
  private db: IDBDatabase | null = null;

  // Store names
  private stores = {
    chwProfiles: "chwProfiles",
    sessions: "sessions",
    pending: "pendingSessions",
  };

  constructor() {
    this.initDB();
  }

  /**
   * Initialize IndexedDB
   */
  private async initDB(): Promise<void> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.dbVersion);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        this.db = request.result;
        resolve();
      };

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;

        // Create object stores
        if (!db.objectStoreNames.contains(this.stores.chwProfiles)) {
          db.createObjectStore(this.stores.chwProfiles, { keyPath: "id" });
        }

        if (!db.objectStoreNames.contains(this.stores.sessions)) {
          const sessionStore = db.createObjectStore(this.stores.sessions, {
            keyPath: "id",
          });
          sessionStore.createIndex("chwId", "chwId", { unique: false });
          sessionStore.createIndex("timestamp", "timestamp", { unique: false });
        }

        if (!db.objectStoreNames.contains(this.stores.pending)) {
          db.createObjectStore(this.stores.pending, { keyPath: "id" });
        }
      };
    });
  }

  /**
   * Ensure database is initialized
   */
  private async ensureDB(): Promise<IDBDatabase> {
    if (!this.db) {
      await this.initDB();
    }
    return this.db!;
  }

  /**
   * Save CHW profile
   */
  async saveCHWProfile(profile: CHWProfile): Promise<void> {
    const db = await this.ensureDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([this.stores.chwProfiles], "readwrite");
      const store = transaction.objectStore(this.stores.chwProfiles);
      const request = store.put(profile);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve();
    });
  }

  /**
   * Get CHW profile by ID
   */
  async getCHWProfile(id: string): Promise<CHWProfile | undefined> {
    const db = await this.ensureDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([this.stores.chwProfiles], "readonly");
      const store = transaction.objectStore(this.stores.chwProfiles);
      const request = store.get(id);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
  }

  /**
   * Save analysis session
   */
  async saveSession(session: Session): Promise<void> {
    const db = await this.ensureDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([this.stores.sessions], "readwrite");
      const store = transaction.objectStore(this.stores.sessions);
      const request = store.put(session);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve();
    });
  }

  /**
   * Get all sessions for a CHW
   */
  async getSessionsByChwId(chwId: string): Promise<Session[]> {
    const db = await this.ensureDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([this.stores.sessions], "readonly");
      const store = transaction.objectStore(this.stores.sessions);
      const index = store.index("chwId");
      const request = index.getAll(chwId);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
  }

  /**
   * Get all sessions (with optional limit)
   */
  async getAllSessions(limit?: number): Promise<Session[]> {
    const db = await this.ensureDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([this.stores.sessions], "readonly");
      const store = transaction.objectStore(this.stores.sessions);
      const index = store.index("timestamp");
      const request = index.getAll();

      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        let results = request.result.reverse(); // Most recent first
        if (limit) {
          results = results.slice(0, limit);
        }
        resolve(results);
      };
    });
  }

  /**
   * Save pending session (for syncing)
   */
  async savePendingSession(session: Session): Promise<void> {
    const db = await this.ensureDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([this.stores.pending], "readwrite");
      const store = transaction.objectStore(this.stores.pending);
      const request = store.put(session);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve();
    });
  }

  /**
   * Get all pending sessions
   */
  async getPendingSessions(): Promise<Session[]> {
    const db = await this.ensureDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([this.stores.pending], "readonly");
      const store = transaction.objectStore(this.stores.pending);
      const request = store.getAll();

      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
  }

  /**
   * Clear pending sessions after successful sync
   */
  async clearPendingSessions(): Promise<void> {
    const db = await this.ensureDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([this.stores.pending], "readwrite");
      const store = transaction.objectStore(this.stores.pending);
      const request = store.clear();

      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve();
    });
  }

  /**
   * Clear all data (reset app)
   */
  async clearAll(): Promise<void> {
    const db = await this.ensureDB();
    return new Promise((resolve, reject) => {
      const stores = [
        this.stores.chwProfiles,
        this.stores.sessions,
        this.stores.pending,
      ];
      const transaction = db.transaction(stores, "readwrite");

      let completed = 0;

      stores.forEach((storeName) => {
        const store = transaction.objectStore(storeName);
        const request = store.clear();

        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          completed++;
          if (completed === stores.length) {
            resolve();
          }
        };
      });

      transaction.onerror = () => reject(transaction.error);
    });
  }
}

// Export singleton instance
export const storageService = new StorageService();
