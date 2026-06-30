import { z } from 'zod'

/**
 * Request to generate a new protocol
 */
export const GenerateProtocolRequestSchema = z.object({
  prompt: z.string().min(10).max(5000).describe('Plain English protocol description'),
  userId: z.number().int().positive().describe('User ID from auth token'),
  domain: z
    .enum(['pcr', 'enzyme-kinetics', 'sir', 'monte-carlo', 'population-genetics'])
    .optional()
    .describe('Optional domain hint'),
})

export type GenerateProtocolRequest = z.infer<typeof GenerateProtocolRequestSchema>

/**
 * Protocol parameter with scientific justification
 */
export const ProtocolParameterSchema = z.object({
  name: z.string().describe('Parameter name (e.g., annealingTemp)'),
  value: z.union([z.number(), z.string(), z.boolean()]).describe('Parameter value'),
  unit: z.string().optional().describe('Unit of measurement (e.g., °C)'),
  explainWhy: z.string().min(50).describe('Scientific justification for parameter'),
  range: z
    .object({
      min: z.number(),
      max: z.number(),
    })
    .optional()
    .describe('Valid range for parameter'),
})

export type ProtocolParameter = z.infer<typeof ProtocolParameterSchema>

/**
 * Generated protocol (before notebook conversion)
 */
export const GeneratedProtocolSchema = z.object({
  title: z.string().min(5).describe('Protocol title'),
  overview: z.string().min(100).describe('Plain English overview of protocol'),
  simulationType: z.enum(['pcr', 'enzyme-kinetics', 'sir', 'monte-carlo', 'population-genetics']),
  parameters: z.array(ProtocolParameterSchema).min(1),
  code: z.string().includes('import').describe('Python simulation code'),
  visualization: z.string().includes('plot').describe('Plotting code'),
  expectedOutput: z.string().min(100).describe('What output should look like'),
  troubleshootingTips: z.array(z.string()).optional(),
})

export type GeneratedProtocol = z.infer<typeof GeneratedProtocolSchema>

/**
 * Protocol query/filter parameters
 */
export const ProtocolQuerySchema = z.object({
  userId: z.number().int().positive().optional(),
  domain: z
    .enum(['pcr', 'enzyme-kinetics', 'sir', 'monte-carlo', 'population-genetics'])
    .optional(),
  status: z.enum(['draft', 'executing', 'complete', 'error']).optional(),
  limit: z.number().int().min(1).max(100).default(20),
  offset: z.number().int().min(0).default(0),
  sortBy: z.enum(['createdAt', 'updatedAt', 'title']).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
})

export type ProtocolQuery = z.infer<typeof ProtocolQuerySchema>

/**
 * API response for generated protocol
 */
export const GenerateProtocolResponseSchema = z.object({
  success: z.boolean(),
  data: z
    .object({
      id: z.number(),
      domain: z.string(),
      title: z.string(),
      status: z.string(),
      createdAt: z.string().datetime(),
    })
    .optional(),
  error: z.string().optional(),
  executionTime: z.number().optional(),
})

export type GenerateProtocolResponse = z.infer<typeof GenerateProtocolResponseSchema>
