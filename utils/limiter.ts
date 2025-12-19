
/**
 * Simple debounce function to delay execution
 */
export function debounce<T extends (...args: any[]) => void>(func: T, wait: number): (...args: Parameters<T>) => void {
    let timeout: ReturnType<typeof setTimeout> | null = null;
    return (...args: Parameters<T>) => {
        if (timeout) clearTimeout(timeout);
        timeout = setTimeout(() => func(...args), wait);
    };
}

/**
 * Throttle function to limit execution frequency
 */
export function throttle<T extends (...args: any[]) => void>(func: T, limit: number): (...args: Parameters<T>) => void {
    let inThrottle: boolean;
    return (...args: Parameters<T>) => {
        if (!inThrottle) {
            func(...args);
            inThrottle = true;
            setTimeout(() => {
                inThrottle = false;
            }, limit);
        }
    };
}

/**
 * Async Action Limiter to prevent double-submissions
 */
export class ActionLimiter {
    private locks: Set<string> = new Set();

    async execute<T>(key: string, action: () => Promise<T>): Promise<T> {
        if (this.locks.has(key)) {
            throw new Error(`Action ${key} is already in progress.`);
        }
        
        this.locks.add(key);
        try {
            return await action();
        } finally {
            this.locks.delete(key);
        }
    }

    isLocked(key: string): boolean {
        return this.locks.has(key);
    }
}

export const globalLimiter = new ActionLimiter();