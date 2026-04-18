import { openDB, DBSchema, IDBPDatabase } from 'idb';
import type { Patient, ChatSession, ChatMessage } from '../types';

interface RHIMSchema extends DBSchema {
  patients:       { key: string; value: Patient; indexes: { 'by-worker': string } };
  chat_sessions:  { key: string; value: ChatSession; indexes: { 'by-patient': string } };
  chat_messages:  { key: string; value: ChatMessage; indexes: { 'by-session': string } };
  patient_drafts: { key: string; value: Partial<Patient> & { id: string } };
  sync_queue:     { key: string; value: { id: string; op: string; table: string; recordId: string; payload: unknown; ts: number } };
}

let _db: IDBPDatabase<RHIMSchema>;

export async function getDB() {
  if (_db) return _db;
  _db = await openDB<RHIMSchema>('rhim_v1', 1, {
    upgrade(db) {
      const p = db.createObjectStore('patients', { keyPath: 'id' });
      p.createIndex('by-worker', 'ashaWorkerId');

      const cs = db.createObjectStore('chat_sessions', { keyPath: 'id' });
      cs.createIndex('by-patient', 'patientId');

      const cm = db.createObjectStore('chat_messages', { keyPath: 'id' });
      cm.createIndex('by-session', 'sessionId');

      db.createObjectStore('patient_drafts', { keyPath: 'id' });
      db.createObjectStore('sync_queue', { keyPath: 'id' });
    }
  });
  return _db;
}

export async function savePatientOffline(patient: Patient) {
  const db = await getDB();
  await db.put('patients', patient);
  await db.put('sync_queue', {
    id: crypto.randomUUID(),
    op: 'UPSERT',
    table: 'patients',
    recordId: patient.id,
    payload: patient,
    ts: Date.now()
  });
}

export async function getPatientsByWorker(workerId: string): Promise<Patient[]> {
  const db = await getDB();
  return db.getAllFromIndex('patients', 'by-worker', workerId);
}

export async function getPatientById(id: string): Promise<Patient | undefined> {
  const db = await getDB();
  return db.get('patients', id);
}

export async function clearPatientsByWorker(workerId: string): Promise<number> {
  const db = await getDB();
  const patients = await db.getAllFromIndex('patients', 'by-worker', workerId);

  if (patients.length === 0) {
    return 0;
  }

  const tx = db.transaction(['patients', 'sync_queue'], 'readwrite');

  for (const patient of patients) {
    await tx.objectStore('patients').delete(patient.id);
  }

  await tx.done;
  return patients.length;
}

export async function getSessionsByPatient(patientId: string): Promise<ChatSession[]> {
  const db = await getDB();
  return db.getAllFromIndex('chat_sessions', 'by-patient', patientId);
}

export async function getMessagesBySession(sessionId: string): Promise<ChatMessage[]> {
  const db = await getDB();
  return db.getAllFromIndex('chat_messages', 'by-session', sessionId);
}

export async function saveDraft(draft: Partial<Patient> & { id: string }) {
  const db = await getDB();
  await db.put('patient_drafts', draft);
}

export async function getDraft(id: string): Promise<(Partial<Patient> & { id: string }) | undefined> {
  const db = await getDB();
  return db.get('patient_drafts', id);
}

export async function deleteDraft(id: string) {
  const db = await getDB();
  await db.delete('patient_drafts', id);
}

export async function drainSyncQueue(apiBaseUrl: string) {
  const db = await getDB();
  const queue = await db.getAll('sync_queue');
  for (const item of queue) {
    try {
      await fetch(`${apiBaseUrl}/api/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item)
      });
      await db.delete('sync_queue', item.id);
    } catch { break; }
  }
}
