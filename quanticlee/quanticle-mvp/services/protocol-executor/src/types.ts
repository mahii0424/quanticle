/**
 * Types for protocol execution service
 */

export interface ExecutionRequest {
  code: string
  timeout?: number
  workingDir?: string
}

export interface ExecutionOutput {
  stdout: string
  stderr: string
  returnCode: number
  executedAt: number
  durationMs: number
}

export interface ExecutionResult {
  success: boolean
  output?: ExecutionOutput
  error?: string
  plots?: PlotData[]
}

export interface PlotData {
  title?: string
  format: 'png' | 'svg' | 'base64'
  data: string // base64 encoded for binary formats
}

export interface CodeValidationResult {
  valid: boolean
  errors: ValidationError[]
  warnings: ValidationWarning[]
}

export interface ValidationError {
  line?: number
  message: string
}

export interface ValidationWarning {
  line?: number
  message: string
}

export const EXECUTION_CONSTANTS = {
  DEFAULT_TIMEOUT_MS: 60000, // 60 seconds
  MAX_TIMEOUT_MS: 300000, // 5 minutes
  MIN_TIMEOUT_MS: 1000, // 1 second
  MAX_OUTPUT_SIZE: 10 * 1024 * 1024, // 10 MB
  TEMP_DIR_PREFIX: 'quanticle-exec-',
} as const

export type ExecutionStatus = 'pending' | 'running' | 'completed' | 'failed' | 'timeout'
