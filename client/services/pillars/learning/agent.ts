/**
 * Pillar 9: Learning/Logging Agent
 * Offline data persistence, sync, and audit trail
 */

import {
  putInStore,
  getFromStore,
  getAllFromStore,
  getAllByIndex,
  deleteFromStore,
  STORES,
} from "../../db/indexedDBService";
import {
  Session,
  AuditLogEntry,
  SyncQueueItem,
  DecisionResult,
  PatientInput,
  DeviceHeuristic,
  GossipPacket,
  HeuristicsState,
  ManualDecisionFeedback,
  RiskLevel,
  TrustStatus,
} from "@shared/api";

const HEURISTICS_STORAGE_KEY = "rhim_heuristics_v1";

function nowIso(): string {
  return new Date().toISOString();
}

function defaultHeuristic(deviceId: string): DeviceHeuristic {
  return {
    deviceId,
    blurPenaltyMultiplier: 1,
    noisePenaltyMultiplier: 1,
    recencyStrictness: 1,
    updatedAt: nowIso(),
  };
}

export class LearningLoggingAgent {
  private loadHeuristicsState(): HeuristicsState {
    try {
      const raw = localStorage.getItem(HEURISTICS_STORAGE_KEY);
      if (!raw) {
        return { byDevice: {} };
      }
      const parsed = JSON.parse(raw) as HeuristicsState;
      if (!parsed || typeof parsed !== "object" || !parsed.byDevice) {
        return { byDevice: {} };
      }
      return parsed;
    } catch {
      return { byDevice: {} };
    }
  }

  private saveHeuristicsState(state: HeuristicsState): void {
    localStorage.setItem(HEURISTICS_STORAGE_KEY, JSON.stringify(state));
  }

  getDeviceHeuristic(deviceId: string): DeviceHeuristic {
    const state = this.loadHeuristicsState();
    return state.byDevice[deviceId] || defaultHeuristic(deviceId);
  }

  async updateDeviceHeuristic(
    deviceId: string,
    patch: Partial<Pick<DeviceHeuristic, "blurPenaltyMultiplier" | "noisePenaltyMultiplier" | "recencyStrictness">>,
    reason: string,
  ): Promise<DeviceHeuristic> {
    const state = this.loadHeuristicsState();
    const current = state.byDevice[deviceId] || defaultHeuristic(deviceId);

    const next: DeviceHeuristic = {
      ...current,
      ...patch,
      blurPenaltyMultiplier: Math.max(0.7, Math.min(1.5, patch.blurPenaltyMultiplier ?? current.blurPenaltyMultiplier)),
      noisePenaltyMultiplier: Math.max(0.7, Math.min(1.5, patch.noisePenaltyMultiplier ?? current.noisePenaltyMultiplier)),
      recencyStrictness: Math.max(0.7, Math.min(1.5, patch.recencyStrictness ?? current.recencyStrictness)),
      updatedAt: nowIso(),
    };

    state.byDevice[deviceId] = next;
    this.saveHeuristicsState(state);

    await this.logAction("heuristic_updated", { deviceId, patch: next, reason }, "heuristics");
    await this.queueForSync("heuristics", "heuristic_updated", { deviceId, patch: next, reason });

    return next;
  }

  async recordDecisionFeedback(
    feedback: Omit<ManualDecisionFeedback, "timestamp">,
  ): Promise<ManualDecisionFeedback> {
    const entry: ManualDecisionFeedback = {
      ...feedback,
      timestamp: nowIso(),
    };

    await this.logAction("decision_feedback", entry, feedback.sessionId);
    await this.queueForSync(feedback.sessionId, "decision_feedback", entry);

    return entry;
  }

  async buildGossipPacket(chwId: string, maxEntries: number = 50): Promise<GossipPacket> {
    const logs = await getAllFromStore<AuditLogEntry>(STORES.AUDIT_LOGS);
    const overrides = logs
      .filter((log) => log.action === "decision_feedback")
      .slice(-maxEntries)
      .map((log) => log.data as ManualDecisionFeedback)
      .filter((item) => item && typeof item === "object")
      .map((item) => ({ ...item, chwId: item.chwId || chwId }));

    return {
      packetId: `gossip_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
      chwId,
      createdAt: nowIso(),
      overrides,
      heuristics: this.loadHeuristicsState(),
    };
  }

  async applyGossipPacket(packet: GossipPacket): Promise<void> {
    const localState = this.loadHeuristicsState();

    Object.entries(packet.heuristics.byDevice || {}).forEach(([deviceId, incoming]) => {
      const local = localState.byDevice[deviceId];
      if (!local) {
        localState.byDevice[deviceId] = incoming;
        return;
      }

      const incomingTs = new Date(incoming.updatedAt).getTime();
      const localTs = new Date(local.updatedAt).getTime();
      if (incomingTs >= localTs) {
        localState.byDevice[deviceId] = incoming;
      }
    });

    this.saveHeuristicsState(localState);

    for (const feedback of packet.overrides || []) {
      await this.logAction("decision_feedback_gossip", feedback, feedback.sessionId);
    }

    await this.logAction(
      "gossip_packet_applied",
      { packetId: packet.packetId, createdAt: packet.createdAt, chwId: packet.chwId, entries: packet.overrides.length },
      "gossip",
    );
  }
  /**
   * Log an action to audit trail
   */
  async logAction(
    action: string,
    data: Record<string, any>,
    sessionId?: string
  ): Promise<void> {
    const logEntry: AuditLogEntry = {
      id: `log_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      sessionId: sessionId || "unknown",
      timestamp: new Date().toISOString(),
      action,
      data,
      syncStatus: "pending",
    };

    await putInStore(STORES.AUDIT_LOGS, logEntry);
  }

  /**
   * Queue item for sync when online
   */
  async queueForSync(
    sessionId: string,
    action: string,
    payload: any
  ): Promise<string> {
    const id = `sync_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    const queueItem: SyncQueueItem = {
      id,
      sessionId,
      action,
      payload,
      retries: 0,
      nextRetryAt: new Date().toISOString(),
      status: "pending",
    };

    await putInStore(STORES.SYNC_QUEUE, queueItem);
    return id;
  }

  /**
   * Get all pending sync items
   */
  async getPendingSync(): Promise<SyncQueueItem[]> {
    const allItems = await getAllFromStore<SyncQueueItem>(STORES.SYNC_QUEUE);
    return allItems.filter((item) => item.status === "pending");
  }

  /**
   * Mark sync item as synced
   */
  async markAsSynced(syncId: string): Promise<void> {
    const item = await getFromStore<SyncQueueItem>(STORES.SYNC_QUEUE, syncId);
    if (item) {
      item.status = "synced";
      await putInStore(STORES.SYNC_QUEUE, item);
    }
  }

  /**
   * Mark sync item as failed
   */
  async markAsFailed(syncId: string, retries: number): Promise<void> {
    const item = await getFromStore<SyncQueueItem>(STORES.SYNC_QUEUE, syncId);
    if (item) {
      item.retries = retries;
      item.status = "failed";
      item.nextRetryAt = new Date(
        Date.now() + Math.pow(2, retries) * 1000
      ).toISOString();
      await putInStore(STORES.SYNC_QUEUE, item);
    }
  }

  /**
   * Save a session locally
   */
  async saveSession(
    patientId: string,
    chwId: string,
    input: PatientInput,
    result: DecisionResult
  ): Promise<string> {
    const sessionId = `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    const session: Session = {
      id: sessionId,
      patientId,
      chwId,
      timestamp: new Date().toISOString(),
      input,
      result,
      status: "pending_sync",
    };

    await putInStore(STORES.SESSIONS, session);
    await this.logAction("session_created", { sessionId, patientId }, sessionId);
    await this.queueForSync(sessionId, "create_session", session);

    return sessionId;
  }

  /**
   * Get all sessions for a patient
   */
  async getSessionsByPatient(patientId: string): Promise<Session[]> {
    return getAllByIndex<Session>(
      STORES.SESSIONS,
      "patientId",
      patientId
    );
  }

  /**
   * Get all sessions for a CHW
   */
  async getSessionsByChw(chwId: string): Promise<Session[]> {
    return getAllByIndex<Session>(STORES.SESSIONS, "chwId", chwId);
  }

  /**
   * Generate local statistics for learning/analytics
   */
  async getStatistics(): Promise<{
    totalSessions: number;
    totalPatients: number;
    avgConfidence: number;
    riskDistribution: Record<string, number>;
  }> {
    const sessions = await getAllFromStore<Session>(STORES.SESSIONS);

    const riskCounts = { Low: 0, Medium: 0, High: 0 };
    let totalConfidence = 0;

    sessions.forEach((session) => {
      riskCounts[session.result.finalRiskLevel]++;
      totalConfidence += session.result.confidenceScore;
    });

    return {
      totalSessions: sessions.length,
      totalPatients: new Set(sessions.map((s) => s.patientId)).size,
      avgConfidence:
        sessions.length > 0 ? totalConfidence / sessions.length : 0,
      riskDistribution: riskCounts,
    };
  }

  /**
   * Get audit log for a session
   */
  async getSessionAuditLog(sessionId: string): Promise<AuditLogEntry[]> {
    return getAllByIndex<AuditLogEntry>(
      STORES.AUDIT_LOGS,
      "sessionId",
      sessionId
    );
  }

  /**
   * Clean up old sessions (optional)
   */
  async deleteOldSessions(daysOld: number = 90): Promise<number> {
    const sessions = await getAllFromStore<Session>(STORES.SESSIONS);
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysOld);

    let deletedCount = 0;
    for (const session of sessions) {
      const sessionDate = new Date(session.timestamp);
      if (sessionDate < cutoffDate) {
        await deleteFromStore(STORES.SESSIONS, session.id);
        deletedCount++;
      }
    }

    return deletedCount;
  }

  deriveHeuristicPatchFromSafety(
    deviceId: string,
    trustStatus: TrustStatus | undefined,
    clarityMultiplier: number | undefined,
    finalRiskLevel: RiskLevel,
    recommendedRiskLevel: RiskLevel,
  ): Partial<Pick<DeviceHeuristic, "blurPenaltyMultiplier" | "noisePenaltyMultiplier" | "recencyStrictness">> {
    const heuristic = this.getDeviceHeuristic(deviceId);
    let blur = heuristic.blurPenaltyMultiplier;
    let noise = heuristic.noisePenaltyMultiplier;
    let recency = heuristic.recencyStrictness;

    if (typeof clarityMultiplier === "number" && clarityMultiplier < 0.9) {
      blur = Math.min(1.5, blur + 0.05);
      noise = Math.min(1.5, noise + 0.05);
    }

    if (trustStatus === "UNRELIABLE") {
      recency = Math.min(1.5, recency + 0.05);
    }

    if (finalRiskLevel !== recommendedRiskLevel) {
      recency = Math.min(1.5, recency + 0.03);
    }

    return {
      blurPenaltyMultiplier: Number(blur.toFixed(2)),
      noisePenaltyMultiplier: Number(noise.toFixed(2)),
      recencyStrictness: Number(recency.toFixed(2)),
    };
  }
}

export const learningLoggingAgent = new LearningLoggingAgent();
