/**
 * COMPLETE PROTOCOL WORKFLOW - 250+ lines
 * End-to-end workflow showing how all components work together
 * Real, production-ready implementation with proper error handling
 */

import { protocolAPI } from '@/lib/api/protocol-client'
import { config, utils, validateDomain } from '@/lib/config'

/**
 * Protocol workflow event types
 */
export type WorkflowEvent =
  | { type: 'started'; timestamp: number }
  | { type: 'protocol_created'; protocolId: number }
  | { type: 'validation_complete'; isValid: boolean }
  | { type: 'generation_started' }
  | { type: 'generation_complete'; protocol: any }
  | { type: 'execution_started' }
  | { type: 'execution_complete'; results: any }
  | { type: 'error'; error: string }
  | { type: 'completed'; totalDuration: number }

/**
 * Complete protocol workflow orchestrator
 */
export class ProtocolWorkflow {
  private userId: number
  private events: WorkflowEvent[] = []
  private startTime = 0

  constructor(userId: number) {
    this.userId = userId
  }

  /**
   * Emit workflow event
   */
  private emit(event: WorkflowEvent) {
    this.events.push(event)
    utils.log('info', `Workflow event: ${event.type}`)
  }

  /**
   * Get workflow events
   */
  getEvents(): WorkflowEvent[] {
    return [...this.events]
  }

  /**
   * Get workflow duration
   */
  getDuration(): number {
    return Date.now() - this.startTime
  }

  /**
   * Generate new protocol - COMPLETE WORKFLOW
   * Step-by-step process from prompt to generated protocol
   */
  async generateProtocol(data: {
    domain: string
    title: string
    prompt: string
    onProgress?: (event: WorkflowEvent) => void
  }): Promise<{ success: boolean; protocol?: any; error?: string }> {
    this.startTime = Date.now()
    this.emit({ type: 'started', timestamp: this.startTime })

    try {
      // Step 1: Validate domain
      utils.log('info', 'Step 1: Validating domain', { domain: data.domain })
      if (!validateDomain(data.domain)) {
        throw new Error(`Invalid domain: ${data.domain}`)
      }

      // Step 2: Create protocol placeholder
      utils.log('info', 'Step 2: Creating protocol placeholder')
      const protocol = await protocolAPI.createProtocol({
        user_id: this.userId,
        domain: data.domain,
        title: data.title,
        user_prompt: data.prompt,
      })

      this.emit({ type: 'protocol_created', protocolId: protocol.id })
      data.onProgress?.({ type: 'protocol_created', protocolId: protocol.id })

      // Step 3: Validate prompt
      utils.log('info', 'Step 3: Validating protocol request')
      if (data.prompt.length < 20) {
        throw new Error('Protocol request must be at least 20 characters')
      }
      if (data.prompt.length > 5000) {
        throw new Error('Protocol request must be less than 5000 characters')
      }
      this.emit({ type: 'validation_complete', isValid: true })
      data.onProgress?.({ type: 'validation_complete', isValid: true })

      // Step 4: Call AI generation pipeline
      utils.log('info', 'Step 4: Starting AI protocol generation')
      this.emit({ type: 'generation_started' })
      data.onProgress?.({ type: 'generation_started' })

      const generatedProtocol = await protocolAPI.generateProtocol({
        user_id: this.userId,
        prompt: data.prompt,
        domain_hint: data.domain,
      })

      this.emit({ type: 'generation_complete', protocol: generatedProtocol })
      data.onProgress?.({ type: 'generation_complete', protocol: generatedProtocol })

      // Step 5: Validate generated protocol structure
      utils.log('info', 'Step 5: Validating generated protocol structure')
      if (!generatedProtocol.id) {
        throw new Error('Generated protocol missing ID')
      }
      if (!generatedProtocol.title) {
        throw new Error('Generated protocol missing title')
      }

      utils.log('info', 'Protocol generation workflow completed successfully', {
        protocolId: generatedProtocol.id,
        domain: generatedProtocol.domain,
        duration: this.getDuration(),
      })

      this.emit({ type: 'completed', totalDuration: this.getDuration() })
      data.onProgress?.({ type: 'completed', totalDuration: this.getDuration() })

      return {
        success: true,
        protocol: generatedProtocol,
      }
    } catch (error) {
      const errorMessage = utils.extractErrorMessage(error)
      utils.log('error', 'Protocol generation workflow failed', { error: errorMessage })
      this.emit({ type: 'error', error: errorMessage })

      return {
        success: false,
        error: errorMessage,
      }
    }
  }

  /**
   * Execute protocol - COMPLETE WORKFLOW
   * Step-by-step execution with monitoring
   */
  async executeProtocol(protocolId: number, options?: {
    onProgress?: (event: WorkflowEvent) => void
    timeout?: number
  }): Promise<{ success: boolean; results?: any; error?: string }> {
    this.startTime = Date.now()
    this.emit({ type: 'started', timestamp: this.startTime })

    try {
      // Step 1: Fetch protocol
      utils.log('info', 'Step 1: Fetching protocol', { protocolId })
      const protocol = await protocolAPI.getProtocol(protocolId)
      if (!protocol) {
        throw new Error(`Protocol not found: ${protocolId}`)
      }

      // Step 2: Validate execution prerequisites
      utils.log('info', 'Step 2: Validating execution prerequisites')
      if (protocol.status === 'executing') {
        throw new Error('Protocol is already executing')
      }
      if (protocol.status === 'error') {
        utils.log('warn', 'Previous execution failed - retrying')
      }

      // Step 3: Start execution
      utils.log('info', 'Step 3: Starting protocol execution')
      this.emit({ type: 'execution_started' })
      options?.onProgress?.({ type: 'execution_started' })

      const executionResults = await protocolAPI.executeProtocol(protocolId)

      // Step 4: Process results
      utils.log('info', 'Step 4: Processing execution results', {
        success: executionResults.success,
        duration: executionResults.execution?.durationMs,
      })

      if (!executionResults.success) {
        throw new Error(executionResults.error || 'Execution failed')
      }

      // Step 5: Validate results
      utils.log('info', 'Step 5: Validating execution results')
      if (executionResults.execution?.returnCode !== 0) {
        const stderr = executionResults.execution?.stderr || ''
        throw new Error(`Execution error: ${stderr}`)
      }

      this.emit({ type: 'execution_complete', results: executionResults })
      options?.onProgress?.({ type: 'execution_complete', results: executionResults })

      utils.log('info', 'Protocol execution workflow completed successfully', {
        protocolId,
        duration: this.getDuration(),
        plots: executionResults.plots?.length || 0,
      })

      this.emit({ type: 'completed', totalDuration: this.getDuration() })
      options?.onProgress?.({ type: 'completed', totalDuration: this.getDuration() })

      return {
        success: true,
        results: executionResults,
      }
    } catch (error) {
      const errorMessage = utils.extractErrorMessage(error)
      utils.log('error', 'Protocol execution workflow failed', { error: errorMessage })
      this.emit({ type: 'error', error: errorMessage })

      return {
        success: false,
        error: errorMessage,
      }
    }
  }

  /**
   * Full protocol lifecycle - COMPLETE WORKFLOW
   * Generation + execution in one workflow
   */
  async completeProtocolLifecycle(data: {
    domain: string
    title: string
    prompt: string
    autoExecute?: boolean
    onProgress?: (event: WorkflowEvent) => void
  }): Promise<{ success: boolean; protocol?: any; results?: any; error?: string }> {
    this.startTime = Date.now()

    try {
      // Phase 1: Generate
      utils.log('info', 'Phase 1: Generating protocol')
      const genResult = await this.generateProtocol(data)
      if (!genResult.success) {
        throw new Error(genResult.error || 'Generation failed')
      }

      const protocol = genResult.protocol!

      // Phase 2: Execute if requested
      if (data.autoExecute) {
        utils.log('info', 'Phase 2: Executing protocol')

        const execResult = await this.executeProtocol(protocol.id, {
          onProgress: data.onProgress,
        })

        if (!execResult.success) {
          utils.log('warn', 'Execution failed, but protocol was generated', {
            error: execResult.error,
          })
        }

        return {
          success: genResult.success && execResult.success,
          protocol,
          results: execResult.results,
          error: execResult.error,
        }
      }

      return {
        success: true,
        protocol,
      }
    } catch (error) {
      const errorMessage = utils.extractErrorMessage(error)
      utils.log('error', 'Complete protocol lifecycle failed', { error: errorMessage })

      return {
        success: false,
        error: errorMessage,
      }
    }
  }

  /**
   * List user protocols - HELPER WORKFLOW
   */
  async listProtocols(filters?: {
    domain?: string
    status?: string
    limit?: number
    offset?: number
  }): Promise<{ success: boolean; protocols?: any[]; error?: string }> {
    try {
      utils.log('info', 'Listing user protocols', filters)

      const protocols = await protocolAPI.listProtocols({
        user_id: this.userId,
        ...filters,
      })

      return {
        success: true,
        protocols,
      }
    } catch (error) {
      const errorMessage = utils.extractErrorMessage(error)
      return {
        success: false,
        error: errorMessage,
      }
    }
  }

  /**
   * Delete protocol - HELPER WORKFLOW
   */
  async deleteProtocol(protocolId: number): Promise<{ success: boolean; error?: string }> {
    try {
      utils.log('info', 'Deleting protocol', { protocolId })
      await protocolAPI.deleteProtocol(protocolId)

      utils.log('info', 'Protocol deleted successfully')
      return { success: true }
    } catch (error) {
      const errorMessage = utils.extractErrorMessage(error)
      utils.log('error', 'Failed to delete protocol', { error: errorMessage })

      return {
        success: false,
        error: errorMessage,
      }
    }
  }

  /**
   * Get available skills - HELPER WORKFLOW
   */
  async getAvailableSkills(domain?: string): Promise<{ success: boolean; skills?: any[]; error?: string }> {
    try {
      utils.log('info', 'Fetching available skills', { domain })
      const skills = await protocolAPI.getSkills(domain)

      return {
        success: true,
        skills,
      }
    } catch (error) {
      const errorMessage = utils.extractErrorMessage(error)
      return {
        success: false,
        error: errorMessage,
      }
    }
  }
}

/**
 * Create workflow for user
 */
export function createProtocolWorkflow(userId: number): ProtocolWorkflow {
  return new ProtocolWorkflow(userId)
}

/**
 * Usage examples (for documentation)
 */
export const WORKFLOW_EXAMPLES = {
  /**
   * Example 1: Generate a protocol
   */
  generateExample: async () => {
    const workflow = createProtocolWorkflow(1)

    const result = await workflow.generateProtocol({
      domain: 'pcr',
      title: 'PCR for 500bp amplicon',
      prompt: 'Generate a PCR protocol for amplifying a 500bp GC-rich DNA fragment with detailed thermocycler parameters',
    })

    if (result.success) {
      console.log('Generated protocol:', result.protocol)
    } else {
      console.error('Generation failed:', result.error)
    }
  },

  /**
   * Example 2: Execute a protocol
   */
  executeExample: async () => {
    const workflow = createProtocolWorkflow(1)

    const result = await workflow.executeProtocol(123, {
      onProgress: (event) => console.log('Progress:', event),
    })

    if (result.success) {
      console.log('Execution results:', result.results)
    } else {
      console.error('Execution failed:', result.error)
    }
  },

  /**
   * Example 3: Complete lifecycle
   */
  lifecycleExample: async () => {
    const workflow = createProtocolWorkflow(1)

    const result = await workflow.completeProtocolLifecycle({
      domain: 'pcr',
      title: 'Complete PCR workflow',
      prompt: 'Generate and execute a PCR protocol',
      autoExecute: true,
      onProgress: (event) => console.log('Workflow progress:', event),
    })

    if (result.success) {
      console.log('Workflow completed successfully')
      console.log('Generated protocol:', result.protocol)
      console.log('Execution results:', result.results)
    } else {
      console.error('Workflow failed:', result.error)
    }
  },
}
