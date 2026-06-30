import { z } from 'zod'

/**
 * Sign up request
 */
export const SignUpRequestSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  name: z.string().optional(),
})

export type SignUpRequest = z.infer<typeof SignUpRequestSchema>

/**
 * Login request
 */
export const LoginRequestSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
})

export type LoginRequest = z.infer<typeof LoginRequestSchema>

/**
 * Auth response
 */
export const AuthResponseSchema = z.object({
  success: z.boolean(),
  user: z
    .object({
      id: z.number(),
      email: z.string(),
      name: z.string().nullable(),
      subscriptionTier: z.string(),
    })
    .optional(),
  error: z.string().optional(),
})

export type AuthResponse = z.infer<typeof AuthResponseSchema>
