/**
 * Protocols List Page
 */

import React, { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { apiClient } from '../api/client'
import LoadingSpinner from '../components/LoadingSpinner'

interface Protocol {
  id: string
  name: string
  description: string
  domain: string
  createdAt: string
  status: string
}

const ProtocolsPage: React.FC = () => {
  const [protocols, setProtocols] = useState<Protocol[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const navigate = useNavigate()

  const limit = 10

  useEffect(() => {
    const loadProtocols = async () => {
      try {
        setLoading(true)
        const data = await apiClient.getProtocols(page, limit)
        setProtocols(data.protocols)
        setTotal(data.total)
      } catch (err: any) {
        setError(err.message || 'Failed to load protocols')
      } finally {
        setLoading(false)
      }
    }

    loadProtocols()
  }, [page])

  const totalPages = Math.ceil(total / limit)

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8 flex justify-between items-center">
          <h1 className="text-3xl font-bold text-gray-900">Protocols</h1>
          <Link
            to="/protocols/create"
            className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
          >
            + New Protocol
          </Link>
        </div>
      </header>

      {/* Main content */}
      <main className="max-w-7xl mx-auto py-12 px-4 sm:px-6 lg:px-8">
        {loading ? (
          <LoadingSpinner />
        ) : error ? (
          <div className="rounded-md bg-red-50 p-4">
            <p className="text-sm text-red-700">{error}</p>
          </div>
        ) : protocols.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-gray-600 mb-4">No protocols yet. Create your first one!</p>
            <Link
              to="/protocols/create"
              className="inline-block px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
            >
              Create Protocol
            </Link>
          </div>
        ) : (
          <>
            {/* Protocols grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
              {protocols.map((protocol) => (
                <Link
                  key={protocol.id}
                  to={`/protocols/${protocol.id}`}
                  className="bg-white rounded-lg shadow hover:shadow-lg transition p-6"
                >
                  <h3 className="text-lg font-semibold text-gray-900 hover:text-blue-600">
                    {protocol.name}
                  </h3>
                  <p className="text-gray-600 text-sm mt-2">{protocol.description}</p>
                  <div className="flex justify-between items-end mt-4">
                    <span className="inline-block px-3 py-1 bg-gray-100 text-gray-700 text-xs rounded-full">
                      {protocol.domain}
                    </span>
                    <span className="inline-block px-3 py-1 bg-blue-100 text-blue-700 text-xs rounded-full">
                      {protocol.status}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-2">
                    Created {new Date(protocol.createdAt).toLocaleDateString()}
                  </p>
                </Link>
              ))}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex justify-center gap-2">
                <button
                  onClick={() => setPage(Math.max(1, page - 1))}
                  disabled={page === 1}
                  className="px-4 py-2 border border-gray-300 rounded-md disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
                >
                  Previous
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                  <button
                    key={p}
                    onClick={() => setPage(p)}
                    className={`px-4 py-2 rounded-md ${
                      p === page
                        ? 'bg-blue-600 text-white'
                        : 'border border-gray-300 hover:bg-gray-50'
                    }`}
                  >
                    {p}
                  </button>
                ))}
                <button
                  onClick={() => setPage(Math.min(totalPages, page + 1))}
                  disabled={page === totalPages}
                  className="px-4 py-2 border border-gray-300 rounded-md disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  )
}

export default ProtocolsPage
