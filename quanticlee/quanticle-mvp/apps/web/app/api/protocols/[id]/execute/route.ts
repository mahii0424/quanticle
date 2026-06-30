/**
 * POST /api/protocols/:id/execute
 * Execute a protocol's generated code in sandbox
 * Returns execution results, plots, and errors
 */

import { NextRequest, NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db, protocols, protocolVersions } from '@/lib/database'
import { successResponse, errorResponse, HTTP_STATUS } from '@/lib/api/response'

// Import the executor (production: from @quanticle/protocol-executor)
// For now, we define a placeholder that will be integrated in full build
interface ExecutionResult {
  success: boolean
  output?: {
    stdout: string
    stderr: string
    returnCode: number
    executedAt: number
    durationMs: number
  }
  error?: string
  plots?: Array<{
    title?: string
    format: string
    data: string
  }>
}

/**
 * Placeholder executor (will be imported from @quanticle/protocol-executor)
 */
async function executeProtocol(code: string, timeoutMs: number): Promise<ExecutionResult> {
  // This is a placeholder - in production, import from:
  // import { executeProtocol } from '@quanticle/protocol-executor'

  // For now, return mock result to show structure
  return {
    success: true,
    output: {
      stdout: 'Protocol execution would occur here',
      stderr: '',
      returnCode: 0,
      executedAt: Date.now(),
      durationMs: 1000,
    },
    plots: [],
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const startTime = Date.now()

  try {
    const protocolId = parseInt(params.id, 10)
    if (isNaN(protocolId)) {
      return NextResponse.json(errorResponse('Invalid protocol ID'), {
        status: HTTP_STATUS.BAD_REQUEST,
      })
    }

    // Get protocol from database
    const protocol = await db.select().from(protocols).where(eq(protocols.id, protocolId)).limit(1)

    if (protocol.length === 0) {
      return NextResponse.json(errorResponse('Protocol not found'), {
        status: HTTP_STATUS.NOT_FOUND,
      })
    }

    const proto = protocol[0]

    // Parse generated notebook
    let notebookJson: any
    try {
      notebookJson = JSON.parse(proto.generatedNotebook)
    } catch (error) {
      return NextResponse.json(
        errorResponse('Protocol notebook is corrupted or not generated yet'),
        {
          status: HTTP_STATUS.BAD_REQUEST,
        }
      )
    }

    // Extract code from notebook cells
    let protocolCode = ''
    for (const cell of notebookJson.cells || []) {
      if (cell.cell_type === 'code') {
        const source = Array.isArray(cell.source) ? cell.source.join('') : cell.source
        protocolCode += source + '\n\n'
      }
    }

    if (!protocolCode.trim()) {
      return NextResponse.json(errorResponse('No executable code found in protocol'), {
        status: HTTP_STATUS.BAD_REQUEST,
      })
    }

    // Execute protocol
    const executionResult = await executeProtocol(protocolCode, 60000) // 60 second timeout

    if (!executionResult.success) {
      return NextResponse.json(
        errorResponse(
          `Protocol execution failed: ${executionResult.error || executionResult.output?.stderr}`
        ),
        {
          status: HTTP_STATUS.INTERNAL_SERVER_ERROR,
        }
      )
    }

    // Create protocol version with execution results
    const executionTimeMs = Date.now() - startTime

    const version = await db
      .insert(protocolVersions)
      .values({
        protocolId,
        version: 1,
        notebookJson: proto.generatedNotebook,
        executionLog: JSON.stringify({
          stdout: executionResult.output?.stdout || '',
          stderr: executionResult.output?.stderr || '',
          returnCode: executionResult.output?.returnCode || 0,
          duration_ms: executionResult.output?.durationMs || 0,
        }),
        simulationResultsJson: JSON.stringify({
          plots: executionResult.plots || [],
          status: 'completed',
          executed_at: executionResult.output?.executedAt,
        }),
      })
      .returning({
        id: protocolVersions.id,
        version: protocolVersions.version,
        protocolId: protocolVersions.protocolId,
        createdAt: protocolVersions.createdAt,
      })

    // Update protocol status
    await db
      .update(protocols)
      .set({
        status: 'complete',
        executionTimeMs,
        updatedAt: new Date(),
      })
      .where(eq(protocols.id, protocolId))

    return NextResponse.json(
      successResponse({
        protocolId,
        versionId: version[0].id,
        status: 'complete',
        execution: {
          stdout: executionResult.output?.stdout,
          stderr: executionResult.output?.stderr,
          returnCode: executionResult.output?.returnCode,
          durationMs: executionResult.output?.durationMs,
        },
        plots: executionResult.plots,
        totalTimeMs: executionTimeMs,
      }),
      {
        status: HTTP_STATUS.OK,
      }
    )
  } catch (error) {
    console.error('[POST /api/protocols/:id/execute]', error)
    return NextResponse.json(errorResponse('Protocol execution failed'), {
      status: HTTP_STATUS.INTERNAL_SERVER_ERROR,
    })
  }
}

/**
 * GET /api/protocols/:id/execute
 * Get execution status and results
 */
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const protocolId = parseInt(params.id, 10)
    if (isNaN(protocolId)) {
      return NextResponse.json(errorResponse('Invalid protocol ID'), {
        status: HTTP_STATUS.BAD_REQUEST,
      })
    }

    // Get protocol
    const protocol = await db.select().from(protocols).where(eq(protocols.id, protocolId)).limit(1)

    if (protocol.length === 0) {
      return NextResponse.json(errorResponse('Protocol not found'), {
        status: HTTP_STATUS.NOT_FOUND,
      })
    }

    const proto = protocol[0]

    // Get latest version with execution results
    const latestVersion = await db
      .select()
      .from(protocolVersions)
      .where(eq(protocolVersions.protocolId, protocolId))
      .orderBy(protocolVersions.createdAt)
      .limit(1)

    return NextResponse.json(
      successResponse({
        protocolId,
        status: proto.status,
        executionTimeMs: proto.executionTimeMs,
        hasVersion: latestVersion.length > 0,
        latestVersion: latestVersion[0]
          ? {
              versionId: latestVersion[0].id,
              version: latestVersion[0].version,
              executionLog: latestVersion[0].executionLog
                ? JSON.parse(latestVersion[0].executionLog)
                : null,
              simulationResults: latestVersion[0].simulationResultsJson
                ? JSON.parse(latestVersion[0].simulationResultsJson)
                : null,
            }
          : null,
      }),
      {
        status: HTTP_STATUS.OK,
      }
    )
  } catch (error) {
    console.error('[GET /api/protocols/:id/execute]', error)
    return NextResponse.json(errorResponse('Failed to fetch execution status'), {
      status: HTTP_STATUS.INTERNAL_SERVER_ERROR,
    })
  }
}
