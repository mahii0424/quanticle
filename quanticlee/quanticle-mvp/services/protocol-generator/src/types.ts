/**
 * Type definitions for protocol generator service
 */

export type SupportedDomain =
  | 'pcr'
  | 'enzyme-kinetics'
  | 'sir'
  | 'monte-carlo'
  | 'population-genetics'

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

export interface NotebookCell {
  cell_type: 'code' | 'markdown' | 'raw'
  metadata: Record<string, unknown>
  source: string | string[]
  execution_count?: number | null
  outputs?: unknown[]
}

export interface NotebookFormat {
  cells: NotebookCell[]
  metadata: Record<string, unknown>
  nbformat: number
  nbformat_minor: number
}

export interface PipelineResult {
  success: boolean
  domain: SupportedDomain
  protocol?: GeneratedProtocol
  notebook?: NotebookFormat
  error?: string
  executionTimeMs?: number
}

export interface DomainTemplate {
  domain: SupportedDomain
  systemPrompt: string
  jsonSchema: unknown
  governingEquations: string
  exampleParameters: Record<string, unknown>
}

export const DOMAIN_KEYWORDS: Record<SupportedDomain, string[]> = {
  pcr: ['pcr', 'dna amplification', 'thermocycler', 'primer', 'polymerase', 'amplify'],
  'enzyme-kinetics': [
    'enzyme',
    'michaelis-menten',
    'substrate',
    'kinetics',
    'velocity',
    'km',
    'vmax',
  ],
  sir: [
    'disease',
    'epidemic',
    'sir model',
    'seir',
    'infection',
    'outbreak',
    'spread',
    'transmission',
  ],
  'monte-carlo': [
    'monte carlo',
    'random sampling',
    'stochastic',
    'bootstrap',
    'simulation',
    'probability',
  ],
  'population-genetics': [
    'allele',
    'hardy-weinberg',
    'drift',
    'genetics',
    'population',
    'frequency',
  ],
}
