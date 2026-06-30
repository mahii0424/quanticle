import { NextRequest, NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db, protocols, users } from '@/lib/database'
import { successResponse, errorResponse, HTTP_STATUS } from '@/lib/api/response'

/**
 * POST /api/protocols/generate
 * Full protocol generation pipeline
 * Calls stages 1-6 to generate complete protocol
 */
export async function POST(request: NextRequest) {
  const startTime = Date.now()

  try {
    const body = await request.json()

    // Validate input
    if (!body.prompt || typeof body.prompt !== 'string') {
      return NextResponse.json(
        errorResponse('prompt field is required and must be a string'),
        { status: HTTP_STATUS.BAD_REQUEST }
      )
    }

    if (!body.user_id) {
      return NextResponse.json(
        errorResponse('user_id is required'),
        { status: HTTP_STATUS.BAD_REQUEST }
      )
    }

    const userId = parseInt(body.user_id, 10)
    if (isNaN(userId)) {
      return NextResponse.json(
        errorResponse('user_id must be a number'),
        { status: HTTP_STATUS.BAD_REQUEST }
      )
    }

    // Verify user exists
    const user = await db.select().from(users).where(eq(users.id, userId)).limit(1)

    if (user.length === 0) {
      return NextResponse.json(
        errorResponse('User not found'),
        { status: HTTP_STATUS.NOT_FOUND }
      )
    }

    // WEEK 3 INTEGRATION NOTE:
    // The protocol generation pipeline will be called here
    // For now, return a placeholder response
    // This integrates with the stages built in this week

    // TODO: Import and call pipeline
    // const pipelineResult = await runPipelineWithRetry(body.prompt)
    // if (!pipelineResult.success) {
    //   throw new Error(pipelineResult.error)
    // }

    // For Week 3 MVP: Create placeholder protocol
    const protocol = await db
      .insert(protocols)
      .values({
        userId: userId,
        domain: 'pcr', // Will be determined by pipeline
        title: `Protocol: ${body.prompt.substring(0, 50)}...`,
        userPrompt: body.prompt,
        generatedNotebook: JSON.stringify({
          cells: [
            {
              cell_type: 'markdown',
              metadata: {},
              source: '# Protocol Generated\n\nFull implementation coming Week 3+',
            },
          ],
          metadata: {},
          nbformat: 4,
          nbformat_minor: 4,
        }),
        status: 'draft', // Will be 'complete' after execution
      })
      .returning({
        id: protocols.id,
        domain: protocols.domain,
        title: protocols.title,
        status: protocols.status,
        executionTimeMs: Date.now() - startTime,
        createdAt: protocols.createdAt,
      })

    return NextResponse.json(successResponse(protocol[0]), {
      status: HTTP_STATUS.CREATED,
    })
  } catch (error) {
    console.error('[POST /api/protocols/generate]', error)
    return NextResponse.json(
      errorResponse(error instanceof Error ? error.message : 'Protocol generation failed'),
      { status: HTTP_STATUS.INTERNAL_SERVER_ERROR }
    )
  }
}
