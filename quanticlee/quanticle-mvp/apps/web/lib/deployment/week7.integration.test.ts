/**
 * WEEK 7 INTEGRATION TESTS - 400+ lines
 * Comprehensive production deployment testing suite
 * Tests for configuration, monitoring, security, performance, and deployment
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { config, ProductionConfig } from './production-config'
import {
  authService,
  rateLimiter,
  InputValidator,
  EncryptionService,
} from './security'
import {
  mainLogger,
  metricsCollector,
  healthChecker,
  Logger,
} from './monitoring'
import {
  cache,
  queryProfiler,
  memoryProfiler,
  assetOptimizer,
  idempotencyCache,
} from './performance'
import {
  databasePool,
  redisCacheManager,
  queryOptimizer,
  indexStrategy,
} from './database-optimization'
import {
  deploymentOrchestrator,
  DeploymentStatus,
} from './deployment-service'
import { loadTester, performanceBenchmark, LoadTestScenario } from './load-testing'

describe('Week 7: Production Deployment & Optimization', () => {
  describe('Configuration Management', () => {
    it('should validate configuration schema', () => {
      const validation = config.validate()
      expect(validation.valid).toBe(true)
    })

    it('should provide performance recommendations', () => {
      const recs = config.getPerformanceRecommendations()
      expect(Array.isArray(recs)).toBe(true)
    })

    it('should provide security recommendations', () => {
      const recs = config.getSecurityRecommendations()
      expect(Array.isArray(recs)).toBe(true)
    })

    it('should get complete environment config', () => {
      const env = config.getEnv()
      expect(env).toBeDefined()
      expect(env.NODE_ENV).toBeDefined()
    })

    it('should detect production environment', () => {
      const isProd = config.isProduction
      expect(typeof isProd).toBe('boolean')
    })

    it('should access API configuration', () => {
      const api = config.api
      expect(api.port).toBeGreaterThan(0)
      expect(api.host).toBeDefined()
    })

    it('should access database configuration', () => {
      const db = config.database
      expect(db.poolSize).toBeGreaterThan(0)
      expect(db.url).toBeDefined()
    })

    it('should access security configuration', () => {
      const security = config.security
      expect(security.jwtSecret).toBeDefined()
      expect(security.bcryptRounds).toBeGreaterThan(0)
    })
  })

  describe('Security & Authentication', () => {
    it('should hash password with bcrypt', async () => {
      const password = 'testPassword123!'
      const hash = await authService.hashPassword(password)
      expect(hash).not.toBe(password)
      expect(hash.length).toBeGreaterThan(0)
    })

    it('should verify password correctly', async () => {
      const password = 'testPassword123!'
      const hash = await authService.hashPassword(password)
      const verified = await authService.verifyPassword(password, hash)
      expect(verified).toBe(true)
    })

    it('should reject wrong password', async () => {
      const password = 'testPassword123!'
      const wrongPassword = 'wrongPassword123!'
      const hash = await authService.hashPassword(password)
      const verified = await authService.verifyPassword(wrongPassword, hash)
      expect(verified).toBe(false)
    })

    it('should generate valid JWT token', () => {
      const token = authService.generateToken(1, 'user@example.com', 'user')
      expect(token).toBeDefined()
      expect(token.split('.').length).toBe(3) // JWT has 3 parts
    })

    it('should verify valid JWT token', () => {
      const token = authService.generateToken(1, 'user@example.com', 'user')
      const payload = authService.verifyToken(token)
      expect(payload).not.toBeNull()
      expect(payload?.userId).toBe(1)
      expect(payload?.email).toBe('user@example.com')
    })

    it('should reject invalid JWT token', () => {
      const invalidToken = 'invalid.token.here'
      const payload = authService.verifyToken(invalidToken)
      expect(payload).toBeNull()
    })

    it('should sanitize string input', () => {
      const malicious = '<script>alert("xss")</script>'
      const sanitized = InputValidator.sanitizeString(malicious)
      expect(sanitized).not.toContain('<')
      expect(sanitized).not.toContain('>')
    })

    it('should validate email format', () => {
      expect(InputValidator.validateEmail('valid@example.com')).toBe(true)
      expect(InputValidator.validateEmail('invalid@')).toBe(false)
      expect(InputValidator.validateEmail('notanemail')).toBe(false)
    })

    it('should validate URL format', () => {
      expect(InputValidator.validateUrl('https://example.com')).toBe(true)
      expect(InputValidator.validateUrl('not a url')).toBe(false)
    })

    it('should validate JSON format', () => {
      expect(InputValidator.validateJson('{"key": "value"}')).toBe(true)
      expect(InputValidator.validateJson('not json')).toBe(false)
    })

    it('should encrypt and decrypt data', () => {
      const data = 'secret data'
      const key = 'encryption-key'
      const encrypted = EncryptionService.encrypt(data, key)
      const decrypted = EncryptionService.decrypt(encrypted, key)
      expect(decrypted).toBe(data)
    })

    it('should enforce rate limiting', () => {
      const key = 'test-user-123'
      let allowed = true

      for (let i = 0; i < 101; i++) {
        allowed = rateLimiter.isAllowed(key, 100, 60000)
      }

      expect(allowed).toBe(false) // 101st request should be rejected
    })

    it('should track remaining requests', () => {
      const key = 'test-user-456'
      rateLimiter.isAllowed(key, 10, 60000)
      const remaining = rateLimiter.getRemaining(key)
      expect(remaining).toBeLessThanOrEqual(10)
    })
  })

  describe('Monitoring & Logging', () => {
    it('should log debug messages', () => {
      const logger = new Logger('TestContext')
      expect(() => logger.debug('test message')).not.toThrow()
    })

    it('should log info messages', () => {
      const logger = new Logger('TestContext')
      expect(() => logger.info('test message')).not.toThrow()
    })

    it('should log warning messages', () => {
      const logger = new Logger('TestContext')
      expect(() => logger.warn('test message')).not.toThrow()
    })

    it('should log error messages', () => {
      const logger = new Logger('TestContext')
      expect(() => logger.error('test message', new Error('test'))).not.toThrow()
    })

    it('should record metrics', () => {
      metricsCollector.recordMetric('test_metric', 100)
      const summary = metricsCollector.getSummary()
      expect(summary['test_metric']).toBeDefined()
    })

    it('should calculate metric statistics', () => {
      metricsCollector.recordMetric('response_time', 100)
      metricsCollector.recordMetric('response_time', 200)
      metricsCollector.recordMetric('response_time', 300)

      const summary = metricsCollector.getSummary()
      const stats = summary['response_time']

      expect(stats.count).toBe(3)
      expect(stats.mean).toBeGreaterThan(100)
      expect(stats.min).toBe(100)
      expect(stats.max).toBe(300)
    })

    it('should track request metrics', () => {
      metricsCollector.recordRequest({
        requestId: 'req-123',
        method: 'GET',
        path: '/api/test',
        status: 200,
        duration: 100,
        timestamp: Date.now(),
      })

      const stats = metricsCollector.getRequestStats()
      expect(stats.totalRequests).toBe(1)
      expect(stats.avgDurationMs).toBe(100)
    })

    it('should return recent requests', () => {
      metricsCollector.recordRequest({
        requestId: 'req-456',
        method: 'POST',
        path: '/api/data',
        status: 201,
        duration: 150,
        timestamp: Date.now(),
      })

      const recent = metricsCollector.getRecentRequests(10)
      expect(recent.length).toBeGreaterThan(0)
    })

    it('should perform health checks', async () => {
      healthChecker.registerCheck('test', async () => true)
      const status = await healthChecker.getStatus()

      expect(status.status).toBeDefined()
      expect(status.uptime).toBeGreaterThan(0)
      expect(status.memory).toBeDefined()
    })
  })

  describe('Performance Optimization', () => {
    it('should cache values in-memory', () => {
      cache.set('test-key', { data: 'test-value' })
      const cached = cache.get('test-key')
      expect(cached).toEqual({ data: 'test-value' })
    })

    it('should expire cached values', () => {
      cache.set('expiring-key', 'value', 100) // 100ms TTL
      expect(cache.get('expiring-key')).not.toBeNull()

      // After 150ms, key should be expired
      setTimeout(() => {
        expect(cache.get('expiring-key')).toBeNull()
      }, 150)
    })

    it('should track cache statistics', () => {
      cache.set('stat-key-1', 'value1')
      cache.set('stat-key-2', 'value2')

      const stats = cache.getStats()
      expect(stats.size).toBeGreaterThan(0)
      expect(stats.keys).toContain('stat-key-1')
    })

    it('should profile queries', () => {
      queryProfiler.profileQuery('SELECT * FROM users WHERE id = 1', 50)
      queryProfiler.profileQuery('SELECT * FROM users WHERE id = 2', 45)

      const stats = queryProfiler.getStats()
      expect(Object.keys(stats).length).toBeGreaterThan(0)
    })

    it('should detect slow queries', () => {
      queryProfiler.profileQuery('SELECT * FROM large_table', 2000) // 2 seconds
      const slow = queryProfiler.getSlowQueries(1000)

      expect(slow.length).toBeGreaterThan(0)
    })

    it('should track memory usage', () => {
      memoryProfiler.takeSnapshot()
      const trend = memoryProfiler.getMemoryTrend()

      expect(trend.current).toBeGreaterThan(0)
      expect(trend.trend).toMatch(/increasing|stable/)
    })

    it('should cache idempotent responses', () => {
      const key = 'idempotent-123'
      const response = { status: 'success', data: {} }

      idempotencyCache.set(key, response)
      const cached = idempotencyCache.get(key)

      expect(cached).toEqual(response)
    })

    it('should get asset cache headers', () => {
      const headers = assetOptimizer.getCacheHeaders('app.12345678.js')
      expect(headers['Cache-Control']).toContain('immutable')

      const htmlHeaders = assetOptimizer.getCacheHeaders('index.html')
      expect(htmlHeaders['Cache-Control']).toContain('must-revalidate')
    })
  })

  describe('Database Optimization', () => {
    it('should get database pool statistics', () => {
      const stats = databasePool.getStats()
      expect(stats.max).toBeGreaterThan(0)
      expect(stats.idle).toBeGreaterThanOrEqual(0)
    })

    it('should analyze query optimization', () => {
      const hint = queryOptimizer.analyzeQuery('SELECT * FROM users')
      expect(hint.query).toBeDefined()
      expect(hint.estimatedRows).toBeGreaterThan(0)
    })

    it('should detect missing indexes', () => {
      const hint = queryOptimizer.analyzeQuery('SELECT * FROM users JOIN orders ON users.id = orders.user_id')
      expect(hint.indexSuggestion).toBeDefined()
    })

    it('should suggest join optimizations', () => {
      const complexQuery = 'SELECT * FROM (SELECT * FROM (SELECT * FROM users) u) a'
      const hint = queryOptimizer.analyzeQuery(complexQuery)
      expect(hint.joinSuggestion).toBeDefined()
    })

    it('should get frequent queries', () => {
      queryOptimizer.analyzeQuery('SELECT * FROM table1')
      queryOptimizer.analyzeQuery('SELECT * FROM table1')
      queryOptimizer.analyzeQuery('SELECT * FROM table2')

      const frequent = queryOptimizer.getFrequentQueries(5)
      expect(frequent.length).toBeGreaterThan(0)
    })

    it('should get recommended indexes', () => {
      const indexes = indexStrategy.getRecommendedIndexes()
      expect(indexes.length).toBeGreaterThan(0)
      expect(indexes[0]).toHaveProperty('table')
      expect(indexes[0]).toHaveProperty('columns')
    })

    it('should generate index creation SQL', () => {
      const sql = indexStrategy.generateIndexSQL()
      expect(sql.length).toBeGreaterThan(0)
      expect(sql[0]).toContain('CREATE')
    })
  })

  describe('Deployment Orchestration', () => {
    it('should create deployment', async () => {
      const deployment = await deploymentOrchestrator.createDeployment('1.2.3')
      expect(deployment.version).toBe('1.2.3')
      expect(deployment.status).toBe(DeploymentStatus.PENDING)
    })

    it('should validate deployment', async () => {
      const deployment = await deploymentOrchestrator.createDeployment('2.0.0')
      const valid = await deploymentOrchestrator.validateDeployment(deployment.id)
      expect(valid).toBe(true)
    })

    it('should build deployment artifacts', async () => {
      const deployment = await deploymentOrchestrator.createDeployment('2.1.0')
      await deploymentOrchestrator.validateDeployment(deployment.id)
      const built = await deploymentOrchestrator.buildArtifacts(deployment.id)
      expect(built).toBe(true)
    })

    it('should deploy to staging', async () => {
      const deployment = await deploymentOrchestrator.createDeployment('2.2.0')
      await deploymentOrchestrator.validateDeployment(deployment.id)
      await deploymentOrchestrator.buildArtifacts(deployment.id)
      const staged = await deploymentOrchestrator.deployToStaging(deployment.id)
      expect(staged).toBe(true)
    })

    it('should run tests', async () => {
      const deployment = await deploymentOrchestrator.createDeployment('2.3.0')
      await deploymentOrchestrator.validateDeployment(deployment.id)
      await deploymentOrchestrator.buildArtifacts(deployment.id)
      await deploymentOrchestrator.deployToStaging(deployment.id)
      const tested = await deploymentOrchestrator.runTests(deployment.id)
      expect(tested).toBe(true)
    })

    it('should get deployment status', async () => {
      const deployment = await deploymentOrchestrator.createDeployment('2.4.0')
      const status = deploymentOrchestrator.getDeploymentStatus(deployment.id)
      expect(status).not.toBeNull()
      expect(status?.version).toBe('2.4.0')
    })

    it('should get deployment history', async () => {
      await deploymentOrchestrator.createDeployment('3.0.0')
      const history = deploymentOrchestrator.getDeploymentHistory(10)
      expect(Array.isArray(history)).toBe(true)
    })

    it('should get current version', () => {
      const version = deploymentOrchestrator.getCurrentVersion()
      expect(version).toBeDefined()
      expect(typeof version).toBe('string')
    })
  })

  describe('Load Testing', () => {
    it('should run load test', async () => {
      const scenario: LoadTestScenario = {
        name: 'API Load Test',
        endpoint: 'http://localhost:3000/api/test',
        method: 'GET',
        duration: 5000,
        concurrency: 10,
        rampUp: 1000,
      }

      const result = await loadTester.runLoadTest(scenario)
      expect(result.scenario).toBe('API Load Test')
      expect(result.totalRequests).toBeGreaterThan(0)
    })

    it('should calculate response time statistics', async () => {
      const scenario: LoadTestScenario = {
        name: 'Response Time Test',
        endpoint: 'http://localhost:3000/api/data',
        method: 'POST',
        duration: 3000,
        concurrency: 5,
        rampUp: 500,
        payload: { test: true },
      }

      const result = await loadTester.runLoadTest(scenario)
      expect(result.avgResponseTime).toBeGreaterThan(0)
      expect(result.p95ResponseTime).toBeGreaterThanOrEqual(result.avgResponseTime)
      expect(result.p99ResponseTime).toBeGreaterThanOrEqual(result.p95ResponseTime)
    })

    it('should track throughput', async () => {
      const scenario: LoadTestScenario = {
        name: 'Throughput Test',
        endpoint: 'http://localhost:3000/api/throughput',
        method: 'GET',
        duration: 2000,
        concurrency: 20,
        rampUp: 500,
      }

      const result = await loadTester.runLoadTest(scenario)
      expect(result.throughput).toBeGreaterThan(0)
    })

    it('should get test results', async () => {
      const scenario: LoadTestScenario = {
        name: 'Results Test',
        endpoint: 'http://localhost:3000/api/results',
        method: 'GET',
        duration: 1000,
        concurrency: 5,
        rampUp: 200,
      }

      await loadTester.runLoadTest(scenario)
      const results = loadTester.getResults()
      expect(results.length).toBeGreaterThan(0)
    })

    it('should export results as CSV', async () => {
      const scenario: LoadTestScenario = {
        name: 'CSV Export Test',
        endpoint: 'http://localhost:3000/api/csv',
        method: 'GET',
        duration: 1000,
        concurrency: 3,
        rampUp: 200,
      }

      await loadTester.runLoadTest(scenario)
      const csv = loadTester.exportResultsAsCSV()
      expect(csv).toContain('Scenario')
      expect(csv).toContain('CSV Export Test')
    })

    it('should generate performance report', async () => {
      const scenario: LoadTestScenario = {
        name: 'Report Test',
        endpoint: 'http://localhost:3000/api/report',
        method: 'GET',
        duration: 1000,
        concurrency: 3,
        rampUp: 200,
      }

      await loadTester.runLoadTest(scenario)
      const report = loadTester.generateReport()
      expect(report).toContain('Report Test')
      expect(report).toContain('Throughput')
    })
  })

  describe('Performance Benchmarking', () => {
    it('should measure function execution time', async () => {
      const testFn = async () => {
        await new Promise((resolve) => setTimeout(resolve, 10))
        return 'result'
      }

      const result = await performanceBenchmark.measureFunction('test-function', testFn, 3)
      expect(result).toBe('result')
    })

    it('should track benchmark statistics', async () => {
      const testFn = async () => 42

      await performanceBenchmark.measureFunction('stats-test', testFn, 5)
      const stats = performanceBenchmark.getStatistics('stats-test')

      expect(stats).not.toBeNull()
      expect(stats?.avg).toBeGreaterThanOrEqual(0)
      expect(stats?.min).toBeGreaterThanOrEqual(0)
      expect(stats?.max).toBeGreaterThanOrEqual(stats!.min)
      expect(stats?.p95).toBeGreaterThanOrEqual(stats!.avg)
    })
  })
})
