import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import * as schema from './schema'

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL environment variable is not set')
}

/**
 * Create PostgreSQL connection
 * Using postgres.js driver for Drizzle ORM
 */
const client = postgres(process.env.DATABASE_URL)

/**
 * Create Drizzle ORM instance with schema
 */
export const db = drizzle(client, { schema })

/**
 * Export schema types for use throughout app
 */
export type * from './schema'
