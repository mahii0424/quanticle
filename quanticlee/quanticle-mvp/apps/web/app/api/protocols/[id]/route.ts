import { NextRequest, NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db, protocols } from '@/lib/database'
import { successResponse, errorResponse, HTTP_STATUS } from '@/lib/api/response'

/**
 * GET /api/protocols/:id
 * Get single protocol by ID
 */
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const protocolId = parseInt(params.id, 10)

    if (isNaN(protocolId)) {
      return NextResponse.json(
        errorResponse('Invalid protocol ID'),
        { status: HTTP_STATUS.BAD_REQUEST }
      )
    }

    const protocol = await db
      .select()
      .from(protocols)
      .where(eq(protocols.id, protocolId))
      .limit(1)

    if (protocol.length === 0) {
      return NextResponse.json(
        errorResponse('Protocol not found'),
        { status: HTTP_STATUS.NOT_FOUND }
      )
    }

    // Parse notebook JSON
    const protocolData = {
      ...protocol[0],
      generatedNotebook: JSON.parse(protocol[0].generatedNotebook),
    }

    return NextResponse.json(successResponse(protocolData), {
      status: HTTP_STATUS.OK,
    })
  } catch (error) {
    console.error('[GET /api/protocols/:id]', error)
    return NextResponse.json(
      errorResponse('Failed to fetch protocol'),
      { status: HTTP_STATUS.INTERNAL_SERVER_ERROR }
    )
  }
}

/**
 * PUT /api/protocols/:id
 * Update protocol (placeholder)
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const protocolId = parseInt(params.id, 10)
    const body = await request.json()

    if (isNaN(protocolId)) {
      return NextResponse.json(
        errorResponse('Invalid protocol ID'),
        { status: HTTP_STATUS.BAD_REQUEST }
      )
    }

    // Week 2: Basic structure. Full implementation in Week 3
    return NextResponse.json(
      errorResponse('Update not implemented in MVP'),
      { status: HTTP_STATUS.NOT_FOUND }
    )
  } catch (error) {
    console.error('[PUT /api/protocols/:id]', error)
    return NextResponse.json(
      errorResponse('Failed to update protocol'),
      { status: HTTP_STATUS.INTERNAL_SERVER_ERROR }
    )
  }
}

/**
 * DELETE /api/protocols/:id
 * Delete protocol
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const protocolId = parseInt(params.id, 10)

    if (isNaN(protocolId)) {
      return NextResponse.json(
        errorResponse('Invalid protocol ID'),
        { status: HTTP_STATUS.BAD_REQUEST }
      )
    }

    // Check if exists
    const existing = await db
      .select()
      .from(protocols)
      .where(eq(protocols.id, protocolId))
      .limit(1)

    if (existing.length === 0) {
      return NextResponse.json(
        errorResponse('Protocol not found'),
        { status: HTTP_STATUS.NOT_FOUND }
      )
    }

    // Delete
    await db.delete(protocols).where(eq(protocols.id, protocolId))

    return NextResponse.json(
      successResponse({ id: protocolId, deleted: true }),
      { status: HTTP_STATUS.OK }
    )
  } catch (error) {
    console.error('[DELETE /api/protocols/:id]', error)
    return NextResponse.json(
      errorResponse('Failed to delete protocol'),
      { status: HTTP_STATUS.INTERNAL_SERVER_ERROR }
    )
  }
}
