/**
 * Protocol data structures
 */

import type { SupportedDomain } from './domain'
import type { NotebookFormat } from './notebook'

/**
 * Status of protocol generation/execution
 */
export type ProtocolStatus = 'draft' | 'executing' | 'complete' | 'error' | 'warning'

/**
 * Complete protocol with metadata
 */
export interface Protocol {
  id: number
  userId: number
  domain: SupportedDomain
  title: string
  userPrompt: string
  generatedNotebook: NotebookFormat
  status: ProtocolStatus
  errorMessage?: string
  executionTimeMs?: number
  createdAt: Date
  updatedAt: Date
}

/**
 * Version history of a protocol
 */
export interface ProtocolVersion {
  id: number
  protocolId: number
  version: number
  notebookJson: string
  executionLog: string
  simulationResultsJson: string
  createdAt: Date
}

/**
 * Protocol parameter with scientific justification
 */
export interface ProtocolParameter {
  name: string
  value: number | string | boolean
  unit?: string
  explainWhy: string
  range?: {
    min: number
    max: number
  }
}

/**
 * Generated protocol content (pre-notebook)
 */
export interface GeneratedProtocol {
  title: string
  overview: string
  simulationType: SupportedDomain
  parameters: ProtocolParameter[]
  code: string
  visualization: string
  expectedOutput: string
  troubleshootingTips?: string[]
}

/**
 * Execution result of protocol simulation
 */
export interface ExecutionResult {
  success: boolean
  durationMs: number
  stdout?: string
  stderr?: string
  plots?: string[]
  error?: string
}

/**
 * Request to generate protocol
 */
export interface GenerateProtocolRequest {
  prompt: string
  userId: number
  domain?: SupportedDomain
}

/**
 * Response from protocol generation
 */
export interface GenerateProtocolResponse {
  protocol: Protocol
  execution: ExecutionResult
}

/**
 * Protocol search/filter options
 */
export interface ProtocolQueryOptions {
  userId?: number
  domain?: SupportedDomain
  status?: ProtocolStatus
  limit?: number
  offset?: number
  sortBy?: 'createdAt' | 'updatedAt' | 'title'
  sortOrder?: 'asc' | 'desc'
}
