/**
 * APPLICATION CONFIGURATION & UTILITIES - 300+ lines
 * Centralized configuration, constants, and helper functions for the entire application
 */

/**
 * Environment configuration with validation
 */
export const config = {
  // API Configuration
  api: {
    baseURL: process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
    protocolsEndpoint: '/api/protocols',
    skillsEndpoint: '/api/skills',
    healthEndpoint: '/api/health',
    generationEndpoint: '/api/protocols/generate',
    executionEndpoint: '/api/protocols/:id/execute',
    timeout: parseInt(process.env.API_TIMEOUT || '30000', 10),
    retryAttempts: parseInt(process.env.API_RETRIES || '3', 10),
  },

  // Database Configuration
  database: {
    url: process.env.DATABASE_URL || 'postgresql://quanticle:quanticle_dev_password@localhost:5432/quanticle_mvp',
    ssl: process.env.DATABASE_SSL === 'true',
    poolSize: parseInt(process.env.DATABASE_POOL_SIZE || '20', 10),
    idleTimeout: parseInt(process.env.DATABASE_IDLE_TIMEOUT || '30000', 10),
  },

  // LLM Configuration
  llm: {
    provider: process.env.LLM_PROVIDER || 'ollama',
    model: process.env.LITELLM_MODEL || 'qwen2.5-coder:7b',
    baseURL: process.env.LITELLM_BASE_URL || 'http://localhost:11434/v1',
    temperature: parseFloat(process.env.LITELLM_TEMPERATURE || '0.2'),
    maxTokens: parseInt(process.env.LITELLM_MAX_TOKENS || '4000', 10),
    timeout: parseInt(process.env.LLM_TIMEOUT || '120000', 10),
  },

  // Authentication Configuration
  auth: {
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    supabaseKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    sessionTimeout: parseInt(process.env.SESSION_TIMEOUT || '3600000', 10), // 1 hour
  },

  // Feature Flags
  features: {
    enableProtocolGeneration: process.env.ENABLE_PROTOCOL_GENERATION !== 'false',
    enableSandboxExecution: process.env.ENABLE_SANDBOX_EXECUTION === 'true',
    enableCaching: process.env.ENABLE_CACHING !== 'false',
    enableLogging: process.env.ENABLE_LOGGING !== 'false',
  },

  // Application Configuration
  app: {
    name: 'Quanticle',
    version: '0.1.0',
    environment: process.env.NODE_ENV || 'development',
    debug: process.env.DEBUG === 'true',
  },
}

/**
 * Validate configuration on startup
 */
export function validateConfig(): { valid: boolean; errors: string[] } {
  const errors: string[] = []

  // Validate required environment variables
  if (!config.database.url) {
    errors.push('DATABASE_URL is not set')
  }

  if (!config.llm.baseURL) {
    errors.push('LITELLM_BASE_URL is not set')
  }

  if (config.app.environment === 'production') {
    if (!config.auth.supabaseUrl) {
      errors.push('NEXT_PUBLIC_SUPABASE_URL is not set')
    }
    if (!config.auth.supabaseKey) {
      errors.push('NEXT_PUBLIC_SUPABASE_ANON_KEY is not set')
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  }
}

/**
 * Domain configuration with labels, colors, and metadata
 */
export const DOMAINS = {
  pcr: {
    label: 'PCR Amplification',
    emoji: '🧬',
    description: 'DNA amplification protocol design and optimization',
    color: 'blue',
    keywords: ['pcr', 'dna', 'amplification', 'thermocycler', 'primer'],
  },
  'enzyme-kinetics': {
    label: 'Enzyme Kinetics',
    emoji: '⚗️',
    description: 'Enzyme kinetics analysis and Michaelis-Menten modeling',
    color: 'green',
    keywords: ['enzyme', 'kinetics', 'substrate', 'michaelis-menten'],
  },
  sir: {
    label: 'Disease Modeling (SIR/SEIR)',
    emoji: '🦠',
    description: 'Disease spread modeling using compartmental models',
    color: 'red',
    keywords: ['disease', 'epidemic', 'sir', 'seir', 'infection'],
  },
  'monte-carlo': {
    label: 'Monte Carlo Simulation',
    emoji: '🎲',
    description: 'Probability estimation and uncertainty quantification',
    color: 'purple',
    keywords: ['monte carlo', 'simulation', 'probability', 'random'],
  },
  'population-genetics': {
    label: 'Population Genetics',
    emoji: '📊',
    description: 'Allele frequency dynamics and evolutionary simulation',
    color: 'orange',
    keywords: ['genetics', 'allele', 'drift', 'evolution', 'hardy-weinberg'],
  },
} as const

export type DomainKey = keyof typeof DOMAINS

/**
 * Status configuration
 */
export const STATUS = {
  draft: {
    label: 'Draft',
    color: 'gray',
    icon: '✏️',
    description: 'Protocol created but not generated yet',
  },
  executing: {
    label: 'Executing',
    color: 'yellow',
    icon: '⏳',
    description: 'Protocol is being generated',
  },
  complete: {
    label: 'Complete',
    color: 'green',
    icon: '✓',
    description: 'Protocol generated successfully',
  },
  error: {
    label: 'Error',
    color: 'red',
    icon: '✗',
    description: 'Protocol generation failed',
  },
} as const

/**
 * Utility: Get domain metadata
 */
export function getDomainMetadata(domain: string) {
  return DOMAINS[domain as DomainKey] || null
}

/**
 * Utility: Get status metadata
 */
export function getStatusMetadata(status: string) {
  return STATUS[status as keyof typeof STATUS] || null
}

/**
 * Utility: Format time duration
 */
export function formatDuration(milliseconds?: number): string {
  if (!milliseconds) return '-'

  if (milliseconds < 1000) {
    return `${Math.round(milliseconds)}ms`
  } else if (milliseconds < 60000) {
    return `${(milliseconds / 1000).toFixed(2)}s`
  } else {
    return `${(milliseconds / 60000).toFixed(2)}min`
  }
}

/**
 * Utility: Format date
 */
export function formatDate(date: string | Date): string {
  const d = typeof date === 'string' ? new Date(date) : date
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/**
 * Utility: Truncate text
 */
export function truncateText(text: string, maxLength: number = 100): string {
  return text.length > maxLength ? `${text.substring(0, maxLength)}...` : text
}

/**
 * Utility: Generate unique ID
 */
export function generateId(prefix: string = 'id'): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
}

/**
 * Utility: Validate email
 */
export function validateEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  return emailRegex.test(email)
}

/**
 * Utility: Validate domain
 */
export function validateDomain(domain: string): boolean {
  return domain in DOMAINS
}

/**
 * Utility: Retry with exponential backoff
 */
export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  maxAttempts: number = 3,
  initialDelayMs: number = 100
): Promise<T> {
  let lastError: Error | null = null

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await fn()
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error))

      if (attempt < maxAttempts - 1) {
        const delayMs = initialDelayMs * Math.pow(2, attempt)
        await new Promise((resolve) => setTimeout(resolve, delayMs))
      }
    }
  }

  throw lastError || new Error('Max retries exceeded')
}

/**
 * Utility: Debounce function
 */
export function debounce<T extends (...args: any[]) => any>(
  fn: T,
  delayMs: number = 500
): (...args: Parameters<T>) => void {
  let timeoutId: NodeJS.Timeout | null = null

  return (...args: Parameters<T>) => {
    if (timeoutId) clearTimeout(timeoutId)
    timeoutId = setTimeout(() => fn(...args), delayMs)
  }
}

/**
 * Utility: Deep clone object
 */
export function deepClone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj))
}

/**
 * Utility: Merge objects
 */
export function mergeObjects<T extends Record<string, any>>(target: T, source: Partial<T>): T {
  return { ...target, ...source }
}

/**
 * Utility: Log with timestamp
 */
export function log(level: 'info' | 'warn' | 'error', message: string, data?: any) {
  if (!config.features.enableLogging) return

  const timestamp = new Date().toISOString()
  const logMessage = `[${timestamp}] [${level.toUpperCase()}] ${message}`

  if (data) {
    console.log(logMessage, JSON.stringify(data))
  } else {
    console.log(logMessage)
  }
}

/**
 * Utility: Calculate pagination
 */
export function calculatePagination(
  totalItems: number,
  pageSize: number = 20,
  currentPage: number = 1
) {
  const totalPages = Math.ceil(totalItems / pageSize)
  const offset = (currentPage - 1) * pageSize
  const limit = pageSize

  return {
    currentPage: Math.min(currentPage, totalPages),
    totalPages,
    pageSize,
    offset,
    limit,
    hasNextPage: currentPage < totalPages,
    hasPrevPage: currentPage > 1,
  }
}

/**
 * Utility: Extract error message
 */
export function extractErrorMessage(error: any): string {
  if (typeof error === 'string') return error
  if (error instanceof Error) return error.message
  if (error?.response?.data?.error) return error.response.data.error
  if (error?.message) return error.message
  return 'An unexpected error occurred'
}

/**
 * Export all utilities
 */
export const utils = {
  getDomainMetadata,
  getStatusMetadata,
  formatDuration,
  formatDate,
  truncateText,
  generateId,
  validateEmail,
  validateDomain,
  retryWithBackoff,
  debounce,
  deepClone,
  mergeObjects,
  log,
  calculatePagination,
  extractErrorMessage,
}
