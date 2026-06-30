/**
 * DASHBOARD & ANALYTICS - 350+ lines
 * User analytics, usage metrics, insights, dashboard data
 * Production-grade analytics and reporting
 */

import { z } from 'zod'

/**
 * User event schema
 */
export const UserEventSchema = z.object({
  id: z.string().uuid(),
  userId: z.number(),
  eventType: z.enum(['login', 'protocol_created', 'simulation_run', 'export', 'share', 'collaborate']),
  metadata: z.record(z.any()),
  timestamp: z.date(),
  sessionId: z.string(),
})

export type UserEvent = z.infer<typeof UserEventSchema>

/**
 * Usage metric
 */
export interface UsageMetric {
  date: Date
  protocolsCreated: number
  simulationsRun: number
  annotationsAdded: number
  exports: number
  collaborators: number
  activeUsers: number
}

/**
 * Dashboard data
 */
export interface DashboardData {
  totalUsers: number
  activeUsers: number
  protocols: number
  simulations: number
  annotations: number
  teams: number
  avgSessionDuration: number
  retentionRate: number
  features: Record<string, any>
}

/**
 * Analytics engine
 */
export class AnalyticsEngine {
  private events: UserEvent[] = []
  private metrics: Map<string, UsageMetric> = new Map()
  private logger = new Logger('AnalyticsEngine')
  private maxEvents = 100000

  /**
   * Track user event
   */
  async trackEvent(event: Omit<UserEvent, 'id'>): Promise<UserEvent> {
    const userEvent: UserEvent = {
      ...event,
      id: crypto.randomUUID(),
    }

    const validation = UserEventSchema.safeParse(userEvent)
    if (!validation.success) {
      this.logger.error('Invalid event', validation.error)
      throw new Error('Invalid event')
    }

    this.events.push(userEvent)

    // Keep only recent events
    if (this.events.length > this.maxEvents) {
      this.events.shift()
    }

    this.logger.debug(`Event tracked: ${event.eventType}`)

    return userEvent
  }

  /**
   * Get user events
   */
  getUserEvents(userId: number, limit: number = 100): UserEvent[] {
    return this.events
      .filter((e) => e.userId === userId)
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
      .slice(0, limit)
  }

  /**
   * Get events by type
   */
  getEventsByType(eventType: string): UserEvent[] {
    return this.events.filter((e) => e.eventType === eventType)
  }

  /**
   * Calculate daily metrics
   */
  calculateDailyMetrics(date: Date): UsageMetric {
    const startOfDay = new Date(date)
    startOfDay.setHours(0, 0, 0, 0)

    const endOfDay = new Date(date)
    endOfDay.setHours(23, 59, 59, 999)

    const dayEvents = this.events.filter((e) => e.timestamp >= startOfDay && e.timestamp <= endOfDay)

    const metric: UsageMetric = {
      date,
      protocolsCreated: dayEvents.filter((e) => e.eventType === 'protocol_created').length,
      simulationsRun: dayEvents.filter((e) => e.eventType === 'simulation_run').length,
      annotationsAdded: dayEvents.filter((e) => e.eventType === 'annotate').length,
      exports: dayEvents.filter((e) => e.eventType === 'export').length,
      collaborators: new Set(dayEvents.filter((e) => e.eventType === 'collaborate').map((e) => e.userId)).size,
      activeUsers: new Set(dayEvents.map((e) => e.userId)).size,
    }

    const dateKey = date.toISOString().split('T')[0]
    this.metrics.set(dateKey, metric)

    return metric
  }

  /**
   * Get metrics for period
   */
  getMetricsForPeriod(startDate: Date, endDate: Date): UsageMetric[] {
    const metrics: UsageMetric[] = []
    const current = new Date(startDate)

    while (current <= endDate) {
      const dateKey = current.toISOString().split('T')[0]
      let metric = this.metrics.get(dateKey)

      if (!metric) {
        metric = this.calculateDailyMetrics(current)
      }

      metrics.push(metric)
      current.setDate(current.getDate() + 1)
    }

    return metrics
  }

  /**
   * Get retention rate
   */
  calculateRetentionRate(days: number = 7): number {
    const now = new Date()
    const pastDate = new Date(now)
    pastDate.setDate(now.getDate() - days)

    const usersInPeriod = new Set(
      this.events
        .filter((e) => e.timestamp >= pastDate && e.timestamp <= now)
        .map((e) => e.userId)
    )

    const daysAgo = new Date(pastDate)
    daysAgo.setDate(pastDate.getDate() - 1)

    const usersInPastPeriod = new Set(
      this.events
        .filter((e) => e.timestamp >= daysAgo && e.timestamp < pastDate)
        .map((e) => e.userId)
    )

    if (usersInPastPeriod.size === 0) return 0

    const retained = Array.from(usersInPeriod).filter((u) => usersInPastPeriod.has(u)).length

    return (retained / usersInPastPeriod.size) * 100
  }

  /**
   * Calculate average session duration
   */
  calculateAvgSessionDuration(): number {
    const sessions: Map<string, { start: Date; end: Date }> = new Map()

    for (const event of this.events) {
      const key = `${event.userId}-${event.sessionId}`

      if (!sessions.has(key)) {
        sessions.set(key, { start: event.timestamp, end: event.timestamp })
      } else {
        const session = sessions.get(key)!
        if (event.timestamp > session.end) {
          session.end = event.timestamp
        }
      }
    }

    const durations = Array.from(sessions.values()).map((s) => s.end.getTime() - s.start.getTime())

    if (durations.length === 0) return 0

    return durations.reduce((a, b) => a + b, 0) / durations.length / 1000 // seconds
  }

  /**
   * Get user cohort analysis
   */
  getCohortAnalysis(cohortSize: number = 10): Record<string, any> {
    const users = new Map<number, Date[]>()

    for (const event of this.events) {
      if (!users.has(event.userId)) {
        users.set(event.userId, [])
      }
      users.get(event.userId)!.push(event.timestamp)
    }

    const cohorts: Record<string, any> = {}

    for (const [userId, timestamps] of users) {
      if (timestamps.length === 0) continue

      const firstEventDate = new Date(Math.min(...timestamps.map((t) => t.getTime())))
      const cohortKey = firstEventDate.toISOString().split('T')[0]

      if (!cohorts[cohortKey]) {
        cohorts[cohortKey] = { users: 0, events: 0 }
      }

      cohorts[cohortKey].users++
      cohorts[cohortKey].events += timestamps.length
    }

    return cohorts
  }

  /**
   * Get feature usage
   */
  getFeatureUsage(): Record<string, number> {
    const usage: Record<string, number> = {}

    for (const event of this.events) {
      usage[event.eventType] = (usage[event.eventType] || 0) + 1
    }

    return usage
  }

  /**
   * Get trending features
   */
  getTrendingFeatures(days: number = 7): Array<{ feature: string; growth: number }> {
    const now = new Date()
    const pastDate = new Date(now)
    pastDate.setDate(now.getDate() - days)

    const periodUsage: Record<string, number> = {}
    const previousUsage: Record<string, number> = {}

    for (const event of this.events) {
      if (event.timestamp >= pastDate) {
        periodUsage[event.eventType] = (periodUsage[event.eventType] || 0) + 1
      } else {
        previousUsage[event.eventType] = (previousUsage[event.eventType] || 0) + 1
      }
    }

    const trending = Object.entries(periodUsage).map(([feature, current]) => {
      const previous = previousUsage[feature] || 0
      const growth = previous === 0 ? 100 : ((current - previous) / previous) * 100

      return { feature, growth: Math.round(growth * 100) / 100 }
    })

    return trending.sort((a, b) => b.growth - a.growth)
  }

  /**
   * Generate dashboard data
   */
  generateDashboardData(teamId: string): DashboardData {
    const allUsers = new Set(this.events.map((e) => e.userId))
    const last30Days = new Date()
    last30Days.setDate(last30Days.getDate() - 30)

    const activeUsersLast30 = new Set(
      this.events.filter((e) => e.timestamp >= last30Days).map((e) => e.userId)
    )

    const features = this.getFeatureUsage()

    return {
      totalUsers: allUsers.size,
      activeUsers: activeUsersLast30.size,
      protocols: features['protocol_created'] || 0,
      simulations: features['simulation_run'] || 0,
      annotations: features['annotate'] || 0,
      teams: 1, // Would need actual team data
      avgSessionDuration: Math.round(this.calculateAvgSessionDuration()),
      retentionRate: Math.round(this.calculateRetentionRate() * 100) / 100,
      features,
    }
  }

  /**
   * Export analytics data
   */
  exportToCSV(): string {
    let csv = 'timestamp,userId,eventType,sessionId\n'

    for (const event of this.events) {
      csv += `${event.timestamp.toISOString()},${event.userId},${event.eventType},${event.sessionId}\n`
    }

    return csv
  }

  /**
   * Get total events
   */
  getTotalEvents(): number {
    return this.events.length
  }
}

/**
 * Insights generator
 */
export class InsightsGenerator {
  private logger = new Logger('InsightsGenerator')

  /**
   * Generate insights from analytics
   */
  generateInsights(dashboardData: DashboardData): Array<{ title: string; description: string; priority: 'high' | 'medium' | 'low' }> {
    const insights: Array<{ title: string; description: string; priority: 'high' | 'medium' | 'low' }> = []

    // Low retention
    if (dashboardData.retentionRate < 50) {
      insights.push({
        title: 'Low User Retention',
        description: `Only ${dashboardData.retentionRate}% of users return after 7 days. Consider improving onboarding.`,
        priority: 'high',
      })
    }

    // High simulation activity
    if (dashboardData.simulations > dashboardData.protocols * 2) {
      insights.push({
        title: 'High Simulation Activity',
        description: 'Users are heavily using the simulation feature. Consider adding more simulation options.',
        priority: 'medium',
      })
    }

    // Low collaboration
    if (!dashboardData.features['collaborate'] || dashboardData.features['collaborate'] < dashboardData.protocols * 0.1) {
      insights.push({
        title: 'Low Collaboration Usage',
        description: 'Collaboration features are underutilized. Promote team features to increase engagement.',
        priority: 'medium',
      })
    }

    // High export usage
    if (dashboardData.features['export'] && dashboardData.features['export'] > dashboardData.protocols * 0.5) {
      insights.push({
        title: 'High Export Demand',
        description: 'Users frequently export protocols. Consider premium export features.',
        priority: 'low',
      })
    }

    return insights.sort((a, b) => {
      const priorityMap = { high: 0, medium: 1, low: 2 }
      return priorityMap[a.priority] - priorityMap[b.priority]
    })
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
 * Export singletons
 */
export const analyticsEngine = new AnalyticsEngine()
export const insightsGenerator = new InsightsGenerator()
