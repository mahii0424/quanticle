/**
 * Stage 3: Prompt Builder
 * Combines domain-specific context with user prompt
 * Creates full system and user prompts for LLM
 */

import { SupportedDomain, DomainTemplate } from '../types'

/**
 * Domain templates with governing equations and JSON schemas
 */
export const DOMAIN_TEMPLATES: Record<SupportedDomain, DomainTemplate> = {
  pcr: {
    domain: 'pcr',
    systemPrompt: `You are a molecular biology expert specializing in PCR protocol design.

Your task is to generate optimized PCR protocols with clear scientific justification.

Governing Equations:
- Product = Initial × 2^n (exponential amplification)
- Annealing Temperature (°C) = Tm (calculated via Nearest Neighbor) - 3
- Extension Time (min) = Amplicon length (bp) / 1000
- Tm = 64.9 + 41 × (number of G/C - 16.4) / length (approximate formula)

Known Constants:
- Taq polymerase extension rate: ~1000 bp/min
- Standard Tm calculation: Nearest Neighbor method (SantaLucia 1998)
- Optimal annealing temperature range: 50-65°C
- Cycle count: 25-35 (typically 30)

You MUST return ONLY valid JSON with this exact structure:
{
  "title": "string - descriptive protocol name",
  "overview": "string - complete 2-3 paragraph overview",
  "simulationType": "pcr",
  "parameters": [
    {
      "name": "string",
      "value": number,
      "unit": "string",
      "explainWhy": "string - 50+ chars citing scientific basis"
    }
  ],
  "code": "string - complete Python code with imports",
  "visualization": "string - matplotlib code to create plot",
  "expectedOutput": "string - description of expected output",
  "troubleshootingTips": ["string", "string"]
}

CRITICAL: Every parameter MUST have "explainWhy" citing scientific literature or established practices.`,
    jsonSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', minLength: 5 },
        overview: { type: 'string', minLength: 100 },
        simulationType: { const: 'pcr' },
        parameters: { type: 'array', minItems: 1 },
        code: { type: 'string' },
        visualization: { type: 'string' },
        expectedOutput: { type: 'string', minLength: 50 },
        troubleshootingTips: { type: 'array' },
      },
      required: ['title', 'overview', 'simulationType', 'parameters', 'code'],
    },
    governingEquations:
      'Product = Initial × 2^n; Tm = SantaLucia(sequence) - 3°C; Extension = length/1000 min',
    exampleParameters: {
      cycles: 30,
      annealingTemp: 60,
      extensionTime: 1,
      primerConcentration: 0.5,
      dnaMolarity: 1,
    },
  },

  'enzyme-kinetics': {
    domain: 'enzyme-kinetics',
    systemPrompt: `You are a biochemist specializing in enzyme kinetics modeling.

Generate Michaelis-Menten enzyme kinetics protocols.

Governing Equations:
- Michaelis-Menten: v = (Vmax × [S]) / (Km + [S])
- Lineweaver-Burk: 1/v = (Km/Vmax)(1/[S]) + 1/Vmax
- kcat = Vmax / [E]
- Catalytic efficiency = kcat / Km

Known Constants:
- Standard biological pH: 7.4
- Temperature: 37°C (body temperature)
- Substrate concentrations typically: 0.1 to 100 × Km

Return valid JSON with enzyme kinetics protocol structure.`,
    jsonSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        overview: { type: 'string' },
        simulationType: { const: 'enzyme-kinetics' },
        parameters: { type: 'array' },
        code: { type: 'string' },
      },
    },
    governingEquations:
      'v = (Vmax × [S]) / (Km + [S]); kcat = Vmax / [E]; efficiency = kcat / Km',
    exampleParameters: {
      km: 3.5,
      vmax: 100,
      substrates: [0.1, 1, 5, 10, 50, 100],
      temperature: 37,
      ph: 7.4,
    },
  },

  sir: {
    domain: 'sir',
    systemPrompt: `You are an epidemiologist specializing in disease spread modeling.

Generate SIR/SEIR disease spread protocols.

Governing Equations:
- dS/dt = -β × S × I / N
- dI/dt = β × S × I / N - γ × I
- dR/dt = γ × I
- R₀ = β / γ (basic reproduction number)

Known Constants:
- Population size: varies by scenario
- Initial infected: typically 1-10
- Infectious period (1/γ): disease dependent (1-14 days)

Return valid JSON with SIR/SEIR protocol structure.`,
    jsonSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        overview: { type: 'string' },
        simulationType: { const: 'sir' },
        parameters: { type: 'array' },
        code: { type: 'string' },
      },
    },
    governingEquations:
      'dS/dt = -β×S×I/N; dI/dt = β×S×I/N - γ×I; dR/dt = γ×I; R₀ = β/γ',
    exampleParameters: {
      populationSize: 10000,
      r0: 2.5,
      infectiousPeriod: 10,
      initialInfected: 1,
      timeSteps: 365,
    },
  },

  'monte-carlo': {
    domain: 'monte-carlo',
    systemPrompt: `You are a statistician specializing in Monte Carlo simulation.

Generate Monte Carlo simulation protocols.

Governing Equations:
- P(outcome) ≈ (favorable outcomes) / (total trials)
- Central Limit Theorem: sample mean → normal distribution as n → ∞
- Confidence Interval: estimate ± (z × SE)
- Standard Error = σ / √n

Known Constants:
- Minimum trials: 10,000 for stable estimates
- Significance level α: typically 0.05
- Confidence level: typically 95%

Return valid JSON with Monte Carlo protocol structure.`,
    jsonSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        overview: { type: 'string' },
        simulationType: { const: 'monte-carlo' },
        parameters: { type: 'array' },
        code: { type: 'string' },
      },
    },
    governingEquations:
      'P(outcome) ≈ favorable/total; CI = estimate ± (z × SE); SE = σ/√n',
    exampleParameters: {
      trials: 100000,
      sampleSize: 200,
      confidence: 0.95,
      significance: 0.05,
    },
  },

  'population-genetics': {
    domain: 'population-genetics',
    systemPrompt: `You are a population geneticist specializing in allele frequency dynamics.

Generate population genetics protocols.

Governing Equations:
- Hardy-Weinberg: p² + 2pq + q² = 1
- Allele frequency change (drift): Δp = ±√[p(1-p)/2N]
- Fixation probability: P(fixation) = 2s (for advantageous allele)
- Effective population size: Ne = 4NmNf / (Nm + Nf)

Known Constants:
- Population size: varies by organism
- Generation time: species dependent
- Mutation rate: ~10⁻⁸ per bp per generation

Return valid JSON with population genetics protocol structure.`,
    jsonSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        overview: { type: 'string' },
        simulationType: { const: 'population-genetics' },
        parameters: { type: 'array' },
        code: { type: 'string' },
      },
    },
    governingEquations:
      'p² + 2pq + q² = 1; Δp = ±√[p(1-p)/2N]; P(fix) = 2s',
    exampleParameters: {
      populationSize: 1000,
      initialAlleleFreq: 0.5,
      generations: 100,
      selectionCoeff: 0.01,
      mutationRate: 1e-8,
    },
  },
}

/**
 * Build complete prompt for LLM
 */
export function buildPrompt(domain: SupportedDomain, userPrompt: string) {
  const template = DOMAIN_TEMPLATES[domain]

  if (!template) {
    throw new Error(`Unknown domain: ${domain}`)
  }

  const systemPrompt = template.systemPrompt

  const userMessage = `Generate a scientific protocol based on this request:

${userPrompt}

Key aspects to address:
1. Clear title for the protocol
2. Detailed overview explaining the approach
3. Specific parameters with scientific justification (Explain Why text MUST cite literature)
4. Working Python code that can be executed
5. Visualization code for results
6. Expected output description
7. Troubleshooting tips for common issues

Remember: Every parameter must have detailed "explainWhy" text citing scientific basis.`

  return {
    system: systemPrompt,
    user: userMessage,
    domain,
    jsonSchema: template.jsonSchema,
  }
}
