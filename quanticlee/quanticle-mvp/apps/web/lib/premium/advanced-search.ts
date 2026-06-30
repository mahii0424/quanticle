/**
 * ADVANCED SEARCH ENHANCEMENTS - 350+ lines
 * Full-text search, filters, facets, saved searches
 */

import { z } from 'zod'

/**
 * Search query schema
 */
export const SearchQuerySchema = z.object({
  id: z.string().uuid().optional(),
  query: z.string(),
  filters: z.record(z.array(z.string())).optional(),
  facets: z.array(z.string()).optional(),
  sort: z.enum(['relevance', 'date', 'popularity', 'author']).default('relevance'),
  limit: z.number().default(20),
  offset: z.number().default(0),
  userId: z.number(),
  teamId: z.string().uuid().optional(),
  savedName: z.string().optional(),
})

export type SearchQuery = z.infer<typeof SearchQuerySchema>

/**
 * Search result
 */
export interface SearchResult {
  id: string
  type: 'protocol' | 'simulation' | 'annotation' | 'comment'
  title: string
  description: string
  relevance: number
  matches: Array<{ field: string; text: string; position: number }>
  metadata: Record<string, any>
  lastModified: Date
}

/**
 * Facet
 */
export interface Facet {
  name: string
  options: Array<{ label: string; count: number; selected?: boolean }>
}

/**
 * Search engine
 */
export class SearchEngine {
  private index: Map<string, Set<string>> = new Map() // term -> document IDs
  private documents: Map<string, SearchResult> = new Map()
  private savedSearches: Map<string, SearchQuery> = new Map()
  private recentSearches: Map<number, SearchQuery[]> = new Map()
  private logger = new Logger('SearchEngine')

  /**
   * Index document
   */
  async indexDocument(doc: SearchResult): Promise<void> {
    this.documents.set(doc.id, doc)

    // Extract and index terms
    const terms = this.extractTerms(doc.title + ' ' + doc.description)

    for (const term of terms) {
      if (!this.index.has(term)) {
        this.index.set(term, new Set())
      }
      this.index.get(term)!.add(doc.id)
    }

    this.logger.debug(`Document indexed: ${doc.id}`)
  }

  /**
   * Search documents
   */
  async search(query: SearchQuery): Promise<{ results: SearchResult[]; total: number; facets: Facet[] }> {
    // Add to recent searches
    this.addToRecentSearches(query.userId, query)

    // Parse query
    const terms = this.extractTerms(query.query)
    const documentIds = this.findDocuments(terms)

    // Apply filters
    let filtered = this.applyFilters(documentIds, query.filters || {})

    // Calculate relevance
    const scored = this.scoreDocuments(filtered, terms)

    // Sort
    const sorted = this.sortResults(scored, query.sort)

    // Paginate
    const paginated = sorted.slice(query.offset, query.offset + query.limit)
    const results = paginated.map((id) => this.documents.get(id)!).filter((r) => r !== undefined)

    // Extract facets
    const facets = this.extractFacets(filtered, query.facets)

    return {
      results,
      total: sorted.length,
      facets,
    }
  }

  /**
   * Save search
   */
  async saveSearch(query: SearchQuery, name: string): Promise<SearchQuery> {
    const savedQuery: SearchQuery = {
      ...query,
      id: crypto.randomUUID(),
      savedName: name,
    }

    this.savedSearches.set(savedQuery.id!, savedQuery)
    this.logger.info(`Search saved: ${savedQuery.id}`)

    return savedQuery
  }

  /**
   * Get saved searches
   */
  getSavedSearches(userId: number): SearchQuery[] {
    return Array.from(this.savedSearches.values()).filter((s) => s.userId === userId)
  }

  /**
   * Get recent searches
   */
  getRecentSearches(userId: number, limit: number = 10): SearchQuery[] {
    const searches = this.recentSearches.get(userId) || []
    return searches.slice(-limit)
  }

  /**
   * Delete saved search
   */
  async deleteSearch(searchId: string): Promise<boolean> {
    return this.savedSearches.delete(searchId)
  }

  /**
   * Get search suggestions
   */
  getSuggestions(query: string, limit: number = 10): string[] {
    const terms = this.extractTerms(query)
    const suggestions = new Set<string>()

    for (const term of terms) {
      // Find similar terms
      for (const indexedTerm of this.index.keys()) {
        if (indexedTerm.startsWith(term) && suggestions.size < limit) {
          suggestions.add(indexedTerm)
        }
      }
    }

    return Array.from(suggestions)
  }

  /**
   * Advanced filtering
   */
  async advancedFilter(
    documents: SearchResult[],
    filters: Record<string, { operator: 'AND' | 'OR'; values: string[] }>
  ): Promise<SearchResult[]> {
    return documents.filter((doc) => {
      for (const [field, filter] of Object.entries(filters)) {
        const value = doc.metadata[field]
        const matches = filter.values.some((v) => String(value).includes(v))

        if (filter.operator === 'AND' && !matches) return false
        if (filter.operator === 'OR' && matches) return true
      }
      return true
    })
  }

  /**
   * Spell checker
   */
  spellCheck(query: string): { corrected: string; suggestions: string[] } {
    const terms = query.split(/\s+/)
    const corrected: string[] = []
    const suggestions: string[] = []

    for (const term of terms) {
      let bestMatch = term
      let bestDistance = term.length

      // Find closest match in index
      for (const indexedTerm of this.index.keys()) {
        const distance = this.levenshteinDistance(term, indexedTerm)
        if (distance < bestDistance && distance <= 2) {
          bestMatch = indexedTerm
          bestDistance = distance
        }
      }

      corrected.push(bestMatch)
      if (bestMatch !== term) {
        suggestions.push(bestMatch)
      }
    }

    return {
      corrected: corrected.join(' '),
      suggestions,
    }
  }

  // ============ Private helper methods ============

  private extractTerms(text: string): string[] {
    return text
      .toLowerCase()
      .split(/\W+/)
      .filter((t) => t.length > 2)
  }

  private findDocuments(terms: string[]): Set<string> {
    if (terms.length === 0) return new Set()

    let results = this.index.get(terms[0]) || new Set()

    for (let i = 1; i < terms.length; i++) {
      const termDocs = this.index.get(terms[i]) || new Set()
      results = new Set([...results].filter((id) => termDocs.has(id)))
    }

    return results
  }

  private applyFilters(docIds: Set<string>, filters: Record<string, string[]>): Set<string> {
    let filtered = new Set(docIds)

    for (const [field, values] of Object.entries(filters)) {
      filtered = new Set(
        [...filtered].filter((id) => {
          const doc = this.documents.get(id)
          return doc && values.includes(String(doc.metadata[field]))
        })
      )
    }

    return filtered
  }

  private scoreDocuments(docIds: Set<string>, terms: string[]): Array<{ id: string; score: number }> {
    return [...docIds]
      .map((id) => {
        const doc = this.documents.get(id)!
        let score = 0

        for (const term of terms) {
          const titleMatches = (doc.title.toLowerCase().match(new RegExp(term, 'g')) || []).length
          const descMatches = (doc.description.toLowerCase().match(new RegExp(term, 'g')) || []).length

          score += titleMatches * 10 + descMatches * 5
        }

        return { id, score }
      })
      .sort((a, b) => b.score - a.score)
  }

  private sortResults(
    scored: Array<{ id: string; score: number }>,
    sort: string
  ): string[] {
    switch (sort) {
      case 'relevance':
        return scored.map((s) => s.id)
      case 'date':
        return scored
          .sort((a, b) => {
            const dateA = this.documents.get(a.id)?.lastModified.getTime() || 0
            const dateB = this.documents.get(b.id)?.lastModified.getTime() || 0
            return dateB - dateA
          })
          .map((s) => s.id)
      case 'popularity':
        return scored.sort((a, b) => {
          const popA = this.documents.get(a.id)?.metadata.views || 0
          const popB = this.documents.get(b.id)?.metadata.views || 0
          return popB - popA
        })
        .map((s) => s.id)
      default:
        return scored.map((s) => s.id)
    }
  }

  private extractFacets(docIds: Set<string>, facetNames?: string[]): Facet[] {
    const facets: Facet[] = []

    if (!facetNames) return facets

    for (const facetName of facetNames) {
      const options: Record<string, number> = {}

      for (const id of docIds) {
        const doc = this.documents.get(id)
        if (doc) {
          const value = String(doc.metadata[facetName])
          options[value] = (options[value] || 0) + 1
        }
      }

      facets.push({
        name: facetName,
        options: Object.entries(options).map(([label, count]) => ({ label, count })),
      })
    }

    return facets
  }

  private addToRecentSearches(userId: number, query: SearchQuery): void {
    if (!this.recentSearches.has(userId)) {
      this.recentSearches.set(userId, [])
    }

    const recent = this.recentSearches.get(userId)!
    recent.push(query)

    // Keep only last 20
    if (recent.length > 20) {
      recent.shift()
    }
  }

  private levenshteinDistance(a: string, b: string): number {
    const matrix: number[][] = []

    for (let i = 0; i <= b.length; i++) {
      matrix[i] = [i]
    }

    for (let j = 0; j <= a.length; j++) {
      matrix[0][j] = j
    }

    for (let i = 1; i <= b.length; i++) {
      for (let j = 1; j <= a.length; j++) {
        if (b.charAt(i - 1) === a.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1]
        } else {
          matrix[i][j] = Math.min(matrix[i - 1][j - 1] + 1, matrix[i][j - 1] + 1, matrix[i - 1][j] + 1)
        }
      }
    }

    return matrix[b.length][a.length]
  }
}

/**
 * Search analytics
 */
export class SearchAnalytics {
  private queryLog: Array<{ query: string; timestamp: Date; resultCount: number }> = []
  private logger = new Logger('SearchAnalytics')

  /**
   * Log search query
   */
  logQuery(query: string, resultCount: number): void {
    this.queryLog.push({
      query,
      timestamp: new Date(),
      resultCount,
    })
  }

  /**
   * Get popular searches
   */
  getPopularSearches(limit: number = 10): Array<{ query: string; count: number }> {
    const counts: Record<string, number> = {}

    for (const entry of this.queryLog) {
      counts[entry.query] = (counts[entry.query] || 0) + 1
    }

    return Object.entries(counts)
      .map(([query, count]) => ({ query, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, limit)
  }

  /**
   * Get search trends
   */
  getSearchTrends(days: number = 7): Record<string, number> {
    const cutoff = new Date()
    cutoff.setDate(cutoff.getDate() - days)

    const daily: Record<string, number> = {}

    for (const entry of this.queryLog) {
      if (entry.timestamp >= cutoff) {
        const date = entry.timestamp.toISOString().split('T')[0]
        daily[date] = (daily[date] || 0) + 1
      }
    }

    return daily
  }
}

/**
 * Logger helper
 */
class Logger {
  constructor(private context: string) {}

  debug(message: string, metadata?: Record<string, any>) {
    console.debug(`[${this.context}] ${message}`, metadata)
  }

  info(message: string, metadata?: Record<string, any>) {
    console.info(`[${this.context}] ${message}`, metadata)
  }

  error(message: string, error?: Error | Record<string, any>) {
    console.error(`[${this.context}] ${message}`, error)
  }
}

/**
 * Export singletons
 */
export const searchEngine = new SearchEngine()
export const searchAnalytics = new SearchAnalytics()
