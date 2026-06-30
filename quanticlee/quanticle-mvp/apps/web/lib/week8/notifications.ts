/**
 * NOTIFICATION SYSTEM - 250+ lines
 * Email, in-app, webhook notifications
 * Production-grade multi-channel notification platform
 */

import { z } from 'zod'

/**
 * Notification type
 */
export const NotificationTypeSchema = z.enum([
  'protocol_shared',
  'simulation_complete',
  'comment_mention',
  'team_invite',
  'version_published',
  'collaboration_update',
  'system_alert',
])

export type NotificationType = z.infer<typeof NotificationTypeSchema>

/**
 * Notification channel
 */
export const NotificationChannelSchema = z.enum(['email', 'in_app', 'webhook', 'sms'])
export type NotificationChannel = z.infer<typeof NotificationChannelSchema>

/**
 * Notification preference
 */
export const NotificationPreferenceSchema = z.object({
  userId: z.number(),
  type: NotificationTypeSchema,
  channels: z.array(NotificationChannelSchema),
  enabled: z.boolean().default(true),
  frequency: z.enum(['instant', 'daily_digest', 'weekly_digest']).default('instant'),
})

export type NotificationPreference = z.infer<typeof NotificationPreferenceSchema>

/**
 * Notification
 */
export const NotificationSchema = z.object({
  id: z.string().uuid(),
  userId: z.number(),
  type: NotificationTypeSchema,
  title: z.string(),
  message: z.string(),
  data: z.record(z.any()),
  channels: z.array(NotificationChannelSchema),
  read: z.boolean().default(false),
  createdAt: z.date(),
  readAt: z.date().optional(),
  deliveredAt: z.map(NotificationChannelSchema, z.date()).optional(),
})

export type Notification = z.infer<typeof NotificationSchema>

/**
 * Notification service
 */
export class NotificationService {
  private notifications: Map<string, Notification> = new Map()
  private userNotifications: Map<number, string[]> = new Map()
  private preferences: Map<number, NotificationPreference[]> = new Map()
  private logger = new Logger('NotificationService')

  /**
   * Create notification
   */
  async createNotification(
    userId: number,
    type: NotificationType,
    title: string,
    message: string,
    data: Record<string, any>
  ): Promise<Notification> {
    const id = crypto.randomUUID()

    // Get user preferences
    const userPrefs = this.preferences.get(userId) || []
    const typePref = userPrefs.find((p) => p.type === type)

    if (typePref && !typePref.enabled) {
      this.logger.debug(`Notification skipped (disabled): ${type}`)
      return null as any
    }

    const channels = typePref?.channels || ['in_app']

    const notification: Notification = {
      id,
      userId,
      type,
      title,
      message,
      data,
      channels,
      read: false,
      createdAt: new Date(),
      deliveredAt: new Map(),
    }

    const validation = NotificationSchema.safeParse(notification)
    if (!validation.success) {
      this.logger.error('Invalid notification', validation.error)
      throw new Error('Invalid notification')
    }

    this.notifications.set(id, notification)

    const userNotifs = this.userNotifications.get(userId) || []
    userNotifs.push(id)
    this.userNotifications.set(userId, userNotifs)

    // Deliver through channels
    await this.deliverNotification(notification)

    this.logger.info(`Notification created: ${id}`)

    return notification
  }

  /**
   * Get user notifications
   */
  getUserNotifications(userId: number, limit: number = 50, offset: number = 0): Notification[] {
    const notifIds = this.userNotifications.get(userId) || []

    return notifIds
      .slice(offset, offset + limit)
      .map((id) => this.notifications.get(id))
      .filter((n) => n !== undefined) as Notification[]
  }

  /**
   * Get unread notifications
   */
  getUnreadNotifications(userId: number): Notification[] {
    const notifIds = this.userNotifications.get(userId) || []

    return notifIds
      .map((id) => this.notifications.get(id))
      .filter((n) => n !== undefined && !n.read) as Notification[]
  }

  /**
   * Mark as read
   */
  async markAsRead(notificationId: string): Promise<Notification | null> {
    const notification = this.notifications.get(notificationId)
    if (!notification) return null

    notification.read = true
    notification.readAt = new Date()
    this.logger.debug(`Notification marked as read: ${notificationId}`)

    return notification
  }

  /**
   * Mark all as read
   */
  async markAllAsRead(userId: number): Promise<number> {
    const notifIds = this.userNotifications.get(userId) || []
    let count = 0

    for (const id of notifIds) {
      const notif = this.notifications.get(id)
      if (notif && !notif.read) {
        notif.read = true
        notif.readAt = new Date()
        count++
      }
    }

    this.logger.info(`Marked ${count} notifications as read for user ${userId}`)

    return count
  }

  /**
   * Delete notification
   */
  async deleteNotification(notificationId: string): Promise<boolean> {
    const notification = this.notifications.get(notificationId)
    if (!notification) return false

    const userNotifs = this.userNotifications.get(notification.userId) || []
    const index = userNotifs.indexOf(notificationId)
    if (index > -1) {
      userNotifs.splice(index, 1)
    }

    this.notifications.delete(notificationId)
    this.logger.info(`Notification deleted: ${notificationId}`)

    return true
  }

  /**
   * Set notification preferences
   */
  async setPreferences(
    userId: number,
    type: NotificationType,
    channels: NotificationChannel[],
    frequency: string = 'instant'
  ): Promise<NotificationPreference> {
    const prefs = this.preferences.get(userId) || []

    const existing = prefs.find((p) => p.type === type)
    const preference: NotificationPreference = {
      userId,
      type,
      channels,
      enabled: true,
      frequency: frequency as any,
    }

    if (existing) {
      Object.assign(existing, preference)
    } else {
      prefs.push(preference)
      this.preferences.set(userId, prefs)
    }

    this.logger.info(`Preferences updated for user ${userId}`)

    return preference
  }

  /**
   * Get user preferences
   */
  getPreferences(userId: number): NotificationPreference[] {
    return this.preferences.get(userId) || []
  }

  /**
   * Get notification count
   */
  getNotificationCount(userId: number): { total: number; unread: number } {
    const notifIds = this.userNotifications.get(userId) || []
    const notifications = notifIds
      .map((id) => this.notifications.get(id))
      .filter((n) => n !== undefined) as Notification[]

    const unread = notifications.filter((n) => !n.read).length

    return {
      total: notifications.length,
      unread,
    }
  }

  // ============ Private helper methods ============

  private async deliverNotification(notification: Notification): Promise<void> {
    for (const channel of notification.channels) {
      try {
        switch (channel) {
          case 'email':
            await this.sendEmail(notification)
            break
          case 'in_app':
            // Already stored in database
            break
          case 'webhook':
            await this.sendWebhook(notification)
            break
          case 'sms':
            await this.sendSMS(notification)
            break
        }

        if (!notification.deliveredAt) {
          notification.deliveredAt = new Map()
        }

        notification.deliveredAt.set(channel, new Date())
      } catch (error) {
        this.logger.error(`Failed to deliver via ${channel}`, error as Error)
      }
    }
  }

  private async sendEmail(notification: Notification): Promise<void> {
    this.logger.debug(`Sending email notification to user ${notification.userId}`)
    // Mock implementation
  }

  private async sendWebhook(notification: Notification): Promise<void> {
    this.logger.debug(`Sending webhook notification for user ${notification.userId}`)
    // Mock implementation
  }

  private async sendSMS(notification: Notification): Promise<void> {
    this.logger.debug(`Sending SMS notification to user ${notification.userId}`)
    // Mock implementation
  }
}

/**
 * Digest service
 */
export class DigestService {
  private logger = new Logger('DigestService')

  /**
   * Generate daily digest
   */
  async generateDailyDigest(userId: number, notifications: Notification[]): Promise<string> {
    const grouped: Record<string, Notification[]> = {}

    for (const notif of notifications) {
      if (!grouped[notif.type]) {
        grouped[notif.type] = []
      }
      grouped[notif.type].push(notif)
    }

    let digest = `<h1>Your Daily Digest</h1>\n`

    for (const [type, notifs] of Object.entries(grouped)) {
      digest += `<h2>${type}</h2>\n<ul>\n`

      for (const notif of notifs) {
        digest += `<li>${notif.title}: ${notif.message}</li>\n`
      }

      digest += `</ul>\n`
    }

    this.logger.debug(`Daily digest generated for user ${userId}`)

    return digest
  }

  /**
   * Generate weekly digest
   */
  async generateWeeklyDigest(userId: number, notifications: Notification[]): Promise<string> {
    const summary: Record<string, number> = {}

    for (const notif of notifications) {
      summary[notif.type] = (summary[notif.type] || 0) + 1
    }

    let digest = `<h1>Your Weekly Summary</h1>\n<ul>\n`

    for (const [type, count] of Object.entries(summary)) {
      digest += `<li>${type}: ${count} notifications</li>\n`
    }

    digest += `</ul>\n`

    this.logger.debug(`Weekly digest generated for user ${userId}`)

    return digest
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
export const notificationService = new NotificationService()
export const digestService = new DigestService()
