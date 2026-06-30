import { NextRequest, NextResponse } from 'next/server'
import { eq, desc } from 'drizzle-orm'
import { db, skills } from '@/lib/database'
import { successResponse, errorResponse, HTTP_STATUS } from '@/lib/api/response'

/**
 * GET /api/skills
 * List skills with optional domain filtering
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const domain = searchParams.get('domain')
    const limit = parseInt(searchParams.get('limit') || '20', 10)
    const offset = parseInt(searchParams.get('offset') || '0', 10)

    // Build query
    let query = db.select({
      id: skills.id,
      domain: skills.domain,
      skillName: skills.skillName,
      version: skills.version,
      successRatePercent: skills.successRatePercent,
      createdAt: skills.createdAt,
    }).from(skills)

    if (domain) {
      query = query.where(eq(skills.domain, domain))
    }

    const skillList = await query
      .orderBy(desc(skills.createdAt))
      .limit(limit)
      .offset(offset)

    return NextResponse.json(successResponse(skillList), {
      status: HTTP_STATUS.OK,
    })
  } catch (error) {
    console.error('[GET /api/skills]', error)
    return NextResponse.json(
      errorResponse('Failed to fetch skills'),
      { status: HTTP_STATUS.INTERNAL_SERVER_ERROR }
    )
  }
}

/**
 * POST /api/skills
 * Create new skill (admin only - Week 2 MVP basic structure)
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()

    // Validate required fields
    const required = ['domain', 'skillName', 'version', 'yamlFrontmatter']
    for (const field of required) {
      if (!body[field]) {
        return NextResponse.json(
          errorResponse(`Missing required field: ${field}`),
          { status: HTTP_STATUS.BAD_REQUEST }
        )
      }
    }

    // Create skill
    const newSkill = await db
      .insert(skills)
      .values({
        domain: body.domain,
        skillName: body.skillName,
        version: body.version,
        yamlFrontmatter: body.yamlFrontmatter,
        successRatePercent: body.successRatePercent || 0,
        createdByUserId: body.createdByUserId || null,
      })
      .returning({
        id: skills.id,
        domain: skills.domain,
        skillName: skills.skillName,
        version: skills.version,
        createdAt: skills.createdAt,
      })

    return NextResponse.json(successResponse(newSkill[0]), {
      status: HTTP_STATUS.CREATED,
    })
  } catch (error) {
    console.error('[POST /api/skills]', error)
    return NextResponse.json(
      errorResponse('Failed to create skill'),
      { status: HTTP_STATUS.INTERNAL_SERVER_ERROR }
    )
  }
}
