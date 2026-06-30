import { NextRequest, NextResponse } from 'next/server'
import { eq, and, desc } from 'drizzle-orm'
import { db, protocols, users } from '@/lib/database'
import { ProtocolQuerySchema } from '@quanticle/schemas'
import { successResponse, errorResponse, HTTP_STATUS } from '@/lib/api/response'

/**
 * GET /api/protocols
 * List user's protocols with optional filtering
 */
export async function GET(request: NextRequest) {
  try {
    // Get query parameters
    const searchParams = request.nextUrl.searchParams
    const userId = searchParams.get('user_id')
    const domain = searchParams.get('domain')
    const limit = parseInt(searchParams.get('limit') || '20', 10)
    const offset = parseInt(searchParams.get('offset') || '0', 10)

    // Validate user_id
    if (!userId) {
      return NextResponse.json(
        errorResponse('user_id parameter is required'),
        { status: HTTP_STATUS.BAD_REQUEST }
      )
    }

    const numericUserId = parseInt(userId, 10)
    if (isNaN(numericUserId)) {
      return NextResponse.json(
        errorResponse('user_id must be a number'),
        { status: HTTP_STATUS.BAD_REQUEST }
      )
    }

    // Build query conditions
    const conditions = [eq(protocols.userId, numericUserId)]
    if (domain) {
      conditions.push(eq(protocols.domain, domain))
    }

    // Fetch protocols
    const userProtocols = await db
      .select({
        id: protocols.id,
        domain: protocols.domain,
        title: protocols.title,
        status: protocols.status,
        executionTimeMs: protocols.executionTimeMs,
        createdAt: protocols.createdAt,
        updatedAt: protocols.updatedAt,
      })
      .from(protocols)
      .where(and(...conditions))
      .orderBy(desc(protocols.createdAt))
      .limit(limit)
      .offset(offset)

    return NextResponse.json(successResponse(userProtocols), {
      status: HTTP_STATUS.OK,
    })
  } catch (error) {
    console.error('[GET /api/protocols]', error)
    return NextResponse.json(
      errorResponse('Failed to fetch protocols'),
      { status: HTTP_STATUS.INTERNAL_SERVER_ERROR }
    )
  }
}

/**
 * POST /api/protocols
 * Create new protocol (placeholder - full implementation in Week 3)
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()

    // Validate input
    if (!body.user_id || !body.domain || !body.title || !body.user_prompt) {
      return NextResponse.json(
        errorResponse('Missing required fields: user_id, domain, title, user_prompt'),
        { status: HTTP_STATUS.BAD_REQUEST }
      )
    }

    // Verify user exists
    const user = await db
      .select()
      .from(users)
      .where(eq(users.id, body.user_id))
      .limit(1)

    if (user.length === 0) {
      return NextResponse.json(
        errorResponse('User not found'),
        { status: HTTP_STATUS.NOT_FOUND }
      )
    }

    // Create placeholder protocol (full implementation in Week 3)
    const newProtocol = await db
      .insert(protocols)
      .values({
        userId: body.user_id,
        domain: body.domain,
        title: body.title,
        userPrompt: body.user_prompt,
        generatedNotebook: JSON.stringify({
          cells: [],
          metadata: {},
          nbformat: 4,
          nbformat_minor: 4,
        }),
        status: 'draft',
      })
      .returning({
        id: protocols.id,
        domain: protocols.domain,
        title: protocols.title,
        status: protocols.status,
        createdAt: protocols.createdAt,
      })

    return NextResponse.json(successResponse(newProtocol[0]), {
      status: HTTP_STATUS.CREATED,
    })
  } catch (error) {
    console.error('[POST /api/protocols]', error)
    return NextResponse.json(
      errorResponse('Failed to create protocol'),
      { status: HTTP_STATUS.INTERNAL_SERVER_ERROR }
    )
  }
}
