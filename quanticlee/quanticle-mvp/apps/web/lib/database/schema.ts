import {
  pgTable,
  serial,
  text,
  timestamp,
  integer,
  real,
  json,
  boolean,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'

/**
 * Users table - stores user accounts and subscription info
 */
export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    email: text('email').notNull().unique(),
    name: text('name'),
    subscriptionTier: text('subscription_tier').default('free'), // free, professional, enterprise
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => ({
    emailIdx: uniqueIndex('users_email_idx').on(table.email),
  })
)

/**
 * Protocols table - stores generated protocols with metadata
 */
export const protocols = pgTable(
  'protocols',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    domain: text('domain').notNull(), // pcr, enzyme-kinetics, sir, monte-carlo, population-genetics
    title: text('title').notNull(),
    userPrompt: text('user_prompt').notNull(),
    generatedNotebook: text('generated_notebook').notNull(), // JSON string of .ipynb
    status: text('status').default('draft').notNull(), // draft, executing, complete, error
    errorMessage: text('error_message'),
    executionTimeMs: integer('execution_time_ms'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => ({
    userIdIdx: index('protocols_user_id_idx').on(table.userId),
    domainIdx: index('protocols_domain_idx').on(table.domain),
    createdAtIdx: index('protocols_created_at_idx').on(table.createdAt),
    statusIdx: index('protocols_status_idx').on(table.status),
  })
)

/**
 * Protocol versions table - tracks version history
 */
export const protocolVersions = pgTable(
  'protocol_versions',
  {
    id: serial('id').primaryKey(),
    protocolId: integer('protocol_id')
      .notNull()
      .references(() => protocols.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    notebookJson: text('notebook_json').notNull(),
    executionLog: text('execution_log'),
    simulationResultsJson: text('simulation_results_json'), // JSON: {plots: [...], stats: {...}}
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    protocolIdIdx: index('protocol_versions_protocol_id_idx').on(table.protocolId),
  })
)

/**
 * Skills table - stores domain-specific protocol skills
 * Based on AI-Research-SKILLs format
 */
export const skills = pgTable(
  'skills',
  {
    id: serial('id').primaryKey(),
    domain: text('domain').notNull(), // pcr, enzyme-kinetics, etc.
    skillName: text('skill_name').notNull(), // kebab-case: pcr-protocol-generation
    version: text('version').notNull(), // semantic versioning: 1.0.0
    yamlFrontmatter: text('yaml_frontmatter').notNull(), // YAML metadata as string
    successRatePercent: integer('success_rate_percent').default(0),
    createdByUserId: integer('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    domainIdx: index('skills_domain_idx').on(table.domain),
    skillNameIdx: index('skills_skill_name_idx').on(table.skillName),
  })
)

/**
 * Domain templates table - system prompts and configuration per domain
 * Populated during initialization
 */
export const domainTemplates = pgTable(
  'domain_templates',
  {
    id: serial('id').primaryKey(),
    domain: text('domain').notNull().unique(), // pcr, enzyme-kinetics, etc.
    systemPrompt: text('system_prompt').notNull(), // Full system prompt for LLM
    jsonSchema: text('json_schema').notNull(), // JSON schema for validation as string
    governingEquations: text('governing_equations').notNull(), // Mathematical equations
    exampleParametersJson: text('example_parameters_json').notNull(), // JSON string
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    domainIdx: uniqueIndex('domain_templates_domain_idx').on(table.domain),
  })
)

/**
 * Export types for use throughout application
 */
export type User = typeof users.$inferSelect
export type InsertUser = typeof users.$inferInsert

export type Protocol = typeof protocols.$inferSelect
export type InsertProtocol = typeof protocols.$inferInsert

export type ProtocolVersion = typeof protocolVersions.$inferSelect
export type InsertProtocolVersion = typeof protocolVersions.$inferInsert

export type Skill = typeof skills.$inferSelect
export type InsertSkill = typeof skills.$inferInsert

export type DomainTemplate = typeof domainTemplates.$inferSelect
export type InsertDomainTemplate = typeof domainTemplates.$inferInsert
