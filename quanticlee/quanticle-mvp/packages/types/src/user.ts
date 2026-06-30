/**
 * User and authentication types
 */

export type SubscriptionTier = 'free' | 'professional' | 'enterprise'

export interface User {
  id: number
  email: string
  name?: string
  subscriptionTier: SubscriptionTier
  createdAt: Date
  updatedAt: Date
}

export interface UserSession {
  userId: number
  accessToken: string
  refreshToken?: string
  expiresAt: Date
}

export interface SignUpRequest {
  email: string
  password: string
  name?: string
}

export interface LoginRequest {
  email: string
  password: string
}

export interface AuthResponse {
  user: User
  session: UserSession
}
