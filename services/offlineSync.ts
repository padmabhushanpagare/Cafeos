
import { logger } from '../utils/logger';
import { api } from './api';

const STORAGE_KEY = 'verve_offline_queue';

interface QueuedAction {
    id: string;
    type: 'create_order';
    payload: any;
    timestamp: number;
    retryCount: number;
}

export const offlineSync = {
    getQueue: (): QueuedAction[] => {
        try {
            return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
        } catch {
            return [];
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
        // Trigger a custom event so UI can react immediately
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

        for (const action of queue) {
            try {
                if (action.type === 'create_order') {
                    // We use the special override params to ensure the order keeps its original ID and timestamp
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
                        { id: action.payload.id, timestamp: action.payload.timestamp } // Overrides
                    );
                    logger.success("SYNC", "Order synced successfully", action.payload.id);
                }
                
                // Remove on success
                offlineSync.removeFromQueue(action.id);
                
            } catch (e) {
                console.error("Sync failed for action", action, e);
                // Optional: Increment retryCount or move to 'dead letter' queue if permanent failure
            }
        }
    }
};
