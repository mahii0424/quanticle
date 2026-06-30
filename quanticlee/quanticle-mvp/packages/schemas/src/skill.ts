import { z } from 'zod'

/**
 * Skill query/filter parameters
 */
export const SkillQuerySchema = z.object({
  domain: z
    .enum(['pcr', 'enzyme-kinetics', 'sir', 'monte-carlo', 'population-genetics'])
    .optional(),
  limit: z.number().int().min(1).max(100).default(20),
  offset: z.number().int().min(0).default(0),
})

export type SkillQuery = z.infer<typeof SkillQuerySchema>

/**
 * Skill response
 */
export const SkillResponseSchema = z.object({
  success: z.boolean(),
  data: z
    .array(
      z.object({
        id: z.number(),
        domain: z.string(),
        skillName: z.string(),
        version: z.string(),
        successRatePercent: z.number(),
        createdAt: z.string().datetime(),
      })
    )
    .optional(),
  error: z.string().optional(),
})

export type SkillResponse = z.infer<typeof SkillResponseSchema>
