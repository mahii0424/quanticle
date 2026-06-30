/**
 * Skill and domain knowledge types
 */

import type { SupportedDomain } from './domain'

/**
 * AI Research Skill following skill marketplace format
 * Based on AI-Research-SKILLs taxonomy
 */
export interface Skill {
  id: number
  domain: SupportedDomain
  skillName: string
  version: string // semantic versioning
  yamlFrontmatter: SkillMetadata
  successRatePercent: number
  createdByUserId?: number
  createdAt: Date
}

/**
 * YAML frontmatter for skill documentation
 */
export interface SkillMetadata {
  name: string // kebab-case, e.g., 'pcr-protocol-generation'
  description: string // What it does and when to use
  version: string // semantic versioning
  author: string // Creator or "Quanticle Research"
  license: string // MIT, Apache, etc.
  tags: string[] // [PCR, DNA, Molecular Biology, Protocol]
  dependencies?: string[] // Package dependencies
}

/**
 * Protocol template for domain
 */
export interface DomainTemplate {
  id: number
  domain: SupportedDomain
  systemPrompt: string
  jsonSchema: unknown // JSON Schema for validation
  governingEquations: string
  exampleParametersJson: string
  createdAt: Date
}

/**
 * Request to fetch skills
 */
export interface GetSkillsRequest {
  domain?: SupportedDomain
  limit?: number
  offset?: number
}

/**
 * Success metrics from protocol execution
 */
export interface SkillMetrics {
  protocolsGenerated: number
  successRate: number // percentage
  averageExecutionTime: number // milliseconds
  averageUserRating?: number // 1-5 stars
}
