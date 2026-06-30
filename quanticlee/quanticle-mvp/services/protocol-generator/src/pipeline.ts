/**
 * Protocol Generator Pipeline
 * Orchestrates all 6 stages of protocol generation
 * Stage 1-2: Domain Classification
 * Stage 3: Prompt Building
 * Stage 4: LLM Call
 * Stage 5: Validation
 * Stage 6: Notebook Generation
 */

import { classifyDomain, isValidDomain } from './stages/01-domain-classifier'
import { buildPrompt } from './stages/03-prompt-builder'
import { callLLM, parseLLMResponse } from './stages/04-llm-call'
import { validateProtocol, getValidationErrors } from './stages/05-validator'
import { generateNotebook, notebookToJson } from './stages/06-notebook-generator'
import { PipelineResult, SupportedDomain, GeneratedProtocol } from './types'

/**
 * Run complete protocol generation pipeline
 */
export async function runPipeline(userPrompt: string): Promise<PipelineResult> {
  const startTime = Date.now()

  try {
    // Stage 1-2: Classify domain
    console.log('[Pipeline] Stage 1-2: Classifying domain...')
    const domain = classifyDomain(userPrompt)

    if (!isValidDomain(domain)) {
      throw new Error(`Invalid domain: ${domain}`)
    }

    console.log(`[Pipeline] Domain classified: ${domain}`)

    // Stage 3: Build prompt
    console.log('[Pipeline] Stage 3: Building prompt...')
    const { system, user } = buildPrompt(domain, userPrompt)

    // Stage 4: Call LLM
    console.log('[Pipeline] Stage 4: Calling LLM...')
    const llmResponse = await callLLM(system, user)
    console.log('[Pipeline] LLM response received')

    // Parse response
    const parsedResponse = parseLLMResponse(llmResponse)

    // Stage 5: Validate protocol
    console.log('[Pipeline] Stage 5: Validating protocol...')
    let protocol: GeneratedProtocol

    try {
      protocol = validateProtocol(parsedResponse)
      console.log('[Pipeline] Protocol validation passed')
    } catch (validationError) {
      const errors = getValidationErrors(parsedResponse)
      console.error('[Pipeline] Validation failed:', errors)
      throw validationError
    }

    // Stage 6: Generate notebook
    console.log('[Pipeline] Stage 6: Generating notebook...')
    const notebook = generateNotebook(protocol)
    const notebookJson = notebookToJson(notebook)

    const executionTime = Date.now() - startTime

    return {
      success: true,
      domain,
      protocol,
      notebook,
      executionTimeMs: executionTime,
    }
  } catch (error) {
    const executionTime = Date.now() - startTime

    const errorMessage =
      error instanceof Error ? error.message : 'Unknown error in pipeline'

    console.error('[Pipeline] Error:', errorMessage)

    return {
      success: false,
      domain: 'pcr', // Default if classification fails
      error: errorMessage,
      executionTimeMs: executionTime,
    }
  }
}

/**
 * Run pipeline with retry logic
 */
export async function runPipelineWithRetry(
  userPrompt: string,
  maxRetries: number = 1
): Promise<PipelineResult> {
  let lastError: PipelineResult | null = null

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (attempt > 0) {
      console.log(`[Pipeline] Retry attempt ${attempt}/${maxRetries}`)
    }

    const result = await runPipeline(userPrompt)

    if (result.success) {
      return result
    }

    lastError = result
  }

  return lastError || {
    success: false,
    domain: 'pcr',
    error: 'Pipeline failed after retries',
  }
}
