/**
 * Simulation Results Page
 */

import React, { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { apiClient } from '../api/client'
import LoadingSpinner from '../components/LoadingSpinner'

interface SimulationResult {
  id: string
  protocolId: string
  status: 'pending' | 'running' | 'completed' | 'failed'
  progress: number
  results: any
  error?: string
  startedAt: string
  completedAt?: string
  duration?: number
}

const SimulationResultsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>()
  const [simulation, setSimulation] = useState<SimulationResult | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const loadSimulation = async () => {
      if (!id) return

      try {
        setLoading(true)
        const data = await apiClient.getSimulation(id)
        setSimulation(data)

        // Poll for updates if still running
        if (data.status === 'running' || data.status === 'pending') {
          const interval = setInterval(async () => {
            const updated = await apiClient.getSimulation(id)
            setSimulation(updated)
            if (updated.status === 'completed' || updated.status === 'failed') {
              clearInterval(interval)
            }
          }, 2000)

          return () => clearInterval(interval)
        }
      } catch (err: any) {
        setError(err.message || 'Failed to load simulation')
      } finally {
        setLoading(false)
      }
    }

    loadSimulation()
  }, [id])

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'bg-green-100 text-green-800'
      case 'running':
      case 'pending':
        return 'bg-blue-100 text-blue-800'
      case 'failed':
        return 'bg-red-100 text-red-800'
      default:
        return 'bg-gray-100 text-gray-800'
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow">
        <div className="max-w-4xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
          <h1 className="text-3xl font-bold text-gray-900">Simulation Results</h1>
        </div>
      </header>

      {/* Main content */}
      <main className="max-w-4xl mx-auto py-12 px-4 sm:px-6 lg:px-8">
        {loading ? (
          <LoadingSpinner message="Loading simulation results..." />
        ) : error ? (
          <div className="rounded-md bg-red-50 p-4">
            <p className="text-sm text-red-700">{error}</p>
          </div>
        ) : simulation ? (
          <>
            {/* Status card */}
            <div className="bg-white rounded-lg shadow p-6 mb-8">
              <div className="flex justify-between items-start">
                <div>
                  <h2 className="text-2xl font-bold text-gray-900">Simulation #{id?.slice(0, 8)}</h2>
                  <p className="text-gray-600 mt-1">Protocol ID: {simulation.protocolId}</p>
                </div>
                <span className={`px-4 py-2 rounded-full font-semibold ${getStatusColor(simulation.status)}`}>
                  {simulation.status.charAt(0).toUpperCase() + simulation.status.slice(1)}
                </span>
              </div>
            </div>

            {/* Progress */}
            {(simulation.status === 'pending' || simulation.status === 'running') && (
              <div className="bg-white rounded-lg shadow p-6 mb-8">
                <p className="text-sm text-gray-600 mb-2">Progress</p>
                <div className="w-full bg-gray-200 rounded-full h-3">
                  <div
                    className="bg-blue-600 h-3 rounded-full transition-all duration-300"
                    style={{ width: `${simulation.progress}%` }}
                  />
                </div>
                <p className="text-right text-sm text-gray-600 mt-2">{simulation.progress}%</p>
              </div>
            )}

            {/* Error message */}
            {simulation.status === 'failed' && simulation.error && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-6 mb-8">
                <p className="text-sm text-red-700 font-semibold mb-2">Error</p>
                <p className="text-red-600">{simulation.error}</p>
              </div>
            )}

            {/* Metadata */}
            <div className="bg-white rounded-lg shadow p-6 mb-8">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Details</h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <p className="text-gray-500 text-sm">Started</p>
                  <p className="text-sm font-medium text-gray-900">
                    {new Date(simulation.startedAt).toLocaleTimeString()}
                  </p>
                </div>
                {simulation.completedAt && (
                  <>
                    <div>
                      <p className="text-gray-500 text-sm">Completed</p>
                      <p className="text-sm font-medium text-gray-900">
                        {new Date(simulation.completedAt).toLocaleTimeString()}
                      </p>
                    </div>
                    <div>
                      <p className="text-gray-500 text-sm">Duration</p>
                      <p className="text-sm font-medium text-gray-900">
                        {simulation.duration ? `${simulation.duration}s` : 'N/A'}
                      </p>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Results */}
            {simulation.status === 'completed' && simulation.results && (
              <div className="bg-white rounded-lg shadow p-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4">Results</h3>
                <pre className="bg-gray-50 p-4 rounded overflow-auto text-sm max-h-96">
                  {JSON.stringify(simulation.results, null, 2)}
                </pre>
              </div>
            )}

            {/* Actions */}
            <div className="mt-8 flex gap-2">
              <Link
                to={`/protocols/${simulation.protocolId}`}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
              >
                View Protocol
              </Link>
              <Link
                to="/protocols"
                className="px-4 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50"
              >
                Back to Protocols
              </Link>
            </div>
          </>
        ) : null}
      </main>
    </div>
  )
}

export default SimulationResultsPage
