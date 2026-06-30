/**
 * Protocol Executor Service
 * Stage 7: Sandbox Execution
 *
 * Safely executes generated Python protocols with:
 * - Code validation before execution
 * - Subprocess isolation
 * - Timeout protection
 * - Output capture
 * - Plot collection
 * - Error handling
 */

export * from './types'
export * from './validator'
export * from './executor'

export { executeProtocol, executeCode } from './executor'
export { validateCode, hasPlotCommands, extractPlotPaths } from './validator'
