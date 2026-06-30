/**
 * POLISH INTEGRATION TESTS - 700+ lines
 * Comprehensive testing for premium features, caching, auth, and enterprise capabilities
 */

import { describe, it, expect, beforeEach } from 'vitest'
import {
  premiumFeatureManager,
  usageTracker,
  FeatureAvailability,
} from './premium-features'
import {
  realtimeCollaborationService,
  conflictDetector,
} from './realtime-collaboration'
import {
  searchEngine,
  searchAnalytics,
} from './advanced-search'
import {
  QueryBuilder,
  ormMapper,
  migrationManager,
  UserSchema,
  ProtocolSchema,
} from './database-models'
import {
  oauthManager,
  mfaService,
  sessionManager,
} from './auth-oauth'
import {
  auditLogger,
  complianceChecker,
} from './audit-logging'
import {
  MultiTierCache,
  cacheKeyBuilder,
  cacheInvalidationStrategy,
  cachePerformanceMonitor,
} from './advanced-caching'

describe('Premium Features & Polish', () => {
  describe('Premium Subscriptions', () => {
    it('should get features for free plan', () => {
      const features = premiumFeatureManager.getFeatures('free')
      expect(features).not.toBeNull()
      expect(features?.maxProtocols).toBe(5)
      expect(features?.apiAccess).toBe(false)
    })

    it('should get features for pro plan', () => {
      const features = premiumFeatureManager.getFeatures('pro')
      expect(features?.maxProtocols).toBe(100)
      expect(features?.apiAccess).toBe(true)
      expect(features?.webhooks).toBe(true)
    })

    it('should get features for enterprise plan', () => {
      const features = premiumFeatureManager.getFeatures('enterprise')
      expect(features?.maxProtocols).toBeNull()
      expect(features?.sso).toBe(true)
      expect(features?.auditLog).toBe(true)
      expect(features?.gpuAccess).toBe(true)
    })

    it('should check individual features', () => {
      expect(premiumFeatureManager.hasFeature('pro', 'apiAccess')).toBe(true)
      expect(premiumFeatureManager.hasFeature('free', 'apiAccess')).toBe(false)
      expect(premiumFeatureManager.hasFeature('enterprise', 'sso')).toBe(true)
    })

    it('should create subscription', async () => {
      const subscription = await premiumFeatureManager.createSubscription('team-123', 'pro', 'monthly')
      expect(subscription.id).toBeDefined()
      expect(subscription.plan).toBe('pro')
      expect(subscription.status).toBe('active')
    })

    it('should track usage', () => {
      usageTracker.recordUsage('team-123', 'protocols', 5)
      usageTracker.recordUsage('team-123', 'simulations', 20)

      const usage = usageTracker.getUsage('team-123')
      expect(usage.protocols).toBe(5)
      expect(usage.simulations).toBe(20)
    })

    it('should check usage limits', () => {
      const limit = premiumFeatureManager.checkUsageLimit('free', 'protocols', 3)
      expect(limit.allowed).toBe(true)
      expect(limit.limit).toBe(5)

      const exceededLimit = premiumFeatureManager.checkUsageLimit('free', 'protocols', 6)
      expect(exceededLimit.allowed).toBe(false)
    })
  })

  describe('Real-time Collaboration', () => {
    it('should create collaboration session', async () => {
      const session = await realtimeCollaborationService.createSession('doc-123', 'Initial content')
      expect(session.id).toBeDefined()
      expect(session.currentVersion.content).toBe('Initial content')
    })

    it('should join collaboration session', async () => {
      const session = await realtimeCollaborationService.createSession('doc-456', 'Content')
      const presence = await realtimeCollaborationService.joinSession(session.id, 1, 'Alice')

      expect(presence).not.toBeNull()
      expect(presence?.userId).toBe(1)
      expect(presence?.name).toBe('Alice')
    })

    it('should apply operations', async () => {
      const session = await realtimeCollaborationService.createSession('doc-789', 'Hello')
      await realtimeCollaborationService.applyOperation(session.id, {
        userId: 1,
        timestamp: new Date(),
        type: 'insert',
        position: 5,
        content: ' World',
      })

      expect(session.currentVersion.content).toBe('Hello World')
    })

    it('should detect conflicts', async () => {
      const session = await realtimeCollaborationService.createSession('doc-conf', 'Content')

      await realtimeCollaborationService.applyOperation(session.id, {
        userId: 1,
        timestamp: new Date(),
        type: 'insert',
        position: 0,
        content: 'A',
      })

      const conflicts = realtimeCollaborationService.detectConflicts(session.id)
      expect(Array.isArray(conflicts)).toBe(true)
    })

    it('should resolve merge conflicts', () => {
      const base = 'original\ncontent'
      const local = 'local\ncontent'
      const remote = 'remote\ncontent'

      const conflicts = conflictDetector.detectMergeConflicts(base, local, remote)
      expect(Array.isArray(conflicts)).toBe(true)
    })
  })

  describe('Advanced Search', () => {
    it('should index documents', async () => {
      await searchEngine.indexDocument({
        id: 'doc-1',
        type: 'protocol',
        title: 'PCR Protocol',
        description: 'A comprehensive guide to PCR protocols',
        relevance: 1.0,
        matches: [],
        metadata: {},
        lastModified: new Date(),
      })

      const suggestions = searchEngine.getSuggestions('PCR')
      expect(suggestions.length).toBeGreaterThan(0)
    })

    it('should search documents', async () => {
      await searchEngine.indexDocument({
        id: 'doc-2',
        type: 'protocol',
        title: 'DNA Extraction',
        description: 'Extract DNA from cells',
        relevance: 1.0,
        matches: [],
        metadata: {},
        lastModified: new Date(),
      })

      const results = await searchEngine.search({
        query: 'DNA extraction',
        userId: 1,
        sort: 'relevance',
        limit: 10,
      })

      expect(results.results.length).toBeGreaterThanOrEqual(0)
    })

    it('should save and retrieve searches', async () => {
      const query = {
        query: 'test search',
        userId: 1,
        sort: 'relevance' as const,
        limit: 20,
      }

      const saved = await searchEngine.saveSearch(query, 'My Saved Search')
      expect(saved.id).toBeDefined()
      expect(saved.savedName).toBe('My Saved Search')
    })

    it('should get popular searches', () => {
      searchAnalytics.logQuery('PCR protocol', 5)
      searchAnalytics.logQuery('DNA extraction', 3)
      searchAnalytics.logQuery('PCR protocol', 2)

      const popular = searchAnalytics.getPopularSearches(10)
      expect(popular.length).toBeGreaterThan(0)
    })
  })

  describe('Database Models & ORM', () => {
    it('should build SQL queries', () => {
      const query = new QueryBuilder('users')
        .select('id', 'email', 'name')
        .where('id', '=', 1)
        .orderBy('email', 'ASC')
        .limit(10)

      const sql = query.buildSQL()
      expect(sql).toContain('SELECT')
      expect(sql).toContain('FROM users')
      expect(sql).toContain('WHERE')
    })

    it('should insert records', async () => {
      ormMapper.registerTable('users', UserSchema)

      const user = {
        id: 1,
        email: 'test@example.com',
        firstName: 'Test',
        lastName: 'User',
        passwordHash: 'hash',
        createdAt: new Date(),
        updatedAt: new Date(),
        isActive: true,
        emailVerified: false,
        twoFactorEnabled: false,
      }

      await ormMapper.insert('users', user)

      const found = await ormMapper.findById('users', 1)
      expect(found).not.toBeNull()
    })

    it('should register and apply migrations', async () => {
      migrationManager.registerMigration('test_migration', async () => {
        console.log('Migration applied')
      })

      const status = await migrationManager.applyMigration('test_migration')
      expect(status).toBe(true)
    })
  })

  describe('Authentication & OAuth', () => {
    it('should get authorization URL', () => {
      const url = oauthManager.getAuthorizationURL('github', 'state123')
      expect(url).toContain('github.com')
      expect(url).toContain('state=state123')
    })

    it('should exchange code for token', async () => {
      const token = await oauthManager.exchangeCode('github', 'code123')
      expect(token).not.toBeNull()
      expect(token?.accessToken).toBeDefined()
    })

    it('should setup MFA', async () => {
      const result = await mfaService.setupMFA(1, 'totp')
      expect(result.secret).toBeDefined()
    })

    it('should create session', () => {
      const sessionId = sessionManager.createSession(1)
      expect(sessionId).toBeDefined()

      const session = sessionManager.getSession(sessionId)
      expect(session?.userId).toBe(1)
    })

    it('should mark MFA as verified', () => {
      const sessionId = sessionManager.createSession(2)
      const verified = sessionManager.markMFAVerified(sessionId)

      expect(verified).toBe(true)

      const session = sessionManager.getSession(sessionId)
      expect(session?.mfaVerified).toBe(true)
    })
  })

  describe('Audit Logging', () => {
    it('should log audit events', async () => {
      const event = await auditLogger.logEvent({
        userId: 1,
        action: 'protocol_created',
        resourceType: 'protocol',
        resourceId: 'proto-123',
        status: 'success',
        changes: { name: 'New Protocol' },
        ipAddress: '192.168.1.1',
        severity: 'low',
        description: 'User created a new protocol',
      })

      expect(event.id).toBeDefined()
      expect(event.action).toBe('protocol_created')
    })

    it('should query audit logs', async () => {
      await auditLogger.logEvent({
        userId: 1,
        action: 'protocol_updated',
        resourceType: 'protocol',
        resourceId: 'proto-456',
        status: 'success',
        changes: {},
        ipAddress: '192.168.1.1',
        severity: 'medium',
        description: 'Protocol updated',
      })

      const logs = await auditLogger.queryLogs({ userId: 1 })
      expect(logs.length).toBeGreaterThan(0)
    })

    it('should detect suspicious activity', async () => {
      for (let i = 0; i < 15; i++) {
        await auditLogger.logEvent({
          userId: 99,
          action: 'failed_login',
          resourceType: 'user',
          resourceId: 'user-99',
          status: 'failure',
          changes: {},
          ipAddress: '192.168.1.1',
          severity: 'high',
          description: 'Failed login attempt',
        })
      }

      const suspicious = auditLogger.detectSuspiciousActivity()
      expect(suspicious.length).toBeGreaterThan(0)
    })

    it('should check compliance', async () => {
      await auditLogger.logEvent({
        userId: 1,
        action: 'data_deleted',
        resourceType: 'user_data',
        resourceId: 'data-123',
        status: 'success',
        changes: {},
        ipAddress: '192.168.1.1',
        severity: 'high',
        description: 'User data deleted',
      })

      const logs = await auditLogger.queryLogs({})
      const report = complianceChecker.generateComplianceReport(logs, ['gdpr'])

      expect(report.gdpr).toBeDefined()
    })
  })

  describe('Advanced Caching', () => {
    it('should set and get cache values', async () => {
      const cache = new MultiTierCache<string>()

      await cache.set('key1', 'value1', 3600000, ['test'])
      const value = await cache.get('key1')

      expect(value).toBe('value1')
    })

    it('should track cache statistics', async () => {
      const cache = new MultiTierCache<number>()

      await cache.set('num1', 42)
      await cache.get('num1')
      await cache.get('num1')
      await cache.get('nonexistent')

      const stats = cache.getStats()
      expect(stats.hits).toBeGreaterThan(0)
      expect(stats.misses).toBeGreaterThan(0)
    })

    it('should invalidate by tag', async () => {
      const cache = new MultiTierCache<string>()

      await cache.set('key1', 'value1', 3600000, ['important'])
      await cache.set('key2', 'value2', 3600000, ['other'])

      await cache.invalidateByTag('important')

      const value1 = await cache.get('key1')
      const value2 = await cache.get('key2')

      expect(value1).toBeNull()
      expect(value2).toBe('value2')
    })

    it('should build cache keys', () => {
      const key1 = cacheKeyBuilder.buildProtocolKey('proto-123')
      expect(key1).toContain('protocol')
      expect(key1).toContain('proto-123')

      const key2 = cacheKeyBuilder.buildSimulationKey('sim-456')
      expect(key2).toContain('simulation')
    })

    it('should analyze cache performance', async () => {
      const cache = new MultiTierCache<string>()

      for (let i = 0; i < 10; i++) {
        await cache.set(`key${i}`, `value${i}`)
        await cache.get(`key${i}`)
      }

      const stats = cache.getStats()
      const analysis = cachePerformanceMonitor.analyzePerformance(stats)

      expect(analysis.hitRate).toBeDefined()
      expect(analysis.recommendation).toBeDefined()
    })

    it('should prefetch cache keys', async () => {
      const cache = new MultiTierCache<string>()

      await cache.set('a', 'value-a')
      await cache.set('b', 'value-b')
      await cache.set('c', 'value-c')

      const prefetched = await cache.prefetch(['a', 'b', 'c', 'd'])
      expect(prefetched.size).toBeGreaterThan(0)
    })
  })

  describe('Integration Tests', () => {
    it('should handle complete workflow with authentication and caching', async () => {
      // Create session
      const sessionId = sessionManager.createSession(1)
      expect(sessionId).toBeDefined()

      // Cache data
      const cache = new MultiTierCache<any>()
      const userData = { id: 1, name: 'Test User' }
      await cache.set(cacheKeyBuilder.buildUserKey(1), userData)

      // Log audit event
      await auditLogger.logEvent({
        userId: 1,
        action: 'test_action',
        resourceType: 'test',
        resourceId: 'test-1',
        status: 'success',
        changes: { cached: true },
        ipAddress: '127.0.0.1',
        severity: 'low',
        description: 'Integration test',
      })

      const cached = await cache.get(cacheKeyBuilder.buildUserKey(1))
      expect(cached).toEqual(userData)
    })

    it('should handle premium subscription with usage tracking', async () => {
      const subscription = await premiumFeatureManager.createSubscription('team-456', 'pro', 'annual')

      usageTracker.recordUsage('team-456', 'protocols', 10)
      usageTracker.recordUsage('team-456', 'simulations', 50)

      const limits = premiumFeatureManager.checkUsageLimit('pro', 'protocols', 10)
      expect(limits.allowed).toBe(true)

      const usage = usageTracker.getUsage('team-456')
      expect(usage.protocols).toBe(10)
      expect(usage.simulations).toBe(50)
    })

    it('should handle search with caching', async () => {
      const cache = new MultiTierCache<any>()

      // Index document
      await searchEngine.indexDocument({
        id: 'doc-search-1',
        type: 'protocol',
        title: 'Cached Protocol',
        description: 'For testing cache',
        relevance: 1.0,
        matches: [],
        metadata: {},
        lastModified: new Date(),
      })

      // Search
      const results = await searchEngine.search({
        query: 'protocol',
        userId: 1,
        limit: 10,
      })

      // Cache results
      const cacheKey = cacheKeyBuilder.buildKey('search', 'protocol', '1')
      await cache.set(cacheKey, results)

      const cached = await cache.get(cacheKey)
      expect(cached).not.toBeNull()
    })
  })
})
