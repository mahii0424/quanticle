/**
 * Stage 5: Pydantic Validator
 * Validates generated protocol against schema
 * Ensures all required fields are present and properly formatted
 */

import { z } from 'zod'
import { GeneratedProtocol, SupportedDomain } from '../types'

/**
 * Protocol parameter schema
 */
const ParameterSchema = z.object({
  name: z.string().min(1),
  value: z.union([z.number(), z.string(), z.boolean()]),
  unit: z.string().optional(),
  explainWhy: z.string().min(50, 'Explain Why must be at least 50 characters'),
  range: z
    .object({
      min: z.number(),
      max: z.number(),
    })
    .optional(),
})

/**
 * Generated protocol schema
 */
const GeneratedProtocolSchema = z.object({
  title: z.string().min(5, 'Title must be at least 5 characters'),
  overview: z.string().min(100, 'Overview must be at least 100 characters'),
  simulationType: z.enum(['pcr', 'enzyme-kinetics', 'sir', 'monte-carlo', 'population-genetics']),
  parameters: z
    .array(ParameterSchema)
    .min(1, 'Must have at least one parameter'),
  code: z
    .string()
    .min(50)
    .refine((code) => code.includes('import'), 'Code must include imports'),
  visualization: z
    .string()
    .min(20)
    .refine((code) => code.includes('plot'), 'Visualization must include plot'),
  expectedOutput: z.string().min(50, 'Expected output description required'),
  troubleshootingTips: z.array(z.string()).optional(),
})

/**
 * Validate protocol against schema
 */
export function validateProtocol(data: unknown): GeneratedProtocol {
  try {
    return GeneratedProtocolSchema.parse(data)
  } catch (error) {
    if (error instanceof z.ZodError) {
      const issues = error.errors
        .map((err) => `${err.path.join('.')}: ${err.message}`)
        .join('; ')
      throw new Error(`Validation failed: ${issues}`)
    }
    throw error
  }
}

/**
 * Validate specific field
 */
export function validateField(fieldName: string, value: unknown): boolean {
  const schema = GeneratedProtocolSchema.pick({ [fieldName]: true })
  try {
    schema.parse({ [fieldName]: value })
    return true
  } catch {
    return false
  }
}

/**
 * Get validation error details
 */
export function getValidationErrors(data: unknown): string[] {
  try {
    GeneratedProtocolSchema.parse(data)
    return []
  } catch (error) {
    if (error instanceof z.ZodError) {
      return error.errors.map((err) => `${err.path.join('.')}: ${err.message}`)
    }
    return ['Unknown validation error']
  }
}
