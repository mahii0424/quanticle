'use client'

/**
 * DASHBOARD PAGE - 150+ lines
 * Main dashboard showing protocol list and quick actions
 */

import { useState, useEffect } from 'react'
import { ProtocolList } from '@/app/components/ProtocolList'
import axios from 'axios'

interface DashboardStats {
  totalProtocols: number
  completedProtocols: number
  draftProtocols: number
  totalExecutionTime: number
}

export default function DashboardPage() {
  const [userId] = useState<number>(1) // In production, get from auth
  const [stats, setStats] = useState<DashboardStats>({
    totalProtocols: 0,
    completedProtocols: 0,
    draftProtocols: 0,
    totalExecutionTime: 0,
  })
  const [selectedProtocol, setSelectedProtocol] = useState<any>(null)
  const [healthStatus, setHealthStatus] = useState<string>('checking...')

  // Check API health
  useEffect(() => {
    const checkHealth = async () => {
      try {
        const response = await axios.get('/api/health')
        if (response.data.success) {
          setHealthStatus('healthy')
        } else {
          setHealthStatus('degraded')
        }
      } catch {
        setHealthStatus('offline')
      }
    }

    checkHealth()
    const interval = setInterval(checkHealth, 30000) // Check every 30s

    return () => clearInterval(interval)
  }, [])

  // Fetch statistics
  useEffect(() => {
    const fetchStats = async () => {
      try {
        const response = await axios.get(`/api/protocols?user_id=${userId}&limit=1000`)

        if (response.data.success) {
          const protocols = response.data.data || []
          const completed = protocols.filter((p: any) => p.status === 'complete').length
          const drafts = protocols.filter((p: any) => p.status === 'draft').length
          const totalTime = protocols.reduce((sum: number, p: any) => sum + (p.executionTimeMs || 0), 0)

          setStats({
            totalProtocols: protocols.length,
            completedProtocols: completed,
            draftProtocols: drafts,
            totalExecutionTime: totalTime,
          })
        }
      } catch (error) {
        console.error('[Dashboard] Error fetching stats:', error)
      }
    }

    fetchStats()
  }, [userId])

  return (
    <main className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-6 py-8">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Quanticle Dashboard</h1>
              <p className="text-gray-600 mt-1">AI-Powered Scientific Protocol Generator</p>
            </div>
            <div className="text-right">
              <div className="text-sm font-medium">
                Status:{' '}
                <span
                  className={`ml-1 ${
                    healthStatus === 'healthy'
                      ? 'text-green-600'
                      : healthStatus === 'degraded'
                        ? 'text-yellow-600'
                        : 'text-red-600'
                  }`}
                >
                  {healthStatus === 'healthy' ? '✓' : '!'}
                  {healthStatus}
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-2">User ID: {userId}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
          <StatCard
            title="Total Protocols"
            value={stats.totalProtocols}
            icon="📋"
            color="blue"
          />
          <StatCard
            title="Completed"
            value={stats.completedProtocols}
            icon="✓"
            color="green"
          />
          <StatCard
            title="Drafts"
            value={stats.draftProtocols}
            icon="✏️"
            color="yellow"
          />
          <StatCard
            title="Total Execution Time"
            value={`${(stats.totalExecutionTime / 1000 / 60).toFixed(1)}min`}
            icon="⏱️"
            color="purple"
          />
        </div>

        {/* Main Content */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Protocol List */}
          <div className="lg:col-span-2">
            <div className="bg-white rounded-lg shadow-sm p-6">
              <ProtocolList
                userId={userId}
                onProtocolSelect={(protocol) => setSelectedProtocol(protocol)}
              />
            </div>
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* Quick Start */}
            <div className="bg-white rounded-lg shadow-sm p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Quick Start</h3>
              <div className="space-y-3">
                <a
                  href="/protocols/new"
                  className="block px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 text-center font-medium"
                >
                  + New Protocol
                </a>
                <a
                  href="/about"
                  className="block px-4 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50 text-center"
                >
                  Learn More
                </a>
                <a
                  href="/docs"
                  className="block px-4 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50 text-center"
                >
                  Documentation
                </a>
              </div>
            </div>

            {/* Supported Domains */}
            <div className="bg-white rounded-lg shadow-sm p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Supported Domains</h3>
              <ul className="space-y-2 text-sm">
                <li className="flex items-center gap-2">
                  <span>🧬</span>
                  <span className="text-gray-700">PCR Amplification</span>
                </li>
                <li className="flex items-center gap-2">
                  <span>⚗️</span>
                  <span className="text-gray-700">Enzyme Kinetics</span>
                </li>
                <li className="flex items-center gap-2">
                  <span>🦠</span>
                  <span className="text-gray-700">Disease Modeling</span>
                </li>
                <li className="flex items-center gap-2">
                  <span>🎲</span>
                  <span className="text-gray-700">Monte Carlo</span>
                </li>
                <li className="flex items-center gap-2">
                  <span>📊</span>
                  <span className="text-gray-700">Population Genetics</span>
                </li>
              </ul>
            </div>

            {/* Selected Protocol Info */}
            {selectedProtocol && (
              <div className="bg-blue-50 rounded-lg shadow-sm p-6 border border-blue-200">
                <h3 className="text-lg font-semibold text-blue-900 mb-3">Selected Protocol</h3>
                <dl className="space-y-2 text-sm">
                  <div>
                    <dt className="font-medium text-blue-800">Title</dt>
                    <dd className="text-blue-700">{selectedProtocol.title}</dd>
                  </div>
                  <div>
                    <dt className="font-medium text-blue-800">Domain</dt>
                    <dd className="text-blue-700">{selectedProtocol.domain}</dd>
                  </div>
                  <div>
                    <dt className="font-medium text-blue-800">Status</dt>
                    <dd className="text-blue-700">{selectedProtocol.status}</dd>
                  </div>
                </dl>
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  )
}

/**
 * Stat Card Component
 */
interface StatCardProps {
  title: string
  value: string | number
  icon: string
  color: 'blue' | 'green' | 'yellow' | 'purple'
}

function StatCard({ title, value, icon, color }: StatCardProps) {
  const colorClasses = {
    blue: 'bg-blue-50 border-blue-200 text-blue-900',
    green: 'bg-green-50 border-green-200 text-green-900',
    yellow: 'bg-yellow-50 border-yellow-200 text-yellow-900',
    purple: 'bg-purple-50 border-purple-200 text-purple-900',
  }

  return (
    <div className={`border rounded-lg p-6 ${colorClasses[color]}`}>
      <div className="text-3xl mb-2">{icon}</div>
      <p className="text-sm font-medium opacity-75 mb-1">{title}</p>
      <p className="text-2xl font-bold">{value}</p>
    </div>
  )
}
