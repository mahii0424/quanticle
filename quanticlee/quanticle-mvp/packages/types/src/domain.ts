/**
 * Supported research domains for protocol generation
 */

export type SupportedDomain =
  | 'pcr'
  | 'enzyme-kinetics'
  | 'sir'
  | 'monte-carlo'
  | 'population-genetics'

export interface DomainConfig {
  id: SupportedDomain
  name: string
  description: string
  keywords: string[]
  systemPrompt: string
  jsonSchema: unknown
  governingEquations: string
  exampleParameters: Record<string, unknown>
}

export const DOMAINS: Record<SupportedDomain, Omit<DomainConfig, 'systemPrompt' | 'jsonSchema'>> = {
  pcr: {
    id: 'pcr',
    name: 'PCR Amplification',
    description: 'DNA amplification using polymerase chain reaction',
    keywords: ['pcr', 'dna amplification', 'thermocycler', 'primer', 'polymerase'],
    governingEquations: 'Product = Initial × 2^n (exponential amplification)',
    exampleParameters: {
      cycles: 30,
      annealingTemp: 60,
      extensionTime: 1
    }
  },
  'enzyme-kinetics': {
    id: 'enzyme-kinetics',
    name: 'Enzyme Kinetics',
    description: 'Michaelis-Menten enzyme kinetics modeling',
    keywords: ['enzyme', 'michaelis-menten', 'substrate', 'kinetics', 'velocity'],
    governingEquations: 'v = (Vmax × [S]) / (Km + [S])',
    exampleParameters: {
      km: 3.5,
      vmax: 100,
      substrates: [1, 5, 10, 50, 100]
    }
  },
  sir: {
    id: 'sir',
    name: 'SIR/SEIR Epidemiology',
    description: 'Susceptible-Infected-Recovered disease spread modeling',
    keywords: ['disease', 'epidemic', 'sir model', 'seir', 'infection', 'outbreak'],
    governingEquations: 'dS/dt = -β×S×I, dI/dt = β×S×I - γ×I, dR/dt = γ×I',
    exampleParameters: {
      populationSize: 10000,
      r0: 2.5,
      infectiousPeriod: 10
    }
  },
  'monte-carlo': {
    id: 'monte-carlo',
    name: 'Monte Carlo Simulation',
    description: 'Stochastic simulation using random sampling',
    keywords: ['monte carlo', 'random sampling', 'stochastic', 'bootstrap', 'simulation'],
    governingEquations: 'P(outcome) ≈ (favorable outcomes) / (total trials)',
    exampleParameters: {
      trials: 100000,
      confidence: 0.95,
      significanceLevel: 0.05
    }
  },
  'population-genetics': {
    id: 'population-genetics',
    name: 'Population Genetics',
    description: 'Allele frequency change under genetic drift',
    keywords: ['allele', 'hardy-weinberg', 'drift', 'genetics', 'population'],
    governingEquations: 'Δp = ±√[p(1-p)/2N] (Wright-Fisher model)',
    exampleParameters: {
      populationSize: 1000,
      initialAlleleFreq: 0.5,
      generations: 100
    }
  }
}
