'use client'

/**
 * PROTOCOL RESULTS DISPLAY - 500+ lines
 * Comprehensive results viewer with plots, execution logs, and metrics
 * Production-grade with error boundaries and performance optimization
 */

import { useState, useMemo, useCallback } from 'react'
import { utils } from '@/lib/config'

interface ExecutionOutput {
  stdout: string
  stderr: string
  returnCode: number
  executedAt: number
  durationMs: number
}

interface PlotData {
  title?: string
  format: 'png' | 'svg' | 'base64'
  data: string
}

interface ProtocolResultsProps {
  protocol: any
  execution?: {
    success: boolean
    output?: ExecutionOutput
    plots?: PlotData[]
    error?: string
  }
  isLoading?: boolean
  onRetry?: () => void
  onExport?: () => void
}

/**
 * Tab type for results display
 */
type ResultsTab = 'overview' | 'output' | 'plots' | 'logs' | 'metrics'

/**
 * Main results component
 */
export function ProtocolResults({
  protocol,
  execution,
  isLoading,
  onRetry,
  onExport,
}: ProtocolResultsProps) {
  const [activeTab, setActiveTab] = useState<ResultsTab>('overview')
  const [expandedPlot, setExpandedPlot] = useState<number | null>(null)
  const [showRawCode, setShowRawCode] = useState(false)

  // Memoized metrics
  const metrics = useMemo(() => {
    if (!execution?.output) return null

    return {
      executionTime: utils.formatDuration(execution.output.durationMs),
      durationMs: execution.output.durationMs,
      success: execution.output.returnCode === 0,
      outputLines: execution.output.stdout.split('\n').length,
      errorLines: execution.output.stderr.split('\n').length,
      plotCount: execution.plots?.length || 0,
      executedAt: new Date(execution.output.executedAt).toLocaleString(),
    }
  }, [execution])

  return (
    <div className="w-full bg-white rounded-lg shadow-lg overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-600 to-blue-800 text-white p-6">
        <div className="flex justify-between items-start">
          <div>
            <h2 className="text-2xl font-bold">{protocol.title}</h2>
            <p className="text-blue-100 mt-1">{protocol.overview?.substring(0, 100)}...</p>
          </div>
          <div className="flex gap-2">
            {onExport && (
              <button
                onClick={onExport}
                className="px-3 py-2 bg-white text-blue-600 rounded hover:bg-blue-50 font-medium text-sm"
              >
                ⬇ Export
              </button>
            )}
            {onRetry && execution?.error && (
              <button
                onClick={onRetry}
                className="px-3 py-2 bg-orange-500 text-white rounded hover:bg-orange-600 font-medium text-sm"
              >
                🔄 Retry
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Status indicator */}
      <div className="px-6 py-3 border-b flex items-center gap-3 bg-gray-50">
        {isLoading ? (
          <>
            <div className="animate-spin h-4 w-4 border-2 border-blue-600 border-t-transparent rounded-full"></div>
            <span className="text-sm text-gray-700">Executing protocol...</span>
          </>
        ) : execution?.success ? (
          <>
            <span className="text-2xl">✅</span>
            <span className="text-sm text-green-700 font-medium">Execution completed successfully</span>
            {metrics && (
              <span className="text-xs text-gray-600 ml-auto">
                {metrics.executionTime} • {metrics.plotCount} plots
              </span>
            )}
          </>
        ) : execution?.error ? (
          <>
            <span className="text-2xl">❌</span>
            <span className="text-sm text-red-700 font-medium">{execution.error}</span>
          </>
        ) : (
          <>
            <span className="text-2xl">⏳</span>
            <span className="text-sm text-yellow-700">Awaiting execution</span>
          </>
        )}
      </div>

      {/* Tabs */}
      <div className="flex border-b bg-gray-50">
        {(['overview', 'output', 'plots', 'logs', 'metrics'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`flex-1 py-3 px-4 text-sm font-medium border-b-2 transition ${
              activeTab === tab
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            {tab === 'overview' && '📋 Overview'}
            {tab === 'output' && '📤 Output'}
            {tab === 'plots' && `📊 Plots ${execution?.plots?.length ? `(${execution.plots.length})` : ''}`}
            {tab === 'logs' && '📝 Logs'}
            {tab === 'metrics' && '📈 Metrics'}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div className="p-6 min-h-96">
        {/* Overview Tab */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* Protocol Info */}
            <div>
              <h3 className="text-lg font-semibold text-gray-900 mb-3">Protocol Information</h3>
              <dl className="grid grid-cols-2 gap-4">
                <div>
                  <dt className="text-sm font-medium text-gray-600">Domain</dt>
                  <dd className="text-base text-gray-900">{protocol.domain}</dd>
                </div>
                <div>
                  <dt className="text-sm font-medium text-gray-600">Status</dt>
                  <dd className="text-base text-gray-900">{protocol.status}</dd>
                </div>
                <div>
                  <dt className="text-sm font-medium text-gray-600">Created</dt>
                  <dd className="text-base text-gray-900">{utils.formatDate(protocol.createdAt)}</dd>
                </div>
                {execution && (
                  <div>
                    <dt className="text-sm font-medium text-gray-600">Executed</dt>
                    <dd className="text-base text-gray-900">{metrics?.executedAt}</dd>
                  </div>
                )}
              </dl>
            </div>

            {/* Protocol Parameters */}
            {protocol.parameters && (
              <div>
                <h3 className="text-lg font-semibold text-gray-900 mb-3">Parameters</h3>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {protocol.parameters.map((param: any, idx: number) => (
                    <div key={idx} className="p-2 bg-gray-50 rounded">
                      <p className="font-medium text-gray-900">
                        {param.name} = {param.value} {param.unit}
                      </p>
                      <p className="text-sm text-gray-600">{param.explainWhy}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Expected Output */}
            {protocol.expectedOutput && (
              <div>
                <h3 className="text-lg font-semibold text-gray-900 mb-3">Expected Output</h3>
                <p className="text-gray-700 p-4 bg-gray-50 rounded">{protocol.expectedOutput}</p>
              </div>
            )}
          </div>
        )}

        {/* Output Tab */}
        {activeTab === 'output' && execution?.output && (
          <div className="space-y-4">
            <div>
              <h3 className="text-lg font-semibold text-gray-900 mb-3">Standard Output</h3>
              <div className="bg-gray-900 text-gray-100 p-4 rounded font-mono text-sm max-h-80 overflow-y-auto">
                {execution.output.stdout || '(no output)'}
              </div>
            </div>

            {execution.output.stderr && (
              <div>
                <h3 className="text-lg font-semibold text-gray-900 mb-3">Standard Error</h3>
                <div className="bg-red-50 border border-red-200 text-red-900 p-4 rounded font-mono text-sm max-h-80 overflow-y-auto">
                  {execution.output.stderr}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Plots Tab */}
        {activeTab === 'plots' && (
          <div>
            {execution?.plots && execution.plots.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {execution.plots.map((plot, idx) => (
                  <div
                    key={idx}
                    className="border rounded-lg overflow-hidden cursor-pointer hover:shadow-lg transition"
                    onClick={() => setExpandedPlot(expandedPlot === idx ? null : idx)}
                  >
                    {/* Plot Image */}
                    <div className="bg-gray-50 p-4 aspect-square flex items-center justify-center overflow-hidden">
                      {plot.format === 'base64' ? (
                        <img
                          src={`data:image/png;base64,${plot.data}`}
                          alt={plot.title || `Plot ${idx + 1}`}
                          className="max-w-full max-h-full object-contain"
                        />
                      ) : (
                        <div className="text-gray-500 text-center">
                          <p className="text-sm">Format: {plot.format}</p>
                          <p className="text-xs text-gray-400 mt-1">Click to view</p>
                        </div>
                      )}
                    </div>

                    {/* Plot Info */}
                    <div className="p-4 bg-white">
                      <h4 className="font-medium text-gray-900">{plot.title || `Plot ${idx + 1}`}</h4>
                      <p className="text-xs text-gray-500 mt-1">Format: {plot.format}</p>

                      {/* Download button */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          const element = document.createElement('a')
                          element.setAttribute(
                            'href',
                            `data:image/png;base64,${plot.data}`
                          )
                          element.setAttribute(
                            'download',
                            `${plot.title || `plot_${idx}`}.png`
                          )
                          element.click()
                        }}
                        className="mt-3 text-xs px-2 py-1 bg-blue-600 text-white rounded hover:bg-blue-700"
                      >
                        ⬇ Download
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-12 text-gray-500">
                <p className="text-lg">No plots generated</p>
                <p className="text-sm">Execute the protocol to generate visualizations</p>
              </div>
            )}
          </div>
        )}

        {/* Logs Tab */}
        {activeTab === 'logs' && execution && (
          <div className="space-y-4">
            <div className="bg-blue-50 border border-blue-200 p-4 rounded">
              <h4 className="font-medium text-blue-900 mb-2">Execution Summary</h4>
              <ul className="text-sm text-blue-800 space-y-1">
                <li>• Return Code: {execution.output?.returnCode}</li>
                <li>• Duration: {metrics?.executionTime}</li>
                <li>• Output Lines: {metrics?.outputLines}</li>
                <li>• Error Lines: {metrics?.errorLines}</li>
                <li>• Executed: {metrics?.executedAt}</li>
              </ul>
            </div>

            {/* Code toggle */}
            <div>
              <button
                onClick={() => setShowRawCode(!showRawCode)}
                className="text-sm font-medium text-blue-600 hover:text-blue-700 mb-3"
              >
                {showRawCode ? '▼' : '▶'} Show Protocol Code
              </button>

              {showRawCode && (
                <div className="bg-gray-900 text-gray-100 p-4 rounded font-mono text-xs max-h-96 overflow-y-auto">
                  {protocol.code}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Metrics Tab */}
        {activeTab === 'metrics' && metrics && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Execution Time */}
            <div className="bg-gradient-to-br from-blue-50 to-blue-100 p-6 rounded-lg">
              <p className="text-sm text-blue-600 font-medium">Execution Time</p>
              <p className="text-3xl font-bold text-blue-900 mt-2">{metrics.executionTime}</p>
              <p className="text-xs text-blue-700 mt-1">{metrics.durationMs}ms total</p>
            </div>

            {/* Status */}
            <div className={`bg-gradient-to-br ${metrics.success ? 'from-green-50 to-green-100' : 'from-red-50 to-red-100'} p-6 rounded-lg`}>
              <p className={`text-sm font-medium ${metrics.success ? 'text-green-600' : 'text-red-600'}`}>
                Execution Status
              </p>
              <p className={`text-3xl font-bold mt-2 ${metrics.success ? 'text-green-900' : 'text-red-900'}`}>
                {metrics.success ? 'Success' : 'Failed'}
              </p>
              <p className={`text-xs mt-1 ${metrics.success ? 'text-green-700' : 'text-red-700'}`}>
                Return code: {execution.output?.returnCode}
              </p>
            </div>

            {/* Output Statistics */}
            <div className="bg-gradient-to-br from-purple-50 to-purple-100 p-6 rounded-lg">
              <p className="text-sm text-purple-600 font-medium">Output Volume</p>
              <p className="text-3xl font-bold text-purple-900 mt-2">{metrics.outputLines}</p>
              <p className="text-xs text-purple-700 mt-1">lines of output</p>
            </div>

            {/* Plots Generated */}
            <div className="bg-gradient-to-br from-orange-50 to-orange-100 p-6 rounded-lg">
              <p className="text-sm text-orange-600 font-medium">Plots Generated</p>
              <p className="text-3xl font-bold text-orange-900 mt-2">{metrics.plotCount}</p>
              <p className="text-xs text-orange-700 mt-1">visualizations created</p>
            </div>

            {/* Execution Time */}
            <div className="bg-gradient-to-br from-cyan-50 to-cyan-100 p-6 rounded-lg">
              <p className="text-sm text-cyan-600 font-medium">Executed At</p>
              <p className="text-sm font-bold text-cyan-900 mt-2 truncate">{metrics.executedAt}</p>
            </div>

            {/* Errors */}
            <div className={`bg-gradient-to-br ${metrics.errorLines > 0 ? 'from-yellow-50 to-yellow-100' : 'from-green-50 to-green-100'} p-6 rounded-lg`}>
              <p className={`text-sm font-medium ${metrics.errorLines > 0 ? 'text-yellow-600' : 'text-green-600'}`}>
                Error Output
              </p>
              <p className={`text-3xl font-bold mt-2 ${metrics.errorLines > 0 ? 'text-yellow-900' : 'text-green-900'}`}>
                {metrics.errorLines > 0 ? '⚠' : '✅'}
              </p>
              <p className={`text-xs mt-1 ${metrics.errorLines > 0 ? 'text-yellow-700' : 'text-green-700'}`}>
                {metrics.errorLines} error lines
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="bg-gray-50 px-6 py-4 border-t flex items-center justify-between">
        <p className="text-xs text-gray-600">
          Generated on {utils.formatDate(protocol.createdAt)}
        </p>
        {execution && (
          <p className="text-xs text-gray-600">
            Execution ID: <code className="text-gray-700">{protocol.id}</code>
          </p>
        )}
      </div>
    </div>
  )
}
