/**
 * PREMIUM FEATURES - 350+ lines
 * Premium tier functionality, advanced features, enterprise capabilities
 */

import { z } from 'zod'

/**
 * Subscription plan
 */
export const SubscriptionPlanSchema = z.enum(['free', 'pro', 'enterprise', 'custom'])
export type SubscriptionPlan = z.infer<typeof SubscriptionPlanSchema>

/**
 * Feature availability
 */
export const FeatureAvailabilitySchema = z.object({
  plan: SubscriptionPlanSchema,
  maxProtocols: z.number(),
  maxSimulations: z.number().nullable(),
  maxTeamMembers: z.number().nullable(),
  maxStorageGB: z.number(),
  advancedAnalytics: z.boolean(),
  customBranding: z.boolean(),
  apiAccess: z.boolean(),
  webhooks: z.boolean(),
  sso: z.boolean(),
  auditLog: z.boolean(),
  prioritySupport: z.boolean(),
  dataExport: z.boolean(),
  customIntegrations: z.number().default(0),
  concurrentSimulations: z.number().default(1),
  gpuAccess: z.boolean().default(false),
})

export type FeatureAvailability = z.infer<typeof FeatureAvailabilitySchema>

/**
 * Subscription
 */
export const SubscriptionSchema = z.object({
  id: z.string().uuid(),
  teamId: z.string().uuid(),
  plan: SubscriptionPlanSchema,
  status: z.enum(['active', 'inactive', 'cancelled', 'suspended']),
  startDate: z.date(),
  renewalDate: z.date().nullable(),
  cancelledDate: z.date().nullable(),
  stripeCustomerId: z.string().optional(),
  stripeSubscriptionId: z.string().optional(),
  monthlyPrice: z.number(),
  annualPrice: z.number().nullable(),
  billingCycle: z.enum(['monthly', 'annual']),
})

export type Subscription = z.infer<typeof SubscriptionSchema>

/**
 * Premium feature manager
 */
export class PremiumFeatureManager {
  private features: Map<SubscriptionPlan, FeatureAvailability> = new Map([
    [
      'free',
      {
        plan: 'free',
        maxProtocols: 5,
        maxSimulations: 10,
        maxTeamMembers: 1,
        maxStorageGB: 1,
        advancedAnalytics: false,
        customBranding: false,
        apiAccess: false,
        webhooks: false,
        sso: false,
        auditLog: false,
        prioritySupport: false,
        dataExport: false,
        concurrentSimulations: 1,
        gpuAccess: false,
      },
    ],
    [
      'pro',
      {
        plan: 'pro',
        maxProtocols: 100,
        maxSimulations: 1000,
        maxTeamMembers: 10,
        maxStorageGB: 100,
        advancedAnalytics: true,
        customBranding: false,
        apiAccess: true,
        webhooks: true,
        sso: false,
        auditLog: false,
        prioritySupport: false,
        dataExport: true,
        concurrentSimulations: 5,
        gpuAccess: false,
      },
    ],
    [
      'enterprise',
      {
        plan: 'enterprise',
        maxProtocols: null,
        maxSimulations: null,
        maxTeamMembers: null,
        maxStorageGB: 1000,
        advancedAnalytics: true,
        customBranding: true,
        apiAccess: true,
        webhooks: true,
        sso: true,
        auditLog: true,
        prioritySupport: true,
        dataExport: true,
        concurrentSimulations: 50,
        gpuAccess: true,
        customIntegrations: 10,
      },
    ],
  ])

  private subscriptions: Map<string, Subscription> = new Map()
  private teamSubscriptions: Map<string, string> = new Map()
  private logger = new Logger('PremiumFeatureManager')

  /**
   * Get feature availability
   */
  getFeatures(plan: SubscriptionPlan): FeatureAvailability | null {
    return this.features.get(plan) || null
  }

  /**
   * Check feature access
   */
  hasFeature(plan: SubscriptionPlan, feature: keyof FeatureAvailability): boolean {
    const features = this.features.get(plan)
    if (!features) return false

    const value = features[feature]
    if (typeof value === 'boolean') return value
    if (typeof value === 'number') return value > 0
    return false
  }

  /**
   * Create subscription
   */
  async createSubscription(
    teamId: string,
    plan: SubscriptionPlan,
    billingCycle: 'monthly' | 'annual'
  ): Promise<Subscription> {
    const id = crypto.randomUUID()
    const now = new Date()
    const renewalDate = new Date(now)

    if (billingCycle === 'monthly') {
      renewalDate.setMonth(renewalDate.getMonth() + 1)
    } else {
      renewalDate.setFullYear(renewalDate.getFullYear() + 1)
    }

    const pricing = this.getPricing(plan)

    const subscription: Subscription = {
      id,
      teamId,
      plan,
      status: 'active',
      startDate: now,
      renewalDate,
      cancelledDate: null,
      monthlyPrice: pricing.monthly,
      annualPrice: pricing.annual,
      billingCycle,
    }

    const validation = SubscriptionSchema.safeParse(subscription)
    if (!validation.success) {
      throw new Error('Invalid subscription')
    }

    this.subscriptions.set(id, subscription)
    this.teamSubscriptions.set(teamId, id)
    this.logger.info(`Subscription created: ${id}`)

    return subscription
  }

  /**
   * Get team subscription
   */
  getTeamSubscription(teamId: string): Subscription | null {
    const subscriptionId = this.teamSubscriptions.get(teamId)
    return subscriptionId ? this.subscriptions.get(subscriptionId) || null : null
  }

  /**
   * Upgrade subscription
   */
  async upgradeSubscription(teamId: string, newPlan: SubscriptionPlan): Promise<Subscription | null> {
    const subscription = this.getTeamSubscription(teamId)
    if (!subscription) return null

    subscription.plan = newPlan
    this.logger.info(`Subscription upgraded: ${subscription.id} -> ${newPlan}`)

    return subscription
  }

  /**
   * Cancel subscription
   */
  async cancelSubscription(teamId: string): Promise<boolean> {
    const subscription = this.getTeamSubscription(teamId)
    if (!subscription) return false

    subscription.status = 'cancelled'
    subscription.cancelledDate = new Date()
    this.logger.info(`Subscription cancelled: ${subscription.id}`)

    return true
  }

  /**
   * Check usage limits
   */
  checkUsageLimit(
    plan: SubscriptionPlan,
    metric: 'protocols' | 'simulations' | 'storage' | 'teamMembers',
    currentUsage: number
  ): { allowed: boolean; limit: number | null; remaining: number | null } {
    const features = this.features.get(plan)
    if (!features) {
      return { allowed: false, limit: 0, remaining: 0 }
    }

    let limit: number | null = null
    switch (metric) {
      case 'protocols':
        limit = features.maxProtocols
        break
      case 'simulations':
        limit = features.maxSimulations
        break
      case 'storage':
        limit = features.maxStorageGB
        break
      case 'teamMembers':
        limit = features.maxTeamMembers
        break
    }

    const allowed = limit === null || currentUsage < limit
    const remaining = limit === null ? null : Math.max(0, limit - currentUsage)

    return { allowed, limit, remaining }
  }

  /**
   * Get pricing for plan
   */
  private getPricing(plan: SubscriptionPlan): { monthly: number; annual: number | null } {
    const pricing: Record<SubscriptionPlan, { monthly: number; annual: number | null }> = {
      free: { monthly: 0, annual: null },
      pro: { monthly: 29, annual: 290 },
      enterprise: { monthly: 299, annual: 2990 },
      custom: { monthly: 0, annual: null },
    }
    return pricing[plan]
  }
}

/**
 * Usage tracker
 */
export class UsageTracker {
  private usage: Map<string, Record<string, number>> = new Map()
  private logger = new Logger('UsageTracker')

  /**
   * Record usage
   */
  recordUsage(teamId: string, metric: string, amount: number = 1): void {
    if (!this.usage.has(teamId)) {
      this.usage.set(teamId, {})
    }

    const teamUsage = this.usage.get(teamId)!
    teamUsage[metric] = (teamUsage[metric] || 0) + amount

    this.logger.debug(`Usage recorded: ${teamId} - ${metric} = ${amount}`)
  }

  /**
   * Get usage
   */
  getUsage(teamId: string): Record<string, number> {
    return this.usage.get(teamId) || {}
  }

  /**
   * Reset usage (monthly)
   */
  resetUsage(teamId: string, metric?: string): void {
    if (!this.usage.has(teamId)) return

    const teamUsage = this.usage.get(teamId)!
    if (metric) {
      delete teamUsage[metric]
    } else {
      this.usage.delete(teamId)
    }

    this.logger.info(`Usage reset: ${teamId}`)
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
export const premiumFeatureManager = new PremiumFeatureManager()
export const usageTracker = new UsageTracker()
