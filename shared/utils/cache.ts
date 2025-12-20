// In-memory cache for Lambda execution context
// Cache survives across warm Lambda invocations

interface CacheEntry<T> {
    data: T;
    timestamp: number;
}

class InMemoryCache {
    private cache = new Map<string, CacheEntry<any>>();
    private readonly defaultTTL = 5 * 60 * 1000; // 5 minutes

    /**
     * Get data from cache
     * @param key Cache key
     * @param ttl Time-to-live in milliseconds (default: 5 minutes)
     * @returns Cached data or null if expired/not found
     */
    get<T>(key: string, ttl: number = this.defaultTTL): T | null {
        const entry = this.cache.get(key);

        if (!entry) {
            return null;
        }

        const now = Date.now();
        if (now - entry.timestamp > ttl) {
            // Expired
            this.cache.delete(key);
            return null;
        }

        return entry.data as T;
    }

    /**
     * Set data in cache
     * @param key Cache key
     * @param data Data to cache
     */
    set<T>(key: string, data: T): void {
        this.cache.set(key, {
            data,
            timestamp: Date.now(),
        });
    }

    /**
     * Delete specific cache entry
     * @param key Cache key or pattern
     */
    delete(key: string): void {
        this.cache.delete(key);
    }

    /**
     * Delete all cache entries matching pattern
     * @param pattern String pattern to match
     */
    deletePattern(pattern: string): void {
        const keys = Array.from(this.cache.keys());
        keys.forEach(key => {
            if (key.includes(pattern)) {
                this.cache.delete(key);
            }
        });
    }

    /**
     * Clear all cache
     */
    clear(): void {
        this.cache.clear();
    }

    /**
     * Get cache size
     */
    size(): number {
        return this.cache.size;
    }

    /**
     * Get cache stats
     */
    stats(): { size: number; keys: string[] } {
        return {
            size: this.cache.size,
            keys: Array.from(this.cache.keys()),
        };
    }
}

// Singleton instance
export const cache = new InMemoryCache();

// Cache key generators
export const cacheKeys = {
    user: (userId: string) => `user:${userId}`,
    users: (pattern?: string) => pattern ? `users:${pattern}` : 'users:all',
    workspace: (workspaceId: string) => `workspace:${workspaceId}`,
    userWorkspaces: (userId: string) => `user:${userId}:workspaces`,
    asset: (assetId: string) => `asset:${assetId}`,
};

// Cache invalidation helpers
export const invalidateUserCache = (userId: string) => {
    cache.delete(cacheKeys.user(userId));
    cache.delete(cacheKeys.userWorkspaces(userId));
    cache.deletePattern(`user:${userId}`);
};

export const invalidateWorkspaceCache = (workspaceId: string, userIds?: string[]) => {
    cache.delete(cacheKeys.workspace(workspaceId));
    cache.deletePattern(`workspace:${workspaceId}`);

    // Invalidate user workspace lists if provided
    if (userIds && userIds.length > 0) {
        userIds.forEach(userId => {
            cache.delete(cacheKeys.userWorkspaces(userId));
        });
    }
};

export const invalidateAllUsersCache = () => {
    cache.deletePattern('users:');
};
