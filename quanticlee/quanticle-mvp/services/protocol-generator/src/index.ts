/**
 * Protocol Generator Service
 * 6-Stage Pipeline for generating scientific research protocols
 *
 * Stages:
 * 1. User Prompt (input from user)
 * 2. Domain Classifier (keyword-based classification)
 * 3. Prompt Builder (adds domain context)
 * 4. LLM Call (Ollama via OpenAI-compatible API)
 * 5. Validator (Zod schema validation)
 * 6. Notebook Generator (Jupyter .ipynb creation)
 */

export * from './types'
export * from './stages/01-domain-classifier'
export * from './stages/03-prompt-builder'
export * from './stages/04-llm-call'
export * from './stages/05-validator'
export * from './stages/06-notebook-generator'
export * from './pipeline'

// Main entry point for protocol generation
export { runPipeline, runPipelineWithRetry } from './pipeline'
