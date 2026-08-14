import { logger } from '../utils/logger.ts';
import { api } from './api.ts';

const STORAGE_KEY = 'verve_offline_queue';
const FAILED_STORAGE_KEY = 'verve_failed_queue';
const MAX_RETRIES = 3;

interface QueuedAction {
    id: string;
    type: 'create_order';
    payload: any;
    timestamp: number;
    retryCount: number;
    lastError?: string;
}

export const offlineSync = {
    getQueue: (): QueuedAction[] => {
        try {
            return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
        } catch {
            return [];
        }
    },
    
    getFailedQueue: (): QueuedAction[] => {
        try {
            return JSON.parse(localStorage.getItem(FAILED_STORAGE_KEY) || '[]');
        } catch {
            return [];
        }
    },

    clearFailedQueue: () => {
        localStorage.removeItem(FAILED_STORAGE_KEY);
        window.dispatchEvent(new Event('verve-sync-update'));
    },

    removeFailedAction: (id: string) => {
        const queue = offlineSync.getFailedQueue();
        const newQueue = queue.filter(a => a.id !== id);
        localStorage.setItem(FAILED_STORAGE_KEY, JSON.stringify(newQueue));
        window.dispatchEvent(new Event('verve-sync-update'));
    },

    retryFailedAction: (id: string) => {
        const queue = offlineSync.getFailedQueue();
        const action = queue.find(a => a.id === id);
        if (action) {
            action.retryCount = 0; // Reset retry count
            action.lastError = undefined;
            // Add back to active queue
            const activeQueue = offlineSync.getQueue();
            activeQueue.push(action);
            localStorage.setItem(STORAGE_KEY, JSON.stringify(activeQueue));
            // Remove from failed queue
            offlineSync.removeFailedAction(id);
        }
    },

    addToQueue: (type: 'create_order', payload: any) => {
        const queue = offlineSync.getQueue();
        const action: QueuedAction = {
            id: Math.random().toString(36).substr(2, 9),
            type,
            payload,
            timestamp: Date.now(),
            retryCount: 0
        };
        queue.push(action);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(queue));
        logger.warn("OFFLINE", `Action queued: ${type}`, action);
        window.dispatchEvent(new Event('verve-sync-update'));
    },

    removeFromQueue: (id: string) => {
        const queue = offlineSync.getQueue();
        const newQueue = queue.filter(a => a.id !== id);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(newQueue));
        window.dispatchEvent(new Event('verve-sync-update'));
    },

    processQueue: async () => {
        if (!navigator.onLine) return;
        
        const queue = offlineSync.getQueue();
        if (queue.length === 0) return;
        
        logger.info("SYNC", `Processing ${queue.length} offline actions...`);
        
        // We rebuild the queue to handle successes and retries atomically
        const remainingQueue: QueuedAction[] = [];
        let hasChanges = false;

        for (const action of queue) {
            try {
                if (action.type === 'create_order') {
                    await api.createOrder(
                        action.payload.tenantId,
                        action.payload.items,
                        action.payload.customerName,
                        action.payload.paymentMethod,
                        action.payload.orderType,
                        action.payload.tableId,
                        action.payload.customerId,
                        action.payload.orderSource,
                        action.payload.tendered,
                        action.payload.change,
                        action.payload.discount,
                        action.payload.shiftId,
                        { id: action.payload.id, timestamp: action.payload.timestamp }
                    );
                    logger.success("SYNC", "Order synced successfully", action.payload.id);
                    hasChanges = true; // Item processed and removed (not added to remaining)
                }
            } catch (e: any) {
                console.error("Sync failed for action", action.id, e);
                
                // Poison Pill Protection
                action.retryCount = (action.retryCount || 0) + 1;
                action.lastError = e?.message || "Unknown error";
                
                if (action.retryCount <= MAX_RETRIES) {
                    remainingQueue.push(action); // Keep for retry
                } else {
                    logger.error("SYNC", `Moving Poison Pill Action ${action.id} to Dead Letter Queue after ${MAX_RETRIES} attempts.`);
                    const failedQueue = offlineSync.getFailedQueue();
                    failedQueue.push(action);
                    localStorage.setItem(FAILED_STORAGE_KEY, JSON.stringify(failedQueue));
                }
                hasChanges = true; // Queue structure changed (retry count updated or item dropped)
            }
        }

        if (hasChanges) {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(remainingQueue));
            window.dispatchEvent(new Event('verve-sync-update'));
        }
    }
};