/**
 * Dashboard Page
 * Main application dashboard with overview and quick actions
 */

import React, { useState, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { apiClient } from '../api/client'
import LoadingSpinner from '../components/LoadingSpinner'

interface DashboardStats {
  protocolCount: number
  recentProtocols: any[]
  simulationCount: number
  teamCount: number
}

const DashboardPage: React.FC = () => {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const loadStats = async () => {
      try {
        setLoading(true)
        const [protocolsData, analyticsData] = await Promise.all([
          apiClient.getProtocols(1, 5),
          apiClient.getAnalytics(),
        ])

        setStats({
          protocolCount: protocolsData.total,
          recentProtocols: protocolsData.protocols,
          simulationCount: analyticsData.totalSimulations || 0,
          teamCount: analyticsData.teamCount || 0,
        })
      } catch (err: any) {
        setError(err.message || 'Failed to load dashboard')
      } finally {
        setLoading(false)
      }
    }

    loadStats()
  }, [])

  const handleLogout = async () => {
    try {
      await logout()
      navigate('/login')
    } catch (err) {
      console.error('Logout failed:', err)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8 flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Quanticle Dashboard</h1>
            <p className="text-gray-600 mt-1">Welcome, {user?.name}!</p>
          </div>
          <button
            onClick={handleLogout}
            className="px-4 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50"
          >
            Logout
          </button>
        </div>
      </header>

      {/* Main content */}
      <main className="max-w-7xl mx-auto py-12 px-4 sm:px-6 lg:px-8">
        {/* Quick actions */}
        <div className="mb-12">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Quick Actions</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <button
              onClick={() => navigate('/protocols/create')}
              className="p-6 bg-blue-50 border-2 border-blue-200 rounded-lg hover:border-blue-400 transition text-left"
            >
              <h3 className="font-semibold text-blue-900">Create Protocol</h3>
              <p className="text-sm text-blue-700 mt-1">Start a new research protocol</p>
            </button>

            <button
              onClick={() => navigate('/protocols')}
              className="p-6 bg-green-50 border-2 border-green-200 rounded-lg hover:border-green-400 transition text-left"
            >
              <h3 className="font-semibold text-green-900">View Protocols</h3>
              <p className="text-sm text-green-700 mt-1">Browse all your protocols</p>
            </button>

            <button
              onClick={() => navigate('/search')}
              className="p-6 bg-purple-50 border-2 border-purple-200 rounded-lg hover:border-purple-400 transition text-left"
            >
              <h3 className="font-semibold text-purple-900">Search</h3>
              <p className="text-sm text-purple-700 mt-1">Find protocols and results</p>
            </button>
          </div>
        </div>

        {/* Statistics */}
        {loading ? (
          <LoadingSpinner />
        ) : error ? (
          <div className="rounded-md bg-red-50 p-4 mb-12">
            <p className="text-sm text-red-700">{error}</p>
          </div>
        ) : stats ? (
          <div className="mb-12">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Statistics</h2>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="bg-white rounded-lg shadow p-6">
                <p className="text-gray-500 text-sm">Total Protocols</p>
                <p className="text-3xl font-bold text-gray-900 mt-2">{stats.protocolCount}</p>
              </div>

              <div className="bg-white rounded-lg shadow p-6">
                <p className="text-gray-500 text-sm">Simulations Run</p>
                <p className="text-3xl font-bold text-gray-900 mt-2">{stats.simulationCount}</p>
              </div>

              <div className="bg-white rounded-lg shadow p-6">
                <p className="text-gray-500 text-sm">Teams</p>
                <p className="text-3xl font-bold text-gray-900 mt-2">{stats.teamCount}</p>
              </div>

              <div className="bg-white rounded-lg shadow p-6">
                <p className="text-gray-500 text-sm">Last Updated</p>
                <p className="text-lg font-semibold text-gray-900 mt-2">Just now</p>
              </div>
            </div>
          </div>
        ) : null}

        {/* Recent protocols */}
        {stats && stats.recentProtocols.length > 0 && (
          <div>
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-semibold text-gray-900">Recent Protocols</h2>
              <Link to="/protocols" className="text-blue-600 hover:text-blue-700 text-sm font-medium">
                View all →
              </Link>
            </div>
            <div className="bg-white rounded-lg shadow overflow-hidden">
              <ul className="divide-y divide-gray-200">
                {stats.recentProtocols.map((protocol) => (
                  <li key={protocol.id} className="p-4 hover:bg-gray-50">
                    <Link
                      to={`/protocols/${protocol.id}`}
                      className="block text-blue-600 hover:text-blue-700 font-medium"
                    >
                      {protocol.name}
                    </Link>
                    <p className="text-sm text-gray-600 mt-1">{protocol.description}</p>
                    <p className="text-xs text-gray-500 mt-2">
                      Domain: {protocol.domain || 'N/A'}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}

export default DashboardPage
