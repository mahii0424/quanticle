/**
 * Stage 1-2: Domain Classification
 * Classifies user prompt to determine which domain (PCR, Enzyme, SIR, etc.)
 * Uses keyword detection for fast, deterministic classification
 */

import { SupportedDomain, DOMAIN_KEYWORDS } from '../types'

/**
 * Classify protocol domain from user prompt
 * Returns domain or throws error if cannot classify
 */
export function classifyDomain(userPrompt: string): SupportedDomain {
  const lowerPrompt = userPrompt.toLowerCase()

  // Check each domain's keywords
  for (const [domain, keywords] of Object.entries(DOMAIN_KEYWORDS)) {
    for (const keyword of keywords) {
      if (lowerPrompt.includes(keyword)) {
        return domain as SupportedDomain
      }
    }
  }

  // If no domain matched, provide helpful error
  throw new Error(
    'Could not classify protocol domain. Please include one of: PCR, enzyme, disease/epidemic, Monte Carlo, or genetics'
  )
}

/**
 * Validate domain is supported
 */
export function isValidDomain(domain: unknown): domain is SupportedDomain {
  const supportedDomains: SupportedDomain[] = [
    'pcr',
    'enzyme-kinetics',
    'sir',
    'monte-carlo',
    'population-genetics',
  ]
  return supportedDomains.includes(domain as SupportedDomain)
}

/**
 * Get domain display name
 */
export function getDomainName(domain: SupportedDomain): string {
  const names: Record<SupportedDomain, string> = {
    pcr: 'PCR Amplification',
    'enzyme-kinetics': 'Enzyme Kinetics',
    sir: 'SIR/SEIR Epidemiology',
    'monte-carlo': 'Monte Carlo Simulation',
    'population-genetics': 'Population Genetics',
  }
  return names[domain]
}
