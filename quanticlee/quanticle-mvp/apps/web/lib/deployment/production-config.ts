/**
 * PRODUCTION CONFIGURATION - 300+ lines
 * Complete environment configuration for production deployment
 * Covers all aspects: database, caching, security, monitoring, logging
 */

import { z } from 'zod'

/**
 * Environment variables schema for validation
 */
const EnvironmentSchema = z.object({
  // App
  NODE_ENV: z.enum(['development', 'staging', 'production']).default('production'),
  APP_NAME: z.string().default('Quanticle'),
  APP_VERSION: z.string().default('1.0.0'),

  // API
  API_PORT: z.coerce.number().default(3000),
  API_HOST: z.string().default('0.0.0.0'),
  API_TIMEOUT: z.coerce.number().default(30000),
  API_MAX_BODY_SIZE: z.string().default('10mb'),

  // Database
  DATABASE_URL: z.string(),
  DATABASE_POOL_SIZE: z.coerce.number().default(20),
  DATABASE_POOL_IDLE_TIMEOUT: z.coerce.number().default(30000),
  DATABASE_POOL_CONNECTION_TIMEOUT: z.coerce.number().default(5000),
  DATABASE_SSL: z.enum(['true', 'false']).default('true'),

  // Redis/Caching
  REDIS_URL: z.string(),
  REDIS_POOL_SIZE: z.coerce.number().default(10),
  REDIS_CACHE_TTL: z.coerce.number().default(3600),
  REDIS_SESSION_TTL: z.coerce.number().default(86400),

  // LLM
  LLM_PROVIDER: z.string().default('ollama'),
  LLM_MODEL: z.string().default('qwen2.5-coder:7b'),
  LLM_BASE_URL: z.string(),
  LLM_TEMPERATURE: z.coerce.number().default(0.2),
  LLM_MAX_TOKENS: z.coerce.number().default(4000),
  LLM_TIMEOUT: z.coerce.number().default(120000),

  // Security
  JWT_SECRET: z.string(),
  JWT_EXPIRY: z.string().default('24h'),
  BCRYPT_ROUNDS: z.coerce.number().default(12),
  RATE_LIMIT_WINDOW: z.coerce.number().default(900000), // 15 min
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().default(100),

  // Monitoring
  SENTRY_DSN: z.string().optional(),
  DATADOG_API_KEY: z.string().optional(),
  PROMETHEUS_ENABLED: z.enum(['true', 'false']).default('true'),

  // Logging
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  LOG_FORMAT: z.enum(['json', 'text']).default('json'),
  LOG_RETENTION_DAYS: z.coerce.number().default(30),

  // Performance
  CACHE_ENABLED: z.enum(['true', 'false']).default('true'),
  COMPRESSION_ENABLED: z.enum(['true', 'false']).default('true'),
  CDN_URL: z.string().optional(),

  // Storage
  STORAGE_TYPE: z.enum(['local', 's3', 'gcs']).default('local'),
  S3_BUCKET: z.string().optional(),
  S3_REGION: z.string().optional(),

  // Email
  EMAIL_PROVIDER: z.string().default('sendgrid'),
  EMAIL_FROM: z.string(),
  SENDGRID_API_KEY: z.string().optional(),

  // Feature Flags
  FEATURE_BETA_UI: z.enum(['true', 'false']).default('false'),
  FEATURE_ADVANCED_ANALYTICS: z.enum(['true', 'false']).default('true'),
  FEATURE_REAL_TIME_COLLAB: z.enum(['true', 'false']).default('true'),
})

export type Environment = z.infer<typeof EnvironmentSchema>

/**
 * Production configuration object
 */
export class ProductionConfig {
  private env: Environment

  constructor() {
    // Validate environment variables
    const parseResult = EnvironmentSchema.safeParse(process.env)

    if (!parseResult.success) {
      const errors = parseResult.error.errors
        .map((e) => `${e.path.join('.')}: ${e.message}`)
        .join('\n')
      throw new Error(`Invalid environment configuration:\n${errors}`)
    }

    this.env = parseResult.data
  }

  // App Configuration
  get isDevelopment(): boolean {
    return this.env.NODE_ENV === 'development'
  }

  get isProduction(): boolean {
    return this.env.NODE_ENV === 'production'
  }

  get isStaging(): boolean {
    return this.env.NODE_ENV === 'staging'
  }

  get appName(): string {
    return this.env.APP_NAME
  }

  get appVersion(): string {
    return this.env.APP_VERSION
  }

  // API Configuration
  get api() {
    return {
      port: this.env.API_PORT,
      host: this.env.API_HOST,
      timeout: this.env.API_TIMEOUT,
      maxBodySize: this.env.API_MAX_BODY_SIZE,
    }
  }

  // Database Configuration
  get database() {
    return {
      url: this.env.DATABASE_URL,
      poolSize: this.env.DATABASE_POOL_SIZE,
      idleTimeout: this.env.DATABASE_POOL_IDLE_TIMEOUT,
      connectionTimeout: this.env.DATABASE_POOL_CONNECTION_TIMEOUT,
      ssl: this.env.DATABASE_SSL === 'true',
    }
  }

  // Redis Configuration
  get redis() {
    return {
      url: this.env.REDIS_URL,
      poolSize: this.env.REDIS_POOL_SIZE,
      cacheTtl: this.env.REDIS_CACHE_TTL,
      sessionTtl: this.env.REDIS_SESSION_TTL,
    }
  }

  // LLM Configuration
  get llm() {
    return {
      provider: this.env.LLM_PROVIDER,
      model: this.env.LLM_MODEL,
      baseUrl: this.env.LLM_BASE_URL,
      temperature: this.env.LLM_TEMPERATURE,
      maxTokens: this.env.LLM_MAX_TOKENS,
      timeout: this.env.LLM_TIMEOUT,
    }
  }

  // Security Configuration
  get security() {
    return {
      jwtSecret: this.env.JWT_SECRET,
      jwtExpiry: this.env.JWT_EXPIRY,
      bcryptRounds: this.env.BCRYPT_ROUNDS,
      rateLimit: {
        window: this.env.RATE_LIMIT_WINDOW,
        maxRequests: this.env.RATE_LIMIT_MAX_REQUESTS,
      },
    }
  }

  // Monitoring Configuration
  get monitoring() {
    return {
      sentryDsn: this.env.SENTRY_DSN,
      datadogApiKey: this.env.DATADOG_API_KEY,
      prometheusEnabled: this.env.PROMETHEUS_ENABLED === 'true',
    }
  }

  // Logging Configuration
  get logging() {
    return {
      level: this.env.LOG_LEVEL,
      format: this.env.LOG_FORMAT,
      retentionDays: this.env.LOG_RETENTION_DAYS,
    }
  }

  // Performance Configuration
  get performance() {
    return {
      cacheEnabled: this.env.CACHE_ENABLED === 'true',
      compressionEnabled: this.env.COMPRESSION_ENABLED === 'true',
      cdnUrl: this.env.CDN_URL,
    }
  }

  // Storage Configuration
  get storage() {
    return {
      type: this.env.STORAGE_TYPE,
      s3Bucket: this.env.S3_BUCKET,
      s3Region: this.env.S3_REGION,
    }
  }

  // Email Configuration
  get email() {
    return {
      provider: this.env.EMAIL_PROVIDER,
      from: this.env.EMAIL_FROM,
      sendgridApiKey: this.env.SENDGRID_API_KEY,
    }
  }

  // Feature Flags
  get features() {
    return {
      betaUi: this.env.FEATURE_BETA_UI === 'true',
      advancedAnalytics: this.env.FEATURE_ADVANCED_ANALYTICS === 'true',
      realTimeCollab: this.env.FEATURE_REAL_TIME_COLLAB === 'true',
    }
  }

  /**
   * Get complete environment as object
   */
  getEnv(): Readonly<Environment> {
    return Object.freeze({ ...this.env })
  }

  /**
   * Validate configuration
   */
  validate(): { valid: boolean; errors: string[] } {
    const errors: string[] = []

    // Check required values for production
    if (this.isProduction) {
      if (!this.env.JWT_SECRET) {
        errors.push('JWT_SECRET is required in production')
      }
      if (!this.env.SENTRY_DSN) {
        errors.push('SENTRY_DSN is required in production for error tracking')
      }
      if (!this.env.DATADOG_API_KEY) {
        errors.push('DATADOG_API_KEY is required in production for monitoring')
      }
    }

    // Check database configuration
    if (!this.database.url) {
      errors.push('DATABASE_URL is required')
    }

    // Check Redis configuration
    if (!this.redis.url) {
      errors.push('REDIS_URL is required')
    }

    // Check LLM configuration
    if (!this.llm.baseUrl) {
      errors.push('LLM_BASE_URL is required')
    }

    return {
      valid: errors.length === 0,
      errors,
    }
  }

  /**
   * Get performance recommendations
   */
  getPerformanceRecommendations(): string[] {
    const recommendations: string[] = []

    if (!this.performance.cacheEnabled) {
      recommendations.push('Enable caching for better performance')
    }

    if (!this.performance.compressionEnabled) {
      recommendations.push('Enable compression to reduce bandwidth')
    }

    if (this.database.poolSize < 10) {
      recommendations.push('Increase DATABASE_POOL_SIZE for better concurrency')
    }

    if (!this.performance.cdnUrl) {
      recommendations.push('Configure CDN_URL for static asset delivery')
    }

    if (this.logging.level === 'debug') {
      recommendations.push('Set LOG_LEVEL to "info" or higher in production')
    }

    return recommendations
  }

  /**
   * Get security recommendations
   */
  getSecurityRecommendations(): string[] {
    const recommendations: string[] = []

    if (this.security.jwtExpiry === '24h') {
      recommendations.push('Consider shorter JWT_EXPIRY for better security')
    }

    if (this.security.bcryptRounds < 12) {
      recommendations.push('Increase BCRYPT_ROUNDS to at least 12')
    }

    if (!this.isProduction && this.database.ssl) {
      recommendations.push('Disable DATABASE_SSL for local development')
    }

    if (this.isProduction && !this.database.ssl) {
      recommendations.push('Enable DATABASE_SSL for production')
    }

    if (this.isProduction && !this.env.SENTRY_DSN) {
      recommendations.push('Enable error tracking with SENTRY_DSN')
    }

    return recommendations
  }
}

/**
 * Singleton instance
 */
let configInstance: ProductionConfig | null = null

/**
 * Get configuration instance
 */
export function getConfig(): ProductionConfig {
  if (!configInstance) {
    configInstance = new ProductionConfig()
  }
  return configInstance
}

/**
 * Export singleton
 */
export const config = getConfig()
