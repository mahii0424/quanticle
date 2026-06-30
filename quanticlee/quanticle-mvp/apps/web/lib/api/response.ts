/**
 * Standardized API response types and utilities
 */

export interface ApiSuccessResponse<T> {
  success: true
  data: T
  error?: never
}

export interface ApiErrorResponse {
  success: false
  data?: never
  error: string
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse

/**
 * Create success response
 */
export function successResponse<T>(data: T): ApiSuccessResponse<T> {
  return {
    success: true,
    data,
  }
}

/**
 * Create error response
 */
export function errorResponse(message: string): ApiErrorResponse {
  return {
    success: false,
    error: message,
  }
}

/**
 * Standardized HTTP status codes
 */
export const HTTP_STATUS = {
  OK: 200,
  CREATED: 201,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  INTERNAL_SERVER_ERROR: 500,
} as const
