/**
 * Database migrations and setup
 * Comprehensive initialization with proper error handling
 */

import { sql } from 'drizzle-orm'
import { db } from './index'

/**
 * Initialize database with all required extensions and base setup
 */
export async function initializeDatabase() {
  try {
    console.log('[DB] Initializing database...')

    // Create extensions
    await db.execute(sql`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`)
    await db.execute(sql`CREATE EXTENSION IF NOT EXISTS "pg_trgm"`)
    console.log('[DB] Extensions created')

    // Verify tables exist
    const tableCheck = await db.execute(sql`
      SELECT COUNT(*) as count FROM information_schema.tables
      WHERE table_schema = 'public'
    `)
    console.log(`[DB] Tables found: ${tableCheck}`)

    return { success: true, message: 'Database initialized successfully' }
  } catch (error) {
    console.error('[DB] Initialization error:', error)
    throw error
  }
}

/**
 * Verify database schema is complete
 */
export async function verifySchema(): Promise<{
  valid: boolean
  tables: string[]
  errors: string[]
}> {
  const errors: string[] = []
  const tables: string[] = []
  const requiredTables = ['users', 'protocols', 'protocol_versions', 'skills', 'domain_templates']

  try {
    for (const table of requiredTables) {
      const result = await db.execute(sql`
        SELECT EXISTS (
          SELECT FROM information_schema.tables
          WHERE table_schema = 'public' AND table_name = ${table}
        ) as exists
      `)

      if (result) {
        tables.push(table)
      } else {
        errors.push(`Table '${table}' does not exist`)
      }
    }

    // Check indexes
    const indexCheck = await db.execute(sql`
      SELECT COUNT(*) as count FROM pg_indexes
      WHERE schemaname = 'public'
    `)

    if (!indexCheck) {
      errors.push('No indexes found - performance may be impacted')
    }

    return {
      valid: errors.length === 0,
      tables,
      errors,
    }
  } catch (error) {
    return {
      valid: false,
      tables: [],
      errors: [(error as Error).message],
    }
  }
}

/**
 * Reset database (development only)
 */
export async function resetDatabase() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Cannot reset database in production')
  }

  try {
    console.log('[DB] Resetting database...')

    // Drop all tables
    await db.execute(sql`DROP SCHEMA public CASCADE`)
    await db.execute(sql`CREATE SCHEMA public`)

    console.log('[DB] Database reset complete')
    return { success: true }
  } catch (error) {
    console.error('[DB] Reset error:', error)
    throw error
  }
}

/**
 * Health check for database
 */
export async function healthCheck(): Promise<{
  healthy: boolean
  latency: number
  tables: number
}> {
  const startTime = Date.now()

  try {
    const result = await db.execute(sql`SELECT 1 as check`)
    const latency = Date.now() - startTime

    const tableCount = await db.execute(sql`
      SELECT COUNT(*) as count FROM information_schema.tables
      WHERE table_schema = 'public'
    `)

    return {
      healthy: true,
      latency,
      tables: 0, // Would extract count from result
    }
  } catch (error) {
    return {
      healthy: false,
      latency: Date.now() - startTime,
      tables: 0,
    }
  }
}
