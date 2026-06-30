/**
 * API Client Configuration
 * Central HTTP client for all backend API calls
 */

import axios, { AxiosInstance, AxiosError, InternalAxiosRequestConfig } from 'axios'

interface ApiError {
  message: string
  status: number
  code: string
}

class ApiClient {
  private client: AxiosInstance
  private baseURL: string
  private token: string | null = null

  constructor() {
    this.baseURL = process.env.REACT_APP_API_URL || 'http://localhost:3001/api'

    this.client = axios.create({
      baseURL: this.baseURL,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
      },
    })

    // Request interceptor - add auth token
    this.client.interceptors.request.use(
      (config: InternalAxiosRequestConfig) => {
        if (this.token) {
          config.headers.Authorization = `Bearer ${this.token}`
        }
        return config
      },
      (error) => Promise.reject(error)
    )

    // Response interceptor - handle errors
    this.client.interceptors.response.use(
      (response) => response,
      (error: AxiosError) => {
        if (error.response?.status === 401) {
          this.handleUnauthorized()
        }
        return Promise.reject(this.formatError(error))
      }
    )

    // Load token from localStorage
    this.loadToken()
  }

  private loadToken(): void {
    const stored = localStorage.getItem('auth_token')
    if (stored) {
      this.token = stored
    }
  }

  setToken(token: string): void {
    this.token = token
    localStorage.setItem('auth_token', token)
  }

  clearToken(): void {
    this.token = null
    localStorage.removeItem('auth_token')
  }

  private handleUnauthorized(): void {
    this.clearToken()
    window.location.href = '/login'
  }

  private formatError(error: AxiosError): ApiError {
    return {
      message: error.response?.data?.message || error.message || 'Unknown error',
      status: error.response?.status || 500,
      code: error.code || 'UNKNOWN_ERROR',
    }
  }

  // Auth endpoints
  async login(email: string, password: string): Promise<{ token: string; user: any }> {
    const response = await this.client.post('/auth/login', { email, password })
    const { token } = response.data
    this.setToken(token)
    return response.data
  }

  async signup(email: string, password: string, name: string): Promise<{ token: string; user: any }> {
    const response = await this.client.post('/auth/signup', { email, password, name })
    const { token } = response.data
    this.setToken(token)
    return response.data
  }

  async logout(): Promise<void> {
    try {
      await this.client.post('/auth/logout')
    } finally {
      this.clearToken()
    }
  }

  async getCurrentUser(): Promise<any> {
    const response = await this.client.get('/auth/me')
    return response.data
  }

  // Protocol endpoints
  async getProtocols(page = 1, limit = 20): Promise<{ protocols: any[]; total: number }> {
    const response = await this.client.get('/protocols', {
      params: { page, limit },
    })
    return response.data
  }

  async getProtocol(id: string): Promise<any> {
    const response = await this.client.get(`/protocols/${id}`)
    return response.data
  }

  async createProtocol(data: any): Promise<any> {
    const response = await this.client.post('/protocols', data)
    return response.data
  }

  async updateProtocol(id: string, data: any): Promise<any> {
    const response = await this.client.put(`/protocols/${id}`, data)
    return response.data
  }

  async deleteProtocol(id: string): Promise<void> {
    await this.client.delete(`/protocols/${id}`)
  }

  // Search endpoints
  async search(query: string, filters?: any): Promise<{ results: any[]; total: number }> {
    const response = await this.client.get('/search', {
      params: { query, ...filters },
    })
    return response.data
  }

  // Simulation endpoints
  async runSimulation(protocolId: string, params: any): Promise<any> {
    const response = await this.client.post('/simulations', {
      protocolId,
      ...params,
    })
    return response.data
  }

  async getSimulation(id: string): Promise<any> {
    const response = await this.client.get(`/simulations/${id}`)
    return response.data
  }

  async getSimulationResults(id: string): Promise<any> {
    const response = await this.client.get(`/simulations/${id}/results`)
    return response.data
  }

  // Team endpoints
  async getTeams(): Promise<any[]> {
    const response = await this.client.get('/teams')
    return response.data
  }

  async createTeam(name: string, description?: string): Promise<any> {
    const response = await this.client.post('/teams', { name, description })
    return response.data
  }

  async getTeam(id: string): Promise<any> {
    const response = await this.client.get(`/teams/${id}`)
    return response.data
  }

  async updateTeam(id: string, data: any): Promise<any> {
    const response = await this.client.put(`/teams/${id}`, data)
    return response.data
  }

  async addTeamMember(teamId: string, userId: string, role: string): Promise<any> {
    const response = await this.client.post(`/teams/${teamId}/members`, {
      userId,
      role,
    })
    return response.data
  }

  async removeTeamMember(teamId: string, userId: string): Promise<void> {
    await this.client.delete(`/teams/${teamId}/members/${userId}`)
  }

  // Analytics endpoints
  async getAnalytics(startDate?: string, endDate?: string): Promise<any> {
    const response = await this.client.get('/analytics', {
      params: { startDate, endDate },
    })
    return response.data
  }

  // File endpoints
  async uploadFile(file: File, protocolId?: string): Promise<any> {
    const formData = new FormData()
    formData.append('file', file)
    if (protocolId) {
      formData.append('protocolId', protocolId)
    }

    const response = await this.client.post('/files/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    })
    return response.data
  }

  async getFiles(protocolId: string): Promise<any[]> {
    const response = await this.client.get('/files', {
      params: { protocolId },
    })
    return response.data
  }
}

export const apiClient = new ApiClient()
