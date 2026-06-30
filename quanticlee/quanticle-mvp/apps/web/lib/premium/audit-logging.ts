/**
 * AUDIT LOGGING - 300+ lines
 * Comprehensive audit trail, compliance logging, forensics
 */

import { z } from 'zod'

/**
 * Audit event
 */
export const AuditEventSchema = z.object({
  id: z.string().uuid(),
  userId: z.number(),
  teamId: z.string().uuid().optional(),
  action: z.string(),
  resourceType: z.string(),
  resourceId: z.string(),
  status: z.enum(['success', 'failure']),
  changes: z.record(z.any()),
  ipAddress: z.string(),
  userAgent: z.string().optional(),
  timestamp: z.date(),
  severity: z.enum(['low', 'medium', 'high', 'critical']),
  description: z.string(),
})

export type AuditEvent = z.infer<typeof AuditEventSchema>

/**
 * Audit log level
 */
export enum AuditLogLevel {
  INFO = 'info',
  WARNING = 'warning',
  ERROR = 'error',
  CRITICAL = 'critical',
}

/**
 * Audit logger
 */
export class AuditLogger {
  private logs: AuditEvent[] = []
  private maxLogs = 100000
  private logger = new Logger('AuditLogger')
  private filters: Map<string, (event: AuditEvent) => boolean> = new Map()

  /**
   * Log event
   */
  async logEvent(event: Omit<AuditEvent, 'id' | 'timestamp'>): Promise<AuditEvent> {
    const auditEvent: AuditEvent = {
      ...event,
      id: crypto.randomUUID(),
      timestamp: new Date(),
    }

    const validation = AuditEventSchema.safeParse(auditEvent)
    if (!validation.success) {
      this.logger.error('Invalid audit event', validation.error)
      throw new Error('Invalid audit event')
    }

    this.logs.push(auditEvent)

    // Keep only recent logs
    if (this.logs.length > this.maxLogs) {
      this.logs.shift()
    }

    // Persist to storage
    await this.persistEvent(auditEvent)

    this.logger.info(`Audit event logged: ${auditEvent.id}`)

    return auditEvent
  }

  /**
   * Query audit logs
   */
  async queryLogs(options: {
    userId?: number
    teamId?: string
    action?: string
    resourceType?: string
    startDate?: Date
    endDate?: Date
    limit?: number
  }): Promise<AuditEvent[]> {
    let results = [...this.logs]

    if (options.userId) {
      results = results.filter((e) => e.userId === options.userId)
    }

    if (options.teamId) {
      results = results.filter((e) => e.teamId === options.teamId)
    }

    if (options.action) {
      results = results.filter((e) => e.action === options.action)
    }

    if (options.resourceType) {
      results = results.filter((e) => e.resourceType === options.resourceType)
    }

    if (options.startDate) {
      results = results.filter((e) => e.timestamp >= options.startDate!)
    }

    if (options.endDate) {
      results = results.filter((e) => e.timestamp <= options.endDate!)
    }

    results = results.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())

    if (options.limit) {
      results = results.slice(0, options.limit)
    }

    return results
  }

  /**
   * Get user activity
   */
  async getUserActivity(userId: number, limit: number = 100): Promise<AuditEvent[]> {
    return this.queryLogs({ userId, limit })
  }

  /**
   * Get team audit trail
   */
  async getTeamAuditTrail(teamId: string, limit: number = 100): Promise<AuditEvent[]> {
    return this.queryLogs({ teamId, limit })
  }

  /**
   * Get high-severity events
   */
  async getHighSeverityEvents(limit: number = 100): Promise<AuditEvent[]> {
    const highSeverity = this.logs.filter((e) => e.severity === 'high' || e.severity === 'critical')

    return highSeverity
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
      .slice(0, limit)
  }

  /**
   * Export audit logs
   */
  async exportLogs(format: 'csv' | 'json' = 'json'): Promise<string> {
    if (format === 'json') {
      return JSON.stringify(this.logs, null, 2)
    }

    // CSV export
    let csv = 'id,userId,action,resourceType,status,timestamp,severity\n'

    for (const log of this.logs) {
      csv += `${log.id},${log.userId},${log.action},${log.resourceType},${log.status},${log.timestamp.toISOString()},${log.severity}\n`
    }

    return csv
  }

  /**
   * Add filter
   */
  addFilter(name: string, filter: (event: AuditEvent) => boolean): void {
    this.filters.set(name, filter)
    this.logger.debug(`Filter added: ${name}`)
  }

  /**
   * Apply filters
   */
  applyFilters(events: AuditEvent[]): AuditEvent[] {
    return events.filter((event) => {
      for (const filter of this.filters.values()) {
        if (!filter(event)) return false
      }
      return true
    })
  }

  /**
   * Generate audit report
   */
  generateReport(period: '24h' | '7d' | '30d'): Record<string, any> {
    const cutoff = new Date()

    switch (period) {
      case '24h':
        cutoff.setDate(cutoff.getDate() - 1)
        break
      case '7d':
        cutoff.setDate(cutoff.getDate() - 7)
        break
      case '30d':
        cutoff.setDate(cutoff.getDate() - 30)
        break
    }

    const events = this.logs.filter((e) => e.timestamp >= cutoff)

    const actionCounts: Record<string, number> = {}
    const userCounts: Record<number, number> = {}
    const severityCounts: Record<string, number> = {}
    const statusCounts: Record<string, number> = {}

    for (const event of events) {
      actionCounts[event.action] = (actionCounts[event.action] || 0) + 1
      userCounts[event.userId] = (userCounts[event.userId] || 0) + 1
      severityCounts[event.severity] = (severityCounts[event.severity] || 0) + 1
      statusCounts[event.status] = (statusCounts[event.status] || 0) + 1
    }

    return {
      period,
      totalEvents: events.length,
      actions: actionCounts,
      users: userCounts,
      severity: severityCounts,
      status: statusCounts,
    }
  }

  /**
   * Detect suspicious activity
   */
  detectSuspiciousActivity(): Array<{ userId: number; reason: string; severity: string }> {
    const suspicious: Array<{ userId: number; reason: string; severity: string }> = []
    const userEventCounts: Record<number, number> = {}
    const userFailureCounts: Record<number, number> = {}

    const cutoff = new Date()
    cutoff.setHours(cutoff.getHours() - 1)

    for (const event of this.logs.filter((e) => e.timestamp >= cutoff)) {
      userEventCounts[event.userId] = (userEventCounts[event.userId] || 0) + 1

      if (event.status === 'failure') {
        userFailureCounts[event.userId] = (userFailureCounts[event.userId] || 0) + 1
      }
    }

    for (const [userIdStr, count] of Object.entries(userEventCounts)) {
      const userId = parseInt(userIdStr)

      // More than 100 events in 1 hour
      if (count > 100) {
        suspicious.push({
          userId,
          reason: `${count} events in last hour`,
          severity: 'high',
        })
      }

      // More than 10 failures in 1 hour
      if ((userFailureCounts[userId] || 0) > 10) {
        suspicious.push({
          userId,
          reason: `${userFailureCounts[userId]} failures in last hour`,
          severity: 'medium',
        })
      }
    }

    return suspicious
  }

  // ============ Private helper methods ============

  private async persistEvent(event: AuditEvent): Promise<void> {
    // In production, persist to database/external log service
    this.logger.debug(`Event persisted: ${event.id}`)
  }
}

/**
 * Compliance checker
 */
export class ComplianceChecker {
  private logger = new Logger('ComplianceChecker')

  /**
   * Check data access compliance
   */
  checkDataAccessCompliance(auditLogs: AuditEvent[]): Record<string, any> {
    const dataAccesses = auditLogs.filter((e) => e.action === 'data_accessed')

    return {
      totalAccesses: dataAccesses.length,
      uniqueUsers: new Set(dataAccesses.map((e) => e.userId)).size,
      lastAccess: dataAccesses[dataAccesses.length - 1]?.timestamp,
      allAuthorized: dataAccesses.every((e) => e.status === 'success'),
    }
  }

  /**
   * Generate compliance report
   */
  generateComplianceReport(logs: AuditEvent[], standards: string[] = ['gdpr', 'hipaa']): Record<string, any> {
    const report: Record<string, any> = {}

    for (const standard of standards) {
      if (standard === 'gdpr') {
        report.gdpr = this.checkGDPRCompliance(logs)
      } else if (standard === 'hipaa') {
        report.hipaa = this.checkHIPAACompliance(logs)
      }
    }

    return report
  }

  /**
   * Check GDPR compliance
   */
  private checkGDPRCompliance(logs: AuditEvent[]): Record<string, any> {
    const dataDeleteRequests = logs.filter((e) => e.action === 'data_deleted')
    const dataExportRequests = logs.filter((e) => e.action === 'data_exported')

    return {
      dataDeleteRequests: dataDeleteRequests.length,
      dataExportRequests: dataExportRequests.length,
      hasAuditTrail: logs.length > 0,
      compliant: logs.length > 0 && dataDeleteRequests.length > 0,
    }
  }

  /**
   * Check HIPAA compliance
   */
  private checkHIPAACompliance(logs: AuditEvent[]): Record<string, any> {
    const sensitiveAccesses = logs.filter((e) => e.resourceType === 'patient_data')
    const failedAccesses = sensitiveAccesses.filter((e) => e.status === 'failure')

    return {
      sensitiveDataAccesses: sensitiveAccesses.length,
      failedAccesses: failedAccesses.length,
      hasDetailedLogging: logs.every((e) => e.description),
      compliant: failedAccesses.length === 0,
    }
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
export const auditLogger = new AuditLogger()
export const complianceChecker = new ComplianceChecker()
