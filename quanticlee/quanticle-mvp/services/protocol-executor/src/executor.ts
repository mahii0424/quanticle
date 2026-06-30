/**
 * Sandbox executor for Python code
 * Runs protocols safely with timeouts and resource limits
 */

import { spawn } from 'child_process'
import { mkdtempSync, rmSync, existsSync, readFileSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'

import {
  ExecutionRequest,
  ExecutionResult,
  ExecutionOutput,
  PlotData,
  EXECUTION_CONSTANTS,
} from './types'
import { validateCode, hasPlotCommands, extractPlotPaths } from './validator'

/**
 * Execute Python code in isolated sandbox
 * Returns output, errors, and any generated plots
 */
export async function executeCode(request: ExecutionRequest): Promise<ExecutionResult> {
  const startTime = Date.now()

  // Validate timeout
  const timeout = Math.min(
    Math.max(request.timeout ?? EXECUTION_CONSTANTS.DEFAULT_TIMEOUT_MS, EXECUTION_CONSTANTS.MIN_TIMEOUT_MS),
    EXECUTION_CONSTANTS.MAX_TIMEOUT_MS
  )

  // Validate code first
  const validation = validateCode(request.code)
  if (!validation.valid) {
    return {
      success: false,
      error: `Code validation failed: ${validation.errors.map((e) => e.message).join('; ')}`,
    }
  }

  // Create temp directory for execution
  let tempDir: string | null = null

  try {
    tempDir = mkdtempSync(join(tmpdir(), EXECUTION_CONSTANTS.TEMP_DIR_PREFIX))

    // Prepare code with matplotlib backend setup
    const preparedCode = `
import matplotlib
matplotlib.use('Agg')  # Non-interactive backend for plots
${request.code}
`

    // Execute in subprocess
    const output = await executeInSubprocess(preparedCode, timeout, tempDir)

    // Collect plots if code has plotting commands
    let plots: PlotData[] = []
    if (hasPlotCommands(request.code)) {
      plots = await collectPlots(tempDir)
    }

    const durationMs = Date.now() - startTime

    return {
      success: output.returnCode === 0,
      output: {
        ...output,
        durationMs,
      },
      plots,
    }
  } catch (error) {
    const durationMs = Date.now() - startTime

    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error during execution',
      output: {
        stdout: '',
        stderr: error instanceof Error ? error.message : '',
        returnCode: 1,
        executedAt: startTime,
        durationMs,
      },
    }
  } finally {
    // Cleanup temp directory
    if (tempDir && existsSync(tempDir)) {
      rmSync(tempDir, { recursive: true, force: true })
    }
  }
}

/**
 * Execute code in isolated subprocess with timeout
 */
async function executeInSubprocess(
  code: string,
  timeoutMs: number,
  workingDir: string
): Promise<ExecutionOutput> {
  return new Promise((resolve) => {
    const startTime = Date.now()
    let stdout = ''
    let stderr = ''
    let timedOut = false

    // Start Python process
    const python = spawn('python3', ['-u', '-c', code], {
      cwd: workingDir,
      stdio: ['pipe', 'pipe', 'pipe'],
      timeout: timeoutMs,
    })

    // Collect stdout
    python.stdout?.on('data', (data) => {
      const chunk = data.toString()
      if ((stdout + chunk).length <= EXECUTION_CONSTANTS.MAX_OUTPUT_SIZE) {
        stdout += chunk
      }
    })

    // Collect stderr
    python.stderr?.on('data', (data) => {
      const chunk = data.toString()
      if ((stderr + chunk).length <= EXECUTION_CONSTANTS.MAX_OUTPUT_SIZE) {
        stderr += chunk
      }
    })

    // Handle timeout
    python.on('error', (error) => {
      if (error.code === 'ETIMEDOUT' || error.toString().includes('timeout')) {
        timedOut = true
        stderr += `\nExecution timeout after ${timeoutMs}ms`
      } else {
        stderr += `\nExecution error: ${error.message}`
      }
    })

    // Handle completion
    python.on('close', (code) => {
      const durationMs = Date.now() - startTime

      resolve({
        stdout: stdout.trim(),
        stderr: stderr.trim(),
        returnCode: timedOut ? 124 : code ?? 1, // 124 is standard timeout exit code
        executedAt: startTime,
        durationMs,
      })
    })
  })
}

/**
 * Collect generated plot files from execution directory
 */
async function collectPlots(workingDir: string): Promise<PlotData[]> {
  const plots: PlotData[] = []

  try {
    const fs = await import('fs/promises')
    const files = await fs.readdir(workingDir)

    // Look for common plot file formats
    const plotFiles = files.filter((f) => /\.(png|svg|jpg|jpeg)$/.test(f))

    for (const file of plotFiles) {
      const filePath = join(workingDir, file)
      const data = readFileSync(filePath)
      const base64 = data.toString('base64')

      const format = file.endsWith('.svg') ? 'svg' : 'png'

      plots.push({
        format,
        data: base64,
        title: file,
      })
    }
  } catch (error) {
    console.error('Error collecting plots:', error)
  }

  return plots
}

/**
 * Execute code with safety checks
 * This is the main entry point
 */
export async function executeProtocol(request: ExecutionRequest): Promise<ExecutionResult> {
  // Ensure code is not empty
  if (!request.code || request.code.trim().length === 0) {
    return {
      success: false,
      error: 'Code cannot be empty',
    }
  }

  // Size check
  if (request.code.length > EXECUTION_CONSTANTS.MAX_OUTPUT_SIZE) {
    return {
      success: false,
      error: `Code exceeds maximum size of ${EXECUTION_CONSTANTS.MAX_OUTPUT_SIZE} bytes`,
    }
  }

  return executeCode(request)
}
