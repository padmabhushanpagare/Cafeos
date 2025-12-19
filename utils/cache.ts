
export interface CacheItem<T> {
    value: T;
    expiry: number;
}

export const Cache = {
    set: <T>(key: string, value: T, ttlSeconds: number = 300): void => {
        try {
            const item: CacheItem<T> = {
                value,
                expiry: Date.now() + (ttlSeconds * 1000),
            };
            sessionStorage.setItem(`verve_cache_${key}`, JSON.stringify(item));
        } catch (e) {
            console.warn("Cache write failed", e);
        }
    },

    get: <T>(key: string): T | null => {
        try {
            const str = sessionStorage.getItem(`verve_cache_${key}`);
            if (!str) return null;
            
            const item: CacheItem<T> = JSON.parse(str);
            if (Date.now() > item.expiry) {
                sessionStorage.removeItem(`verve_cache_${key}`);
                return null;
            }
            return item.value;
        } catch (e) {
            return null;
        }
    },

    remove: (key: string): void => {
        sessionStorage.removeItem(`verve_cache_${key}`);
    },
    
    // Invalidate keys starting with prefix
    invalidate: (prefix: string) => {
        Object.keys(sessionStorage).forEach(key => {
            if (key.startsWith(`verve_cache_${prefix}`)) {
                sessionStorage.removeItem(key);
            }
        });
    },

    clear: () => {
        Object.keys(sessionStorage).forEach(key => {
            if (key.startsWith('verve_cache_')) {
                sessionStorage.removeItem(key);
            }
        });
    }
};
