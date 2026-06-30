'use client'

/**
 * PROTOCOL DETAIL PAGE - 350+ lines
 * Complete protocol view with all tabs and integration
 * Production-grade with error handling and real-time updates
 */

import { useEffect, useState, useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { protocolAPI } from '@/lib/api/protocol-client'
import { ProtocolResults } from '@/app/components/ProtocolResults'
import { NotebookViewer } from '@/app/components/NotebookViewer'
import { getDomainMetadata, utils } from '@/lib/config'
import axios from 'axios'

type PageTab = 'results' | 'notebook' | 'details' | 'versions'

interface ProtocolDetailPageProps {}

export default function ProtocolDetailPage({}: ProtocolDetailPageProps) {
  // State
  const params = useParams()
  const router = useRouter()
  const protocolId = parseInt(params.id as string, 10)

  const [protocol, setProtocol] = useState<any>(null)
  const [execution, setExecution] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<PageTab>('results')
  const [isExecuting, setIsExecuting] = useState(false)
  const [versions, setVersions] = useState<any[]>([])

  // Fetch protocol
  const fetchProtocol = useCallback(async () => {
    setLoading(true)
    setError(null)

    try {
      const data = await protocolAPI.getProtocol(protocolId)
      setProtocol(data)

      // Parse notebook
      if (data.generatedNotebook) {
        try {
          if (typeof data.generatedNotebook === 'string') {
            data.generatedNotebook = JSON.parse(data.generatedNotebook)
          }
        } catch (e) {
          console.error('Failed to parse notebook:', e)
        }
      }

      // Fetch execution status if protocol exists
      try {
        const execStatus = await protocolAPI.getExecutionStatus(protocolId)
        if (execStatus.success) {
          setExecution(execStatus.data)
        }
      } catch (e) {
        // Execution status endpoint may not exist yet
        console.log('Could not fetch execution status')
      }

      setLoading(false)
    } catch (err) {
      const message = utils.extractErrorMessage(err)
      setError(message)
      setLoading(false)
    }
  }, [protocolId])

  // Load protocol on mount
  useEffect(() => {
    fetchProtocol()

    // Poll for updates every 5 seconds
    const interval = setInterval(() => {
      fetchProtocol()
    }, 5000)

    return () => clearInterval(interval)
  }, [fetchProtocol])

  /**
   * Execute protocol
   */
  const handleExecuteProtocol = useCallback(async () => {
    if (!protocol?.id) return

    setIsExecuting(true)

    try {
      const results = await protocolAPI.executeProtocol(protocol.id)

      if (results.success) {
        setExecution(results)
        await fetchProtocol()
      } else {
        setError(results.error || 'Execution failed')
      }
    } catch (err) {
      const message = utils.extractErrorMessage(err)
      setError(message)
    } finally {
      setIsExecuting(false)
    }
  }, [protocol, fetchProtocol])

  /**
   * Export protocol
   */
  const handleExportProtocol = useCallback(async () => {
    if (!protocol?.id) return

    try {
      const data = await protocolAPI.getProtocol(protocol.id)
      const notebookJson = data.generatedNotebook

      const element = document.createElement('a')
      element.setAttribute('href', `data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(notebookJson, null, 2))}`)
      element.setAttribute('download', `${data.title.replace(/\s+/g, '_')}.ipynb`)
      element.style.display = 'none'
      document.body.appendChild(element)
      element.click()
      document.body.removeChild(element)
    } catch (err) {
      const message = utils.extractErrorMessage(err)
      setError(message)
    }
  }, [protocol?.id])

  /**
   * Delete protocol
   */
  const handleDeleteProtocol = useCallback(async () => {
    if (!protocol?.id) return

    if (!confirm('Are you sure you want to delete this protocol? This cannot be undone.')) {
      return
    }

    try {
      await protocolAPI.deleteProtocol(protocol.id)
      router.push('/dashboard')
    } catch (err) {
      const message = utils.extractErrorMessage(err)
      setError(message)
    }
  }, [protocol?.id, router])

  if (loading) {
    return (
      <main className="min-h-screen bg-gray-50 p-6">
        <div className="max-w-7xl mx-auto">
          <div className="animate-pulse space-y-4">
            <div className="h-8 bg-gray-200 rounded w-1/3"></div>
            <div className="h-64 bg-gray-200 rounded"></div>
          </div>
        </div>
      </main>
    )
  }

  if (error || !protocol) {
    return (
      <main className="min-h-screen bg-gray-50 p-6">
        <div className="max-w-7xl mx-auto">
          <div className="bg-white rounded-lg shadow p-6">
            <div className="text-center">
              <p className="text-red-600 text-lg mb-4">{error || 'Protocol not found'}</p>
              <button
                onClick={() => router.push('/dashboard')}
                className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
              >
                ← Back to Dashboard
              </button>
            </div>
          </div>
        </div>
      </main>
    )
  }

  const domainMeta = getDomainMetadata(protocol.domain)

  return (
    <main className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-7xl mx-auto px-4">
        {/* Breadcrumb */}
        <div className="mb-6 flex items-center gap-2 text-sm text-gray-600">
          <button
            onClick={() => router.push('/dashboard')}
            className="text-blue-600 hover:text-blue-700"
          >
            Dashboard
          </button>
          <span>/</span>
          <span>{protocol.title}</span>
        </div>

        {/* Error alert */}
        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg">
            <p className="text-red-700">{error}</p>
            <button
              onClick={() => setError(null)}
              className="text-sm text-red-600 hover:text-red-800 mt-2"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Header with quick actions */}
        <div className="flex justify-between items-start mb-8">
          <div>
            <div className="flex items-center gap-3 mb-3">
              {domainMeta && <span className="text-3xl">{domainMeta.emoji}</span>}
              <h1 className="text-3xl font-bold text-gray-900">{protocol.title}</h1>
            </div>
            <p className="text-gray-600">
              {domainMeta?.label} • Created {utils.formatDate(protocol.createdAt)}
            </p>
          </div>

          {/* Quick action buttons */}
          <div className="flex gap-2">
            {protocol.status === 'complete' && !isExecuting && (
              <button
                onClick={handleExecuteProtocol}
                disabled={isExecuting}
                className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 disabled:opacity-50 font-medium"
              >
                {isExecuting ? '⏳ Executing...' : '▶ Execute'}
              </button>
            )}

            <button
              onClick={handleExportProtocol}
              className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 font-medium"
            >
              ⬇ Export
            </button>

            <button
              onClick={handleDeleteProtocol}
              className="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700 font-medium"
            >
              🗑 Delete
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b bg-white rounded-t-lg mb-6">
          {(['results', 'notebook', 'details', 'versions'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`flex-1 py-4 px-6 text-sm font-medium border-b-2 transition ${
                activeTab === tab
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              {tab === 'results' && '📊 Results'}
              {tab === 'notebook' && '📓 Notebook'}
              {tab === 'details' && '📋 Details'}
              {tab === 'versions' && '📜 Versions'}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div className="bg-white rounded-b-lg shadow">
          {/* Results Tab */}
          {activeTab === 'results' && (
            <div className="p-6">
              {execution ? (
                <ProtocolResults
                  protocol={protocol}
                  execution={execution}
                  onRetry={handleExecuteProtocol}
                  onExport={handleExportProtocol}
                />
              ) : (
                <div className="text-center py-12">
                  <p className="text-gray-500 mb-4">Protocol not yet executed</p>
                  <button
                    onClick={handleExecuteProtocol}
                    className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700"
                  >
                    ▶ Execute Protocol
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Notebook Tab */}
          {activeTab === 'notebook' && (
            <div className="p-6">
              {protocol.generatedNotebook ? (
                <NotebookViewer
                  notebook={protocol.generatedNotebook}
                  title={`${protocol.title} - Notebook`}
                  downloadable
                  onDownload={handleExportProtocol}
                />
              ) : (
                <div className="text-center py-12 text-gray-500">
                  <p>No notebook generated yet</p>
                </div>
              )}
            </div>
          )}

          {/* Details Tab */}
          {activeTab === 'details' && (
            <div className="p-6">
              <div className="space-y-8">
                {/* Protocol Info */}
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">Protocol Information</h3>
                  <dl className="grid grid-cols-2 gap-6">
                    <div>
                      <dt className="text-sm font-medium text-gray-600">Domain</dt>
                      <dd className="mt-1 text-base text-gray-900">{domainMeta?.label}</dd>
                    </div>
                    <div>
                      <dt className="text-sm font-medium text-gray-600">Status</dt>
                      <dd className="mt-1 text-base text-gray-900 capitalize">{protocol.status}</dd>
                    </div>
                    <div>
                      <dt className="text-sm font-medium text-gray-600">Created</dt>
                      <dd className="mt-1 text-base text-gray-900">{utils.formatDate(protocol.createdAt)}</dd>
                    </div>
                    <div>
                      <dt className="text-sm font-medium text-gray-600">Updated</dt>
                      <dd className="mt-1 text-base text-gray-900">{utils.formatDate(protocol.updatedAt)}</dd>
                    </div>
                  </dl>
                </div>

                {/* User Prompt */}
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">Protocol Request</h3>
                  <p className="text-gray-700 p-4 bg-gray-50 rounded">{protocol.userPrompt}</p>
                </div>

                {/* Parameters */}
                {protocol.parameters && protocol.parameters.length > 0 && (
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900 mb-4">Parameters</h3>
                    <div className="space-y-3">
                      {protocol.parameters.map((param: any, idx: number) => (
                        <div key={idx} className="p-3 bg-gray-50 rounded">
                          <p className="font-medium text-gray-900">
                            {param.name} = <span className="text-blue-600">{param.value}</span> <span className="text-gray-600">{param.unit}</span>
                          </p>
                          <p className="text-sm text-gray-600 mt-1">{param.explainWhy}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Execution Info */}
                {execution && execution.output && (
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900 mb-4">Last Execution</h3>
                    <dl className="grid grid-cols-2 gap-4">
                      <div>
                        <dt className="text-sm font-medium text-gray-600">Duration</dt>
                        <dd className="mt-1 text-base text-gray-900">
                          {utils.formatDuration(execution.output.durationMs)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-sm font-medium text-gray-600">Plots</dt>
                        <dd className="mt-1 text-base text-gray-900">{execution.plots?.length || 0}</dd>
                      </div>
                    </dl>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Versions Tab */}
          {activeTab === 'versions' && (
            <div className="p-6">
              <div className="space-y-4">
                <div className="bg-gray-50 p-4 rounded">
                  <p className="text-gray-600 text-sm">
                    Protocol ID: <code className="text-gray-900 font-mono">{protocol.id}</code>
                  </p>
                  <p className="text-gray-600 text-sm mt-2">
                    Current Version: <span className="text-gray-900 font-semibold">1.0</span>
                  </p>
                </div>

                {execution && (
                  <div className="bg-blue-50 border border-blue-200 p-4 rounded">
                    <p className="text-blue-900 font-semibold mb-2">Latest Execution</p>
                    <p className="text-sm text-blue-800">
                      Executed: {utils.formatDate(execution.output.executedAt)}
                    </p>
                    <p className="text-sm text-blue-800">
                      Duration: {utils.formatDuration(execution.output.durationMs)}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  )
}
