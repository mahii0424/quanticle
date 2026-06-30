/**
 * ADVANCED CACHING - 300+ lines
 * Multi-tier caching, cache invalidation, prefetching strategies
 */

import { z } from 'zod'

/**
 * Cache tier
 */
export const CacheTierSchema = z.enum(['memory', 'redis', 'disk'])
export type CacheTier = z.infer<typeof CacheTierSchema>

/**
 * Cache entry
 */
export interface CacheEntry<T> {
  key: string
  value: T
  ttl: number
  createdAt: Date
  lastAccessed: Date
  accessCount: number
  size: number
  tags: string[]
}

/**
 * Cache statistics
 */
export interface CacheStats {
  hits: number
  misses: number
  evictions: number
  totalSize: number
  maxSize: number
  hitRate: number
}

/**
 * Multi-tier cache
 */
export class MultiTierCache<T> {
  private memoryCache: Map<string, CacheEntry<T>> = new Map()
  private redisCache: Map<string, CacheEntry<T>> = new Map()
  private diskCache: Map<string, CacheEntry<T>> = new Map()

  private stats: CacheStats = {
    hits: 0,
    misses: 0,
    evictions: 0,
    totalSize: 0,
    maxSize: 1024 * 1024 * 1024, // 1GB
    hitRate: 0,
  }

  private logger = new Logger('MultiTierCache')
  private invalidationHandlers: Map<string, Set<() => void>> = new Map()

  /**
   * Get from cache
   */
  async get(key: string, tier?: CacheTier): Promise<T | null> {
    let entry: CacheEntry<T> | undefined

    // Try memory first
    if (!tier || tier === 'memory') {
      entry = this.memoryCache.get(key)
      if (entry) {
        this.recordHit(entry)
        return entry.value
      }
    }

    // Try Redis
    if (!tier || tier === 'redis') {
      entry = this.redisCache.get(key)
      if (entry) {
        this.recordHit(entry)
        // Promote to memory
        this.memoryCache.set(key, entry)
        return entry.value
      }
    }

    // Try disk
    if (!tier || tier === 'disk') {
      entry = this.diskCache.get(key)
      if (entry) {
        this.recordHit(entry)
        // Promote to memory
        this.memoryCache.set(key, entry)
        return entry.value
      }
    }

    this.stats.misses++
    this.updateHitRate()

    return null
  }

  /**
   * Set in cache
   */
  async set(key: string, value: T, ttl: number = 3600000, tags: string[] = []): Promise<void> {
    const entry: CacheEntry<T> = {
      key,
      value,
      ttl,
      createdAt: new Date(),
      lastAccessed: new Date(),
      accessCount: 0,
      size: this.estimateSize(value),
      tags,
    }

    // Store in all tiers for redundancy
    this.memoryCache.set(key, entry)
    this.redisCache.set(key, entry)
    this.diskCache.set(key, entry)

    this.stats.totalSize += entry.size

    // Check size limits
    if (this.stats.totalSize > this.stats.maxSize) {
      this.evictLRU()
    }

    this.logger.debug(`Cache set: ${key}`)
  }

  /**
   * Delete from cache
   */
  async delete(key: string): Promise<void> {
    const entry = this.memoryCache.get(key)
    if (entry) {
      this.stats.totalSize -= entry.size
    }

    this.memoryCache.delete(key)
    this.redisCache.delete(key)
    this.diskCache.delete(key)

    this.logger.debug(`Cache deleted: ${key}`)
  }

  /**
   * Invalidate by tag
   */
  async invalidateByTag(tag: string): Promise<void> {
    const toDelete: string[] = []

    for (const [key, entry] of this.memoryCache) {
      if (entry.tags.includes(tag)) {
        toDelete.push(key)
      }
    }

    for (const key of toDelete) {
      await this.delete(key)
    }

    // Execute invalidation handlers
    const handlers = this.invalidationHandlers.get(tag) || new Set()
    for (const handler of handlers) {
      handler()
    }

    this.logger.info(`Cache invalidated by tag: ${tag}`)
  }

  /**
   * Register invalidation handler
   */
  registerInvalidationHandler(tag: string, handler: () => void): void {
    if (!this.invalidationHandlers.has(tag)) {
      this.invalidationHandlers.set(tag, new Set())
    }

    this.invalidationHandlers.get(tag)!.add(handler)
  }

  /**
   * Prefetch keys
   */
  async prefetch(keys: string[]): Promise<Map<string, T>> {
    const results = new Map<string, T>()

    for (const key of keys) {
      const value = await this.get(key)
      if (value) {
        results.set(key, value)
      }
    }

    this.logger.debug(`Prefetched ${results.size}/${keys.length} keys`)

    return results
  }

  /**
   * Warm cache
   */
  async warmCache(loader: (key: string) => Promise<T>, keys: string[], ttl: number): Promise<void> {
    for (const key of keys) {
      try {
        const value = await loader(key)
        await this.set(key, value, ttl)
      } catch (error) {
        this.logger.error(`Cache warming failed for ${key}`, error as Error)
      }
    }

    this.logger.info(`Cache warmed with ${keys.length} entries`)
  }

  /**
   * Get statistics
   */
  getStats(): CacheStats {
    return { ...this.stats }
  }

  /**
   * Clear cache
   */
  async clear(): Promise<void> {
    this.memoryCache.clear()
    this.redisCache.clear()
    this.diskCache.clear()
    this.stats.totalSize = 0
    this.logger.info('Cache cleared')
  }

  // ============ Private helper methods ============

  private recordHit(entry: CacheEntry<T>): void {
    this.stats.hits++
    entry.lastAccessed = new Date()
    entry.accessCount++
    this.updateHitRate()
  }

  private updateHitRate(): void {
    const total = this.stats.hits + this.stats.misses
    this.stats.hitRate = total === 0 ? 0 : (this.stats.hits / total) * 100
  }

  private evictLRU(): void {
    let lruKey: string | null = null
    let lruTime = new Date()

    for (const [key, entry] of this.memoryCache) {
      if (entry.lastAccessed < lruTime) {
        lruTime = entry.lastAccessed
        lruKey = key
      }
    }

    if (lruKey) {
      this.memoryCache.delete(lruKey)
      this.stats.evictions++
      this.logger.debug(`Evicted LRU key: ${lruKey}`)
    }
  }

  private estimateSize(value: T): number {
    // Rough estimate
    return JSON.stringify(value).length
  }
}

/**
 * Cache key builder
 */
export class CacheKeyBuilder {
  static buildKey(...parts: (string | number)[]): string {
    return parts.join(':')
  }

  static buildProtocolKey(protocolId: string, variant?: string): string {
    return this.buildKey('protocol', protocolId, variant || '')
  }

  static buildSimulationKey(simulationId: string): string {
    return this.buildKey('simulation', simulationId)
  }

  static buildUserKey(userId: number): string {
    return this.buildKey('user', userId)
  }

  static buildTeamKey(teamId: string): string {
    return this.buildKey('team', teamId)
  }
}

/**
 * Cache invalidation strategies
 */
export class CacheInvalidationStrategy {
  private logger = new Logger('CacheInvalidationStrategy')

  /**
   * Time-based invalidation
   */
  setupTimeBasedInvalidation<T>(cache: MultiTierCache<T>, key: string, ttl: number): void {
    setTimeout(() => {
      cache.delete(key)
      this.logger.debug(`Time-based invalidation: ${key}`)
    }, ttl)
  }

  /**
   * Event-based invalidation
   */
  setupEventBasedInvalidation<T>(cache: MultiTierCache<T>, eventName: string, tags: string[]): void {
    // Register handlers for events
    for (const tag of tags) {
      cache.registerInvalidationHandler(tag, () => {
        this.logger.debug(`Event-based invalidation for tag: ${tag}`)
      })
    }
  }

  /**
   * Dependency-based invalidation
   */
  setupDependencyInvalidation<T>(
    cache: MultiTierCache<T>,
    key: string,
    dependencies: string[]
  ): void {
    for (const dep of dependencies) {
      cache.registerInvalidationHandler(dep, async () => {
        await cache.delete(key)
        this.logger.debug(`Dependency invalidation: ${key} (dependency: ${dep})`)
      })
    }
  }
}

/**
 * Cache performance monitor
 */
export class CachePerformanceMonitor {
  private logger = new Logger('CachePerformanceMonitor')

  /**
   * Analyze cache performance
   */
  analyzePerformance(stats: CacheStats): Record<string, any> {
    return {
      hitRate: `${stats.hitRate.toFixed(2)}%`,
      totalRequests: stats.hits + stats.misses,
      cacheUtilization: `${((stats.totalSize / stats.maxSize) * 100).toFixed(2)}%`,
      evictionRate: stats.evictions,
      recommendation: this.getRecommendation(stats),
    }
  }

  /**
   * Get performance recommendation
   */
  private getRecommendation(stats: CacheStats): string {
    if (stats.hitRate < 50) {
      return 'Low hit rate - consider increasing cache size or TTL'
    }

    if (stats.totalSize > stats.maxSize * 0.9) {
      return 'Cache nearly full - consider increasing cache size'
    }

    if (stats.evictions > 100) {
      return 'High eviction rate - consider increasing cache size'
    }

    return 'Cache performance is good'
  }
}

/**
 * Logger helper
 */
class Logger {
  constructor(private context: string) {}

  debug(message: string, metadata?: Record<string, any>) {
    console.debug(`[${this.context}] ${message}`, metadata)
  }

  info(message: string, metadata?: Record<string, any>) {
    console.info(`[${this.context}] ${message}`, metadata)
  }

  error(message: string, error?: Error | Record<string, any>) {
    console.error(`[${this.context}] ${message}`, error)
  }
}

/**
 * Export utilities
 */
export const cacheKeyBuilder = new CacheKeyBuilder()
export const cacheInvalidationStrategy = new CacheInvalidationStrategy()
export const cachePerformanceMonitor = new CachePerformanceMonitor()
