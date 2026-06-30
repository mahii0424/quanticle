import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/database'
import { successResponse, errorResponse } from '@/lib/api/response'

/**
 * GET /api/health
 * Health check endpoint
 * Verifies database connection and API is operational
 */
export async function GET(request: NextRequest) {
  try {
    // Test database connection
    const result = await db.execute(async (query) => {
      return await query.raw('SELECT 1')
    }).catch(() => null)

    if (!result) {
      return NextResponse.json(
        {
          success: true,
          status: 'degraded',
          database: 'disconnected',
          timestamp: new Date().toISOString(),
        },
        { status: 503 }
      )
    }

    return NextResponse.json({
      success: true,
      status: 'healthy',
      database: 'connected',
      timestamp: new Date().toISOString(),
    })
  } catch (error) {
    console.error('[GET /api/health]', error)
    return NextResponse.json(
      {
        success: false,
        status: 'unhealthy',
        error: 'Database connection failed',
        timestamp: new Date().toISOString(),
      },
      { status: 503 }
    )
  }
}
