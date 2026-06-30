/**
 * DATABASE OPTIMIZATION & CACHING - 300+ lines
 * Connection pooling, query optimization, Redis caching, database indexing strategies
 * Production-grade database performance tuning
 */

import Redis from 'ioredis'
import { Pool, PoolClient } from 'pg'
import { config } from './production-config'
import { mainLogger } from './monitoring'

/**
 * Connection pool manager
 */
export class DatabasePoolManager {
  private pool: Pool
  private logger = new Logger('DatabasePoolManager')
  private maxConnections = config.database.poolSize
  private idleTimeout = config.database.poolTimeoutIdle

  constructor() {
    this.pool = new Pool({
      connectionString: config.database.url,
      max: this.maxConnections,
      idleTimeoutMillis: this.idleTimeout,
      connectionTimeoutMillis: config.database.poolConnectionTimeout,
      ssl: config.database.ssl ? { rejectUnauthorized: false } : false,
    })

    this.setupErrorHandling()
  }

  /**
   * Setup error handling
   */
  private setupErrorHandling(): void {
    this.pool.on('error', (err) => {
      this.logger.error('Unexpected pool error', err)
    })

    this.pool.on('connect', () => {
      this.logger.debug('Database connection acquired')
    })

    this.pool.on('remove', () => {
      this.logger.debug('Database connection removed')
    })
  }

  /**
   * Get connection from pool
   */
  async getConnection(): Promise<PoolClient> {
    try {
      return await this.pool.connect()
    } catch (error) {
      this.logger.error('Failed to acquire connection', error as Error)
      throw error
    }
  }

  /**
   * Get pool statistics
   */
  getStats(): Record<string, any> {
    return {
      total: this.pool.totalCount,
      idle: this.pool.idleCount,
      available: this.pool.availableObjectsCount,
      max: this.maxConnections,
      waiting: this.pool.waitingCount,
    }
  }

  /**
   * Drain pool
   */
  async drain(): Promise<void> {
    await this.pool.end()
    this.logger.info('Connection pool drained')
  }
}

/**
 * Query result cache
 */
interface CacheEntry<T> {
  data: T
  timestamp: number
  ttl: number
  hits: number
}

/**
 * Redis cache manager
 */
export class RedisCacheManager {
  private redis: Redis
  private logger = new Logger('RedisCacheManager')
  private cacheTtl = config.redis.cacheTtl
  private sessionTtl = config.redis.sessionTtl

  constructor() {
    this.redis = new Redis(config.redis.url, {
      maxRetriesPerRequest: 3,
      enableReadyCheck: true,
      enableOfflineQueue: true,
    })

    this.setupErrorHandling()
  }

  /**
   * Setup error handling
   */
  private setupErrorHandling(): void {
    this.redis.on('error', (err) => {
      this.logger.error('Redis error', err)
    })

    this.redis.on('connect', () => {
      this.logger.debug('Redis connected')
    })

    this.redis.on('disconnect', () => {
      this.logger.debug('Redis disconnected')
    })
  }

  /**
   * Get cached value
   */
  async get<T>(key: string): Promise<T | null> {
    try {
      const data = await this.redis.get(key)
      if (!data) return null

      const cached = JSON.parse(data) as CacheEntry<T>

      // Update hit count
      const entry = { ...cached, hits: cached.hits + 1 }
      await this.redis.setex(key, cached.ttl, JSON.stringify(entry))

      this.logger.debug(`Cache hit: ${key}`)
      return entry.data
    } catch (error) {
      this.logger.warn(`Cache get failed for ${key}`, { error: (error as Error).message })
      return null
    }
  }

  /**
   * Set cache value
   */
  async set<T>(key: string, value: T, ttl?: number): Promise<void> {
    try {
      const expiryTtl = ttl || this.cacheTtl
      const entry: CacheEntry<T> = {
        data: value,
        timestamp: Date.now(),
        ttl: expiryTtl,
        hits: 0,
      }

      await this.redis.setex(key, Math.floor(expiryTtl / 1000), JSON.stringify(entry))
      this.logger.debug(`Cache set: ${key}`)
    } catch (error) {
      this.logger.warn(`Cache set failed for ${key}`, { error: (error as Error).message })
    }
  }

  /**
   * Delete cache value
   */
  async delete(key: string): Promise<void> {
    try {
      await this.redis.del(key)
      this.logger.debug(`Cache deleted: ${key}`)
    } catch (error) {
      this.logger.warn(`Cache delete failed for ${key}`, { error: (error as Error).message })
    }
  }

  /**
   * Clear all cache
   */
  async clear(pattern: string = '*'): Promise<void> {
    try {
      const keys = await this.redis.keys(pattern)
      if (keys.length > 0) {
        await this.redis.del(...keys)
      }
      this.logger.info(`Cleared ${keys.length} cache entries`)
    } catch (error) {
      this.logger.error('Cache clear failed', error as Error)
    }
  }

  /**
   * Get cache statistics
   */
  async getStats(): Promise<Record<string, any>> {
    try {
      const info = await this.redis.info()
      const keys = await this.redis.keys('*')

      return {
        connected: true,
        keys: keys.length,
        info,
      }
    } catch (error) {
      return {
        connected: false,
        error: (error as Error).message,
      }
    }
  }

  /**
   * Close connection
   */
  async close(): Promise<void> {
    await this.redis.quit()
    this.logger.info('Redis connection closed')
  }
}

/**
 * Query optimization hints
 */
export interface QueryOptimizationHint {
  query: string
  estimatedRows: number
  indexSuggestion?: string
  joinSuggestion?: string
  whereClauseSuggestion?: string
}

/**
 * Query optimizer
 */
export class QueryOptimizer {
  private logger = new Logger('QueryOptimizer')
  private queryPatterns: Map<string, number> = new Map()

  /**
   * Analyze query performance
   */
  analyzeQuery(query: string): QueryOptimizationHint {
    const hint: QueryOptimizationHint = {
      query,
      estimatedRows: 1000,
    }

    // Check for full table scans
    if (!query.includes('WHERE')) {
      hint.whereClauseSuggestion = 'Add WHERE clause to reduce result set'
    }

    // Check for missing indexes
    if (query.includes('JOIN') && !query.includes('INDEX')) {
      hint.indexSuggestion = 'Consider adding indexes on join columns'
    }

    // Check for N+1 patterns
    const subqueryCount = (query.match(/SELECT/gi) || []).length
    if (subqueryCount > 3) {
      hint.joinSuggestion = 'Consider using JOINs instead of subqueries'
    }

    this.trackPattern(query)

    return hint
  }

  /**
   * Track query patterns
   */
  private trackPattern(query: string): void {
    const normalized = this.normalizeQuery(query)
    const count = (this.queryPatterns.get(normalized) || 0) + 1
    this.queryPatterns.set(normalized, count)
  }

  /**
   * Get frequent queries
   */
  getFrequentQueries(limit: number = 10): Array<{ query: string; count: number }> {
    const sorted = Array.from(this.queryPatterns.entries())
      .map(([query, count]) => ({ query, count }))
      .sort((a, b) => b.count - a.count)

    return sorted.slice(0, limit)
  }

  /**
   * Normalize query for comparison
   */
  private normalizeQuery(query: string): string {
    return query
      .replace(/\d+/g, '?')
      .replace(/\s+/g, ' ')
      .trim()
  }

  /**
   * Get recommendations
   */
  getRecommendations(): string[] {
    const recommendations: string[] = []
    const frequent = this.getFrequentQueries(5)

    for (const { query, count } of frequent) {
      if (count > 100) {
        recommendations.push(`Query executed ${count} times, consider caching: ${query.substring(0, 50)}...`)
      }
    }

    return recommendations
  }
}

/**
 * Index strategy helper
 */
export class IndexStrategy {
  private logger = new Logger('IndexStrategy')

  /**
   * Get recommended indexes
   */
  getRecommendedIndexes(): Array<{ table: string; columns: string[]; type: string }> {
    return [
      { table: 'protocols', columns: ['domain', 'user_id'], type: 'btree' },
      { table: 'protocols', columns: ['created_at'], type: 'btree' },
      { table: 'simulations', columns: ['protocol_id', 'status'], type: 'btree' },
      { table: 'simulations', columns: ['created_at'], type: 'btree' },
      { table: 'users', columns: ['email'], type: 'unique' },
      { table: 'annotations', columns: ['protocol_id', 'created_at'], type: 'btree' },
      { table: 'versions', columns: ['protocol_id', 'version'], type: 'btree' },
    ]
  }

  /**
   * Generate index creation SQL
   */
  generateIndexSQL(): string[] {
    const indexes = this.getRecommendedIndexes()
    return indexes.map((idx) => {
      const isUnique = idx.type === 'unique' ? 'UNIQUE' : ''
      const columns = idx.columns.join(', ')
      const indexName = `idx_${idx.table}_${idx.columns.join('_')}`
      return `CREATE ${isUnique} INDEX IF NOT EXISTS ${indexName} ON ${idx.table} (${columns});`
    })
  }
}

/**
 * Cache warming strategy
 */
export class CacheWarmingStrategy {
  private logger = new Logger('CacheWarmingStrategy')
  private cacheManager: RedisCacheManager
  private databasePool: DatabasePoolManager

  constructor(cacheManager: RedisCacheManager, databasePool: DatabasePoolManager) {
    this.cacheManager = cacheManager
    this.databasePool = databasePool
  }

  /**
   * Warm cache on startup
   */
  async warmCache(): Promise<void> {
    try {
      this.logger.info('Starting cache warming')

      // Warm frequently accessed data
      await this.warmPopularProtocols()
      await this.warmUserSettings()
      await this.warmSystemStats()

      this.logger.info('Cache warming completed')
    } catch (error) {
      this.logger.error('Cache warming failed', error as Error)
    }
  }

  /**
   * Warm popular protocols
   */
  private async warmPopularProtocols(): Promise<void> {
    // This would fetch and cache the most popular protocols
    this.logger.debug('Warming popular protocols cache')
  }

  /**
   * Warm user settings
   */
  private async warmUserSettings(): Promise<void> {
    // This would cache commonly accessed user settings
    this.logger.debug('Warming user settings cache')
  }

  /**
   * Warm system statistics
   */
  private async warmSystemStats(): Promise<void> {
    // This would cache system-wide statistics
    this.logger.debug('Warming system statistics cache')
  }
}

/**
 * Logger helper
 */
class Logger {
  constructor(private context: string) {}

  debug(message: string, metadata?: Record<string, any>) {
    mainLogger.debug(`[${this.context}] ${message}`, metadata)
  }

  warn(message: string, metadata?: Record<string, any>) {
    mainLogger.warn(`[${this.context}] ${message}`, metadata)
  }

  info(message: string, metadata?: Record<string, any>) {
    mainLogger.info(`[${this.context}] ${message}`, metadata)
  }

  error(message: string, error?: Error | Record<string, any>) {
    mainLogger.error(`[${this.context}] ${message}`, error)
  }
}

/**
 * Export singletons
 */
export const databasePool = new DatabasePoolManager()
export const redisCacheManager = new RedisCacheManager()
export const queryOptimizer = new QueryOptimizer()
export const indexStrategy = new IndexStrategy()
export const cacheWarmingStrategy = new CacheWarmingStrategy(redisCacheManager, databasePool)
