/**
 * Search Page
 */

import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { apiClient } from '../api/client'
import LoadingSpinner from '../components/LoadingSpinner'

interface SearchResult {
  id: string
  type: string
  title: string
  description: string
  relevance: number
}

const SearchPage: React.FC = () => {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hasSearched, setHasSearched] = useState(false)

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!query.trim()) return

    setError(null)
    setLoading(true)
    setHasSearched(true)

    try {
      const data = await apiClient.search(query)
      setResults(data.results)
    } catch (err: any) {
      setError(err.message || 'Search failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
          <h1 className="text-3xl font-bold text-gray-900">Search Protocols</h1>
        </div>
      </header>

      {/* Main content */}
      <main className="max-w-4xl mx-auto py-12 px-4 sm:px-6 lg:px-8">
        {/* Search form */}
        <form onSubmit={handleSearch} className="mb-8">
          <div className="flex gap-2">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search for protocols, domains, keywords..."
              className="flex-1 rounded-md border border-gray-300 px-4 py-2 text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              disabled={loading}
            />
            <button
              type="submit"
              disabled={loading || !query.trim()}
              className="px-6 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed font-medium"
            >
              {loading ? 'Searching...' : 'Search'}
            </button>
          </div>
        </form>

        {/* Error message */}
        {error && (
          <div className="rounded-md bg-red-50 p-4 mb-8">
            <p className="text-sm text-red-700">{error}</p>
          </div>
        )}

        {/* Loading spinner */}
        {loading && <LoadingSpinner />}

        {/* Results */}
        {hasSearched && !loading && (
          <>
            {results.length === 0 ? (
              <div className="text-center py-12 bg-white rounded-lg">
                <p className="text-gray-600">No results found for "{query}"</p>
              </div>
            ) : (
              <div className="space-y-4">
                <p className="text-sm text-gray-600 mb-4">
                  Found {results.length} result{results.length !== 1 ? 's' : ''}
                </p>
                {results.map((result) => (
                  <Link
                    key={result.id}
                    to={
                      result.type === 'protocol'
                        ? `/protocols/${result.id}`
                        : `/simulations/${result.id}`
                    }
                    className="block bg-white p-6 rounded-lg shadow hover:shadow-lg transition"
                  >
                    <div className="flex justify-between items-start">
                      <div className="flex-1">
                        <h3 className="text-lg font-semibold text-blue-600 hover:text-blue-700">
                          {result.title}
                        </h3>
                        <p className="text-gray-600 text-sm mt-2">{result.description}</p>
                      </div>
                      <span className="ml-4 inline-block px-3 py-1 bg-gray-100 text-gray-700 text-xs rounded-full whitespace-nowrap">
                        {result.type}
                      </span>
                    </div>
                    <div className="mt-4">
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className="bg-blue-600 h-2 rounded-full"
                          style={{ width: `${Math.min(result.relevance * 100, 100)}%` }}
                        />
                      </div>
                      <p className="text-xs text-gray-500 mt-1">
                        Relevance: {Math.round(result.relevance * 100)}%
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </>
        )}

        {/* Initial state */}
        {!hasSearched && (
          <div className="text-center py-12 bg-white rounded-lg">
            <p className="text-gray-600">Enter a search query to find protocols and results</p>
          </div>
        )}
      </main>
    </div>
  )
}

export default SearchPage
