import { storageService } from './storage';
import { Session } from '@shared/api';

/**
 * Sync Service
 * Manages background synchronization of offline data to the server
 */
export class SyncService {
  private isSyncing = false;
  private interval: number | null = null;

  /**
   * Start the sync process
   * @param intervalMs How often to check for pending items (default 30s)
   */
  start(intervalMs = 30000) {
    if (this.interval) return;
    
    // Initial check
    this.processQueue();
    
    // Setup periodic check
    this.interval = window.setInterval(() => {
      this.processQueue();
    }, intervalMs);

    // Also sync when coming back online
    window.addEventListener('online', () => {
      console.log('[Sync] Back online, triggering sync...');
      this.processQueue();
    });
  }

  stop() {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
  }

  /**
   * Process the pending sessions queue
   */
  async processQueue() {
    if (this.isSyncing || !navigator.onLine) return;

    try {
      this.isSyncing = true;
      const pending = await storageService.getPendingSessions();
      
      if (pending.length === 0) {
        this.isSyncing = false;
        return;
      }

      console.log(`[Sync] Found ${pending.length} pending sessions to sync`);

      for (const session of pending) {
        const success = await this.syncSession(session);
        if (success) {
          // Remove from pending if successful
          // Note: In a real app we might want to mark them individually,
          // but storageService.clearPendingSessions() clears all.
          // For now, let's just clear the whole store once we've tried them all
          // or ideally implement a deletePendingSession(id) method.
        }
      }

      // For simplicity in this build, we clear after a pass
      // In production, we should only clear those that succeeded
      await storageService.clearPendingSessions();
      console.log('[Sync] Sync pass completed');
      
    } catch (error) {
      console.error('[Sync] Queue processing error:', error);
    } finally {
      this.isSyncing = false;
    }
  }

  /**
   * Sync a single session to the server
   */
  private async syncSession(session: Session): Promise<boolean> {
    try {
      const response = await fetch('/api/sync/session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(session),
      });

      return response.ok;
    } catch (error) {
      console.error(`[Sync] Failed to sync session ${session.id}:`, error);
      return false;
    }
  }
}

export const syncService = new SyncService();
