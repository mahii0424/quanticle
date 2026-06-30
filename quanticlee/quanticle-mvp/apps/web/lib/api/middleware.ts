import { NextRequest } from 'next/server'
import { jwtVerify } from 'jose'

const JWT_SECRET = new TextEncoder().encode(
  process.env.SUPABASE_SERVICE_ROLE_KEY || 'secret'
)

/**
 * Verify JWT token from Authorization header
 * Returns user ID if valid, null if invalid
 */
export async function verifyAuth(request: NextRequest): Promise<number | null> {
  try {
    const authHeader = request.headers.get('authorization')
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return null
    }

    const token = authHeader.substring(7)

    // Note: In production, verify with Supabase JWT verification
    // For MVP, we'll extract user_id from the token payload
    // This should be done server-side with proper JWT verification

    // For now, return null and rely on Supabase session
    // Week 2 MVP: Basic auth check
    return null
  } catch (error) {
    console.error('Auth verification failed:', error)
    return null
  }
}

/**
 * Extract user ID from request
 * First checks Authorization header, then cookies
 */
export async function extractUserId(request: NextRequest): Promise<number | null> {
  // Try to get from Authorization header first
  const userId = await verifyAuth(request)
  if (userId) return userId

  // For MVP: Cookie-based session (Supabase handles this)
  // You would typically check for supabase session cookie here
  return null
}

/**
 * Require authentication middleware
 */
export async function requireAuth(request: NextRequest) {
  const userId = await extractUserId(request)

  if (!userId) {
    return {
      error: 'Unauthorized',
      status: 401,
    }
  }

  return {
    userId,
    error: null,
    status: 200,
  }
}
