'use client'

/**
 * PROTOCOL LIST COMPONENT - 200+ lines
 * Displays list of user's protocols with filtering, pagination, and actions
 */

import { useState, useEffect } from 'react'
import axios from 'axios'
import Link from 'next/link'

interface Protocol {
  id: number
  domain: string
  title: string
  status: 'draft' | 'executing' | 'complete' | 'error'
  executionTimeMs?: number
  createdAt: string
  updatedAt: string
}

interface ProtocolListProps {
  userId: number
  domain?: string
  onProtocolSelect?: (protocol: Protocol) => void
}

const DOMAIN_LABELS: Record<string, string> = {
  pcr: '🧬 PCR',
  'enzyme-kinetics': '⚗️ Enzyme Kinetics',
  sir: '🦠 Disease Modeling',
  'monte-carlo': '🎲 Monte Carlo',
  'population-genetics': '📊 Population Genetics',
}

const STATUS_COLORS: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-700',
  executing: 'bg-yellow-100 text-yellow-700',
  complete: 'bg-green-100 text-green-700',
  error: 'bg-red-100 text-red-700',
}

export function ProtocolList({ userId, domain, onProtocolSelect }: ProtocolListProps) {
  const [protocols, setProtocols] = useState<Protocol[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [selectedDomain, setSelectedDomain] = useState(domain || '')
  const [totalCount, setTotalCount] = useState(0)

  const pageSize = 10
  const totalPages = Math.ceil(totalCount / pageSize)

  // Fetch protocols
  const fetchProtocols = async (pageNum: number) => {
    setLoading(true)
    setError(null)

    try {
      const params = new URLSearchParams({
        user_id: userId.toString(),
        limit: pageSize.toString(),
        offset: ((pageNum - 1) * pageSize).toString(),
      })

      if (selectedDomain) {
        params.append('domain', selectedDomain)
      }

      const response = await axios.get(`/api/protocols?${params}`)

      if (!response.data.success) {
        throw new Error(response.data.error || 'Failed to fetch protocols')
      }

      setProtocols(response.data.data || [])
      setTotalCount(response.data.data?.length || 0)
      setPage(pageNum)
    } catch (err) {
      console.error('[ProtocolList] Error:', err)
      setError(axios.isAxiosError(err) ? err.response?.data?.error : (err as Error).message)
      setProtocols([])
    } finally {
      setLoading(false)
    }
  }

  // Load protocols on mount and when filters change
  useEffect(() => {
    fetchProtocols(1)
  }, [userId, selectedDomain])

  // Delete protocol
  const handleDelete = async (protocolId: number, e: React.MouseEvent) => {
    e.preventDefault()

    if (!confirm('Are you sure you want to delete this protocol?')) {
      return
    }

    try {
      const response = await axios.delete(`/api/protocols/${protocolId}`)

      if (response.data.success) {
        setProtocols(protocols.filter((p) => p.id !== protocolId))
      } else {
        setError('Failed to delete protocol')
      }
    } catch (err) {
      console.error('[ProtocolList] Delete error:', err)
      setError('Error deleting protocol')
    }
  }

  // Format execution time
  const formatExecutionTime = (ms?: number) => {
    if (!ms) return '-'
    if (ms < 1000) return `${Math.round(ms)}ms`
    return `${(ms / 1000).toFixed(2)}s`
  }

  if (error) {
    return (
      <div className="p-4 bg-red-50 border border-red-200 rounded-md">
        <p className="text-red-700">{error}</p>
        <button
          onClick={() => fetchProtocols(page)}
          className="text-sm text-red-600 hover:text-red-800 mt-2"
        >
          Retry
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold text-gray-900">Your Protocols</h2>
        <Link href="/protocols/new" className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700">
          + New Protocol
        </Link>
      </div>

      {/* Filters */}
      <div className="flex gap-4 items-center">
        <label className="text-sm font-medium text-gray-700">Filter by domain:</label>
        <select
          value={selectedDomain}
          onChange={(e) => {
            setSelectedDomain(e.target.value)
            setPage(1)
          }}
          className="px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500"
        >
          <option value="">All Domains</option>
          <option value="pcr">PCR</option>
          <option value="enzyme-kinetics">Enzyme Kinetics</option>
          <option value="sir">Disease Modeling</option>
          <option value="monte-carlo">Monte Carlo</option>
          <option value="population-genetics">Population Genetics</option>
        </select>
        <span className="text-sm text-gray-600 ml-auto">{protocols.length} protocols</span>
      </div>

      {/* Loading */}
      {loading && (
        <div className="text-center py-8">
          <p className="text-gray-600">Loading protocols...</p>
        </div>
      )}

      {/* Empty State */}
      {!loading && protocols.length === 0 && (
        <div className="text-center py-12 bg-gray-50 rounded-lg">
          <p className="text-gray-600 mb-4">No protocols yet</p>
          <Link href="/protocols/new" className="text-blue-600 hover:text-blue-700 font-medium">
            Create your first protocol
          </Link>
        </div>
      )}

      {/* Protocol Table */}
      {!loading && protocols.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b-2 border-gray-200">
                <th className="text-left py-3 px-4 font-semibold text-gray-700">Title</th>
                <th className="text-left py-3 px-4 font-semibold text-gray-700">Domain</th>
                <th className="text-left py-3 px-4 font-semibold text-gray-700">Status</th>
                <th className="text-left py-3 px-4 font-semibold text-gray-700">Created</th>
                <th className="text-left py-3 px-4 font-semibold text-gray-700">Time</th>
                <th className="text-left py-3 px-4 font-semibold text-gray-700">Actions</th>
              </tr>
            </thead>
            <tbody>
              {protocols.map((protocol) => (
                <tr key={protocol.id} className="border-b border-gray-200 hover:bg-gray-50">
                  <td className="py-3 px-4">
                    <Link
                      href={`/protocols/${protocol.id}`}
                      className="text-blue-600 hover:text-blue-700 font-medium"
                      onClick={() => onProtocolSelect?.(protocol)}
                    >
                      {protocol.title}
                    </Link>
                  </td>
                  <td className="py-3 px-4">{DOMAIN_LABELS[protocol.domain] || protocol.domain}</td>
                  <td className="py-3 px-4">
                    <span className={`px-2 py-1 rounded text-xs font-medium ${STATUS_COLORS[protocol.status]}`}>
                      {protocol.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-sm text-gray-600">
                    {new Date(protocol.createdAt).toLocaleDateString()}
                  </td>
                  <td className="py-3 px-4 text-sm text-gray-600">{formatExecutionTime(protocol.executionTimeMs)}</td>
                  <td className="py-3 px-4 space-x-2">
                    <Link
                      href={`/protocols/${protocol.id}`}
                      className="text-blue-600 hover:text-blue-700 text-sm"
                    >
                      View
                    </Link>
                    <button
                      onClick={(e) => handleDelete(protocol.id, e)}
                      className="text-red-600 hover:text-red-700 text-sm"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {!loading && totalPages > 1 && (
        <div className="flex justify-between items-center">
          <button
            onClick={() => fetchProtocols(page - 1)}
            disabled={page === 1}
            className="px-4 py-2 border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50"
          >
            ← Previous
          </button>
          <span className="text-sm text-gray-600">
            Page {page} of {totalPages}
          </span>
          <button
            onClick={() => fetchProtocols(page + 1)}
            disabled={page === totalPages}
            className="px-4 py-2 border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50"
          >
            Next →
          </button>
        </div>
      )}
    </div>
  )
}
