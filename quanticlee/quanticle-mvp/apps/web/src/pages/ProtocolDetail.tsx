/**
 * Protocol Detail Page
 */

import React, { useState, useEffect } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { apiClient } from '../api/client'
import LoadingSpinner from '../components/LoadingSpinner'

interface Protocol {
  id: string
  name: string
  description: string
  domain: string
  content: string
  status: string
  createdAt: string
  updatedAt: string
}

const ProtocolDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [protocol, setProtocol] = useState<Protocol | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showRunSimulation, setShowRunSimulation] = useState(false)

  useEffect(() => {
    const loadProtocol = async () => {
      if (!id) return

      try {
        setLoading(true)
        const data = await apiClient.getProtocol(id)
        setProtocol(data)
      } catch (err: any) {
        setError(err.message || 'Failed to load protocol')
      } finally {
        setLoading(false)
      }
    }

    loadProtocol()
  }, [id])

  const handleRunSimulation = async () => {
    if (!id) return

    try {
      setLoading(true)
      const result = await apiClient.runSimulation(id, {
        parameters: {},
      })
      navigate(`/simulations/${result.id}`)
    } catch (err: any) {
      setError(err.message || 'Failed to run simulation')
      setLoading(false)
    }
  }

  const handleDelete = async () => {
    if (!id) return
    if (!window.confirm('Are you sure you want to delete this protocol?')) return

    try {
      setLoading(true)
      await apiClient.deleteProtocol(id)
      navigate('/protocols')
    } catch (err: any) {
      setError(err.message || 'Failed to delete protocol')
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
          <Link to="/protocols" className="text-blue-600 hover:text-blue-700 text-sm mb-2">
            ← Back to Protocols
          </Link>
        </div>
      </header>

      {/* Main content */}
      <main className="max-w-4xl mx-auto py-12 px-4 sm:px-6 lg:px-8">
        {loading ? (
          <LoadingSpinner />
        ) : error ? (
          <div className="rounded-md bg-red-50 p-4">
            <p className="text-sm text-red-700">{error}</p>
          </div>
        ) : protocol ? (
          <>
            {/* Title and actions */}
            <div className="mb-8">
              <div className="flex justify-between items-start">
                <div>
                  <h1 className="text-4xl font-bold text-gray-900">{protocol.name}</h1>
                  <p className="text-gray-600 mt-2">{protocol.description}</p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={handleRunSimulation}
                    className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
                  >
                    Run Simulation
                  </button>
                  <button
                    onClick={handleDelete}
                    className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>

            {/* Metadata */}
            <div className="bg-white rounded-lg shadow p-6 mb-8">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <p className="text-gray-500 text-sm">Domain</p>
                  <p className="text-lg font-semibold text-gray-900">{protocol.domain}</p>
                </div>
                <div>
                  <p className="text-gray-500 text-sm">Status</p>
                  <p className="text-lg font-semibold text-gray-900">{protocol.status}</p>
                </div>
                <div>
                  <p className="text-gray-500 text-sm">Created</p>
                  <p className="text-lg font-semibold text-gray-900">
                    {new Date(protocol.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <div>
                  <p className="text-gray-500 text-sm">Updated</p>
                  <p className="text-lg font-semibold text-gray-900">
                    {new Date(protocol.updatedAt).toLocaleDateString()}
                  </p>
                </div>
              </div>
            </div>

            {/* Content */}
            <div className="bg-white rounded-lg shadow p-6">
              <h2 className="text-xl font-semibold text-gray-900 mb-4">Protocol Content</h2>
              <div className="prose prose-sm max-w-none">
                <pre className="bg-gray-50 p-4 rounded overflow-auto text-sm">
                  {protocol.content || 'No content available'}
                </pre>
              </div>
            </div>
          </>
        ) : null}
      </main>
    </div>
  )
}

export default ProtocolDetailPage
