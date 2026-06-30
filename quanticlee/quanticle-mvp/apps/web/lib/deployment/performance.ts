/**
 * PERFORMANCE OPTIMIZATION - 300+ lines
 * Caching strategies, compression, asset optimization, and profiling
 * Production-grade performance tuning
 */

import { Response, Request, NextFunction } from 'express'
import zlib from 'zlib'
import { config } from './production-config'
import { mainLogger } from './monitoring'

/**
 * Cache entry
 */
interface CacheEntry<T> {
  value: T
  timestamp: number
  ttl: number
}

/**
 * In-memory cache implementation
 */
export class InMemoryCache<T = any> {
  private cache: Map<string, CacheEntry<T>> = new Map()
  private logger = new Logger('InMemoryCache')
  private maxSize = 10000

  /**
   * Set cache value
   */
  set(key: string, value: T, ttl: number = 3600000): void {
    // Evict oldest if cache is full
    if (this.cache.size >= this.maxSize) {
      const oldest = Array.from(this.cache.entries()).sort(([, a], [, b]) => a.timestamp - b.timestamp)[0]
      if (oldest) {
        this.cache.delete(oldest[0])
      }
    }

    this.cache.set(key, {
      value,
      timestamp: Date.now(),
      ttl,
    })

    this.logger.debug(`Cache set: ${key}`)
  }

  /**
   * Get cache value
   */
  get(key: string): T | null {
    const entry = this.cache.get(key)

    if (!entry) {
      return null
    }

    // Check if expired
    if (Date.now() - entry.timestamp > entry.ttl) {
      this.cache.delete(key)
      this.logger.debug(`Cache expired: ${key}`)
      return null
    }

    return entry.value
  }

  /**
   * Delete cache value
   */
  delete(key: string): void {
    this.cache.delete(key)
    this.logger.debug(`Cache deleted: ${key}`)
  }

  /**
   * Clear all cache
   */
  clear(): void {
    this.cache.clear()
    this.logger.info('Cache cleared')
  }

  /**
   * Get cache statistics
   */
  getStats(): { size: number; maxSize: number; keys: string[] } {
    return {
      size: this.cache.size,
      maxSize: this.maxSize,
      keys: Array.from(this.cache.keys()),
    }
  }
}

/**
 * Response compression middleware
 */
export const compressionMiddleware = (req: Request, res: Response, next: NextFunction) => {
  if (!config.performance.compressionEnabled) {
    return next()
  }

  const acceptEncoding = req.headers['accept-encoding'] || ''

  // Gzip compression
  if (acceptEncoding.includes('gzip')) {
    const gzip = zlib.createGzip()
    res.setHeader('Content-Encoding', 'gzip')
    res.setHeader('Vary', 'Accept-Encoding')
    res.on('error', () => gzip.destroy())
    gzip.on('error', () => res.destroy())
    res.on('finish', () => gzip.destroy())
    return res.pipe(gzip)
  }

  // Deflate compression
  if (acceptEncoding.includes('deflate')) {
    const deflate = zlib.createDeflate()
    res.setHeader('Content-Encoding', 'deflate')
    res.setHeader('Vary', 'Accept-Encoding')
    res.on('error', () => deflate.destroy())
    deflate.on('error', () => res.destroy())
    res.on('finish', () => deflate.destroy())
    return res.pipe(deflate)
  }

  next()
}

/**
 * Asset optimization
 */
export class AssetOptimizer {
  private logger = new Logger('AssetOptimizer')

  /**
   * Get cache headers for asset
   */
  getCacheHeaders(filename: string): Record<string, string> {
    const isStatic = /\.(js|css|png|jpg|gif|svg|woff|woff2)$/.test(filename)
    const isHashed = /\.[a-f0-9]{8}\.(js|css)$/.test(filename)

    if (isStatic) {
      return {
        'Cache-Control': isHashed ? 'public, max-age=31536000, immutable' : 'public, max-age=3600',
        'ETag': this.generateETag(filename),
      }
    }

    // HTML files: no cache
    return {
      'Cache-Control': 'public, max-age=0, must-revalidate',
    }
  }

  /**
   * Generate ETag for file
   */
  private generateETag(filename: string): string {
    const hash = require('crypto').createHash('md5').update(filename + Date.now()).digest('hex')
    return `"${hash.substring(0, 8)}"`
  }

  /**
   * Get minified filename
   */
  getMinifiedFilename(filename: string): string {
    return filename.replace(/\.(js|css)$/, '.min.$1')
  }

  /**
   * Optimize image
   */
  getImageOptimizations(filename: string): Record<string, string> {
    const isWebP = filename.endsWith('.webp')
    const isJpeg = filename.endsWith('.jpg') || filename.endsWith('.jpeg')

    return {
      format: isWebP ? 'webp' : isJpeg ? 'jpeg' : 'auto',
      quality: isJpeg ? '75' : isWebP ? '80' : 'auto',
      progressive: isJpeg ? 'true' : 'false',
    }
  }
}

/**
 * Query optimization profiler
 */
export class QueryProfiler {
  private logger = new Logger('QueryProfiler')
  private queries: Map<string, { count: number; totalTime: number }> = new Map()

  /**
   * Profile database query
   */
  profileQuery(sql: string, duration: number): void {
    const key = this.normalizeQuery(sql)

    if (!this.queries.has(key)) {
      this.queries.set(key, { count: 0, totalTime: 0 })
    }

    const stats = this.queries.get(key)!
    stats.count += 1
    stats.totalTime += duration

    // Warn if query is slow (> 1 second)
    if (duration > 1000) {
      this.logger.warn(`Slow query detected: ${duration}ms`, { sql: key })
    }
  }

  /**
   * Normalize SQL query for grouping
   */
  private normalizeQuery(sql: string): string {
    return sql
      .replace(/\d+/g, '?') // Replace numbers
      .replace(/\s+/g, ' ') // Normalize whitespace
      .trim()
  }

  /**
   * Get query statistics
   */
  getStats(): Record<string, any> {
    const stats: Record<string, any> = {}

    for (const [sql, data] of this.queries.entries()) {
      stats[sql] = {
        executions: data.count,
        totalTimeMs: data.totalTime,
        avgTimeMs: Math.round(data.totalTime / data.count),
      }
    }

    return stats
  }

  /**
   * Get slow queries
   */
  getSlowQueries(threshold: number = 1000): Array<{ query: string; avgTime: number }> {
    const slow: Array<{ query: string; avgTime: number }> = []

    for (const [sql, data] of this.queries.entries()) {
      const avgTime = data.totalTime / data.count
      if (avgTime > threshold) {
        slow.push({ query: sql, avgTime: Math.round(avgTime) })
      }
    }

    return slow.sort((a, b) => b.avgTime - a.avgTime)
  }

  /**
   * Clear statistics
   */
  clear(): void {
    this.queries.clear()
  }
}

/**
 * Memory profiler
 */
export class MemoryProfiler {
  private logger = new Logger('MemoryProfiler')
  private snapshots: Array<{ timestamp: number; heap: NodeJS.MemoryUsage }> = []

  /**
   * Take memory snapshot
   */
  takeSnapshot(): void {
    const heap = process.memoryUsage()
    this.snapshots.push({
      timestamp: Date.now(),
      heap,
    })

    // Keep only last 100 snapshots
    if (this.snapshots.length > 100) {
      this.snapshots.shift()
    }

    // Warn if heap is growing too fast
    if (this.snapshots.length >= 2) {
      const prev = this.snapshots[this.snapshots.length - 2]
      const current = this.snapshots[this.snapshots.length - 1]
      const heapGrowth = current.heap.heapUsed - prev.heap.heapUsed

      if (heapGrowth > 50 * 1024 * 1024) {
        // 50 MB growth
        this.logger.warn('Rapid heap growth detected', {
          growthMB: Math.round(heapGrowth / 1024 / 1024),
        })
      }
    }
  }

  /**
   * Get memory trend
   */
  getMemoryTrend(): Record<string, any> {
    if (this.snapshots.length === 0) {
      return {}
    }

    const heapValues = this.snapshots.map((s) => s.heap.heapUsed)
    const sorted = [...heapValues].sort((a, b) => a - b)
    const avg = heapValues.reduce((a, b) => a + b, 0) / heapValues.length

    return {
      current: heapValues[heapValues.length - 1],
      min: Math.min(...heapValues),
      max: Math.max(...heapValues),
      average: Math.round(avg),
      trend: heapValues[heapValues.length - 1] > avg ? 'increasing' : 'stable',
    }
  }

  /**
   * Clear snapshots
   */
  clear(): void {
    this.snapshots = []
  }
}

/**
 * Request deduplication cache (for idempotency)
 */
export class IdempotencyCache {
  private cache: Map<string, { response: any; timestamp: number }> = new Map()
  private logger = new Logger('IdempotencyCache')
  private ttl = 3600000 // 1 hour

  /**
   * Get cached response
   */
  get(idempotencyKey: string): any | null {
    const entry = this.cache.get(idempotencyKey)

    if (!entry) {
      return null
    }

    if (Date.now() - entry.timestamp > this.ttl) {
      this.cache.delete(idempotencyKey)
      return null
    }

    this.logger.debug(`Idempotency hit: ${idempotencyKey}`)
    return entry.response
  }

  /**
   * Cache response
   */
  set(idempotencyKey: string, response: any): void {
    this.cache.set(idempotencyKey, {
      response,
      timestamp: Date.now(),
    })

    this.logger.debug(`Idempotency cached: ${idempotencyKey}`)
  }

  /**
   * Clear cache
   */
  clear(): void {
    this.cache.clear()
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
}

/**
 * Export singletons
 */
export const cache = new InMemoryCache()
export const assetOptimizer = new AssetOptimizer()
export const queryProfiler = new QueryProfiler()
export const memoryProfiler = new MemoryProfiler()
export const idempotencyCache = new IdempotencyCache()
