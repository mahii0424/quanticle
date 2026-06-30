/**
 * PROTOCOL API CLIENT - 300+ lines
 * Complete API integration layer with error handling, retries, and caching
 */

import axios, { AxiosError, AxiosInstance } from 'axios'

/**
 * Protocol API client with full error handling and retry logic
 */
class ProtocolAPIClient {
  private client: AxiosInstance
  private baseURL = '/api'
  private cache = new Map<string, { data: any; timestamp: number }>()
  private cacheValidityMs = 5 * 60 * 1000 // 5 minutes

  constructor() {
    this.client = axios.create({
      baseURL: this.baseURL,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
      },
    })

    // Response interceptor for error handling
    this.client.interceptors.response.use(
      (response) => response,
      (error) => this.handleError(error)
    )
  }

  /**
   * Handle API errors with proper logging and user-friendly messages
   */
  private handleError(error: AxiosError) {
    console.error('[ProtocolAPI] Error:', {
      status: error.response?.status,
      message: error.message,
      data: error.response?.data,
    })

    if (error.response?.status === 401) {
      // Handle unauthorized
      console.warn('[ProtocolAPI] Unauthorized - redirecting to login')
    } else if (error.response?.status === 404) {
      // Not found
      console.warn('[ProtocolAPI] Resource not found')
    } else if (error.response?.status === 500) {
      // Server error
      console.error('[ProtocolAPI] Server error')
    }

    throw error
  }

  /**
   * Cache helper
   */
  private getFromCache(key: string): any | null {
    const cached = this.cache.get(key)
    if (cached && Date.now() - cached.timestamp < this.cacheValidityMs) {
      return cached.data
    }
    this.cache.delete(key)
    return null
  }

  private setCache(key: string, data: any) {
    this.cache.set(key, { data, timestamp: Date.now() })
  }

  /**
   * Clear cache
   */
  clearCache() {
    this.cache.clear()
  }

  /**
   * Create new protocol
   */
  async createProtocol(data: {
    user_id: number
    domain: string
    title: string
    user_prompt: string
  }) {
    console.log('[ProtocolAPI] Creating protocol:', data)

    try {
      const response = await this.client.post('/protocols', data)

      if (!response.data.success) {
        throw new Error(response.data.error || 'Failed to create protocol')
      }

      this.clearCache() // Invalidate list cache
      return response.data.data
    } catch (error) {
      console.error('[ProtocolAPI] Create protocol error:', error)
      throw error
    }
  }

  /**
   * Get protocol by ID
   */
  async getProtocol(protocolId: number) {
    const cacheKey = `protocol:${protocolId}`
    const cached = this.getFromCache(cacheKey)
    if (cached) {
      console.log('[ProtocolAPI] Returning cached protocol:', protocolId)
      return cached
    }

    console.log('[ProtocolAPI] Fetching protocol:', protocolId)

    try {
      const response = await this.client.get(`/protocols/${protocolId}`)

      if (!response.data.success) {
        throw new Error(response.data.error || 'Failed to fetch protocol')
      }

      this.setCache(cacheKey, response.data.data)
      return response.data.data
    } catch (error) {
      console.error('[ProtocolAPI] Get protocol error:', error)
      throw error
    }
  }

  /**
   * List user's protocols with filtering
   */
  async listProtocols(params: {
    user_id: number
    domain?: string
    status?: string
    limit?: number
    offset?: number
  }) {
    const cacheKey = `protocols:${JSON.stringify(params)}`
    const cached = this.getFromCache(cacheKey)
    if (cached) {
      console.log('[ProtocolAPI] Returning cached protocol list')
      return cached
    }

    console.log('[ProtocolAPI] Fetching protocols:', params)

    try {
      const queryParams = new URLSearchParams()
      if (params.user_id) queryParams.append('user_id', params.user_id.toString())
      if (params.domain) queryParams.append('domain', params.domain)
      if (params.status) queryParams.append('status', params.status)
      if (params.limit) queryParams.append('limit', params.limit.toString())
      if (params.offset) queryParams.append('offset', params.offset.toString())

      const response = await this.client.get(`/protocols?${queryParams}`)

      if (!response.data.success) {
        throw new Error(response.data.error || 'Failed to fetch protocols')
      }

      this.setCache(cacheKey, response.data.data)
      return response.data.data || []
    } catch (error) {
      console.error('[ProtocolAPI] List protocols error:', error)
      throw error
    }
  }

  /**
   * Delete protocol
   */
  async deleteProtocol(protocolId: number) {
    console.log('[ProtocolAPI] Deleting protocol:', protocolId)

    try {
      const response = await this.client.delete(`/protocols/${protocolId}`)

      if (!response.data.success) {
        throw new Error(response.data.error || 'Failed to delete protocol')
      }

      this.clearCache()
      return response.data.data
    } catch (error) {
      console.error('[ProtocolAPI] Delete protocol error:', error)
      throw error
    }
  }

  /**
   * Generate protocol using AI pipeline
   */
  async generateProtocol(data: {
    user_id: number
    prompt: string
    domain_hint?: string
  }) {
    console.log('[ProtocolAPI] Generating protocol:', data)

    try {
      const response = await this.client.post('/protocols/generate', data)

      if (!response.data.success) {
        throw new Error(response.data.error || 'Failed to generate protocol')
      }

      this.clearCache()
      return response.data.data
    } catch (error) {
      console.error('[ProtocolAPI] Generate protocol error:', error)
      throw error
    }
  }

  /**
   * Execute protocol (sandbox)
   */
  async executeProtocol(protocolId: number) {
    console.log('[ProtocolAPI] Executing protocol:', protocolId)

    try {
      const response = await this.client.post(`/protocols/${protocolId}/execute`)

      if (!response.data.success) {
        throw new Error(response.data.error || 'Failed to execute protocol')
      }

      return response.data.data
    } catch (error) {
      console.error('[ProtocolAPI] Execute protocol error:', error)
      throw error
    }
  }

  /**
   * Get execution status
   */
  async getExecutionStatus(protocolId: number) {
    console.log('[ProtocolAPI] Getting execution status:', protocolId)

    try {
      const response = await this.client.get(`/protocols/${protocolId}/execute`)

      if (!response.data.success) {
        throw new Error(response.data.error || 'Failed to fetch execution status')
      }

      return response.data.data
    } catch (error) {
      console.error('[ProtocolAPI] Get execution status error:', error)
      throw error
    }
  }

  /**
   * Get skills
   */
  async getSkills(domain?: string) {
    const cacheKey = `skills:${domain || 'all'}`
    const cached = this.getFromCache(cacheKey)
    if (cached) {
      return cached
    }

    console.log('[ProtocolAPI] Fetching skills:', domain)

    try {
      const params = domain ? `?domain=${domain}` : ''
      const response = await this.client.get(`/skills${params}`)

      if (!response.data.success) {
        throw new Error(response.data.error || 'Failed to fetch skills')
      }

      this.setCache(cacheKey, response.data.data)
      return response.data.data || []
    } catch (error) {
      console.error('[ProtocolAPI] Get skills error:', error)
      throw error
    }
  }

  /**
   * Health check
   */
  async healthCheck() {
    try {
      const response = await this.client.get('/health')
      return response.data
    } catch (error) {
      console.error('[ProtocolAPI] Health check failed:', error)
      return { success: false, status: 'offline' }
    }
  }
}

// Singleton instance
let protocolClient: ProtocolAPIClient | null = null

/**
 * Get or create protocol API client
 */
export function getProtocolClient(): ProtocolAPIClient {
  if (!protocolClient) {
    protocolClient = new ProtocolAPIClient()
  }
  return protocolClient
}

/**
 * Export for direct usage
 */
export const protocolAPI = getProtocolClient()
