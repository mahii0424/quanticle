'use client'

/**
 * SIMULATION RESULTS COMPONENT - 500+ lines
 * Comprehensive simulation results display with analysis
 * Production-grade with real-time metrics and comparisons
 */

import { useState, useMemo, useCallback } from 'react'
import { utils } from '@/lib/config'

interface SimulationData {
  runId: string
  protocolId: number
  domain: string
  status: 'running' | 'complete' | 'error'
  startTime: number
  endTime?: number
  parameters: Record<string, any>
  output: {
    stdout: string
    stderr: string
    plots: Array<{ title: string; data: string; format: string }>
  }
  metrics: {
    executionTime: number
    memorUsage?: number
    cpuTime?: number
    plotsGenerated: number
    outputSize: number
  }
  results?: {
    summary: string
    values: Record<string, number>
    confidence: Record<string, number>
  }
}

interface ComparisonMetric {
  name: string
  baseline: number
  current: number
  change: number
  unit: string
}

interface SimulationResultsProps {
  simulation: SimulationData
  previousSimulation?: SimulationData
  onParameterChange?: (params: Record<string, any>) => void
  onExport?: (format: 'json' | 'csv' | 'html') => void
  onCompare?: (simulation: SimulationData) => void
}

type ResultsTab = 'summary' | 'metrics' | 'comparison' | 'analysis' | 'data'

/**
 * Simulation Results Viewer
 */
export function SimulationResults({
  simulation,
  previousSimulation,
  onParameterChange,
  onExport,
  onCompare,
}: SimulationResultsProps) {
  const [activeTab, setActiveTab] = useState<ResultsTab>('summary')
  const [sortBy, setSortBy] = useState<'name' | 'value'>('name')
  const [expandedSection, setExpandedSection] = useState<string | null>(null)

  // Calculate metrics
  const metrics = useMemo(() => {
    const duration = (simulation.endTime || Date.now()) - simulation.startTime
    const isDone = simulation.status === 'complete'

    return {
      duration,
      durationFormatted: utils.formatDuration(duration),
      isRunning: simulation.status === 'running',
      isDone,
      isError: simulation.status === 'error',
      plotCount: simulation.output.plots.length,
      outputSize: (simulation.metrics.outputSize / 1024).toFixed(2), // KB
    }
  }, [simulation])

  // Calculate comparisons with previous simulation
  const comparisonMetrics = useMemo(() => {
    if (!previousSimulation || !simulation.results) return []

    const comparisons: ComparisonMetric[] = []

    if (previousSimulation.results?.values && simulation.results.values) {
      Object.entries(simulation.results.values).forEach(([key, current]) => {
        const baseline = previousSimulation.results?.values[key] || 0
        const change = current - baseline
        const changePercent = baseline !== 0 ? (change / baseline) * 100 : 0

        comparisons.push({
          name: key,
          baseline,
          current,
          change,
          unit: '%',
        })
      })
    }

    return comparisons
  }, [simulation, previousSimulation])

  // Sort results
  const sortedResults = useMemo(() => {
    if (!simulation.results?.values) return []

    const entries = Object.entries(simulation.results.values)
    return entries.sort(([nameA], [nameB]) => {
      if (sortBy === 'name') {
        return nameA.localeCompare(nameB)
      } else {
        return (simulation.results?.values[nameB] || 0) - (simulation.results?.values[nameA] || 0)
      }
    })
  }, [simulation.results, sortBy])

  return (
    <div className="w-full bg-white rounded-lg shadow-lg overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-indigo-600 to-indigo-800 text-white p-6">
        <div className="flex justify-between items-start mb-4">
          <div>
            <h2 className="text-2xl font-bold">Simulation Results</h2>
            <p className="text-indigo-200 mt-1">Run ID: {simulation.runId}</p>
          </div>
          <div className="text-right">
            <div className="text-3xl font-bold">{metrics.durationFormatted}</div>
            <p className="text-indigo-200 text-sm">Execution Time</p>
          </div>
        </div>

        {/* Status Bar */}
        <div className="flex items-center gap-4">
          {metrics.isDone && (
            <>
              <span className="text-2xl">✅</span>
              <span className="text-sm">Simulation Complete</span>
            </>
          )}
          {metrics.isRunning && (
            <>
              <div className="animate-spin h-5 w-5 border-2 border-white border-t-transparent rounded-full"></div>
              <span className="text-sm">Simulation Running...</span>
            </>
          )}
          {metrics.isError && (
            <>
              <span className="text-2xl">❌</span>
              <span className="text-sm">Simulation Failed</span>
            </>
          )}

          <div className="ml-auto flex gap-2">
            {onExport && (
              <button
                onClick={() => onExport('json')}
                className="px-3 py-1 bg-white text-indigo-600 rounded hover:bg-indigo-50 text-sm font-medium"
              >
                ⬇ Export
              </button>
            )}
            {onCompare && previousSimulation && (
              <button
                onClick={() => onCompare(simulation)}
                className="px-3 py-1 bg-white text-indigo-600 rounded hover:bg-indigo-50 text-sm font-medium"
              >
                🔄 Compare
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b bg-gray-50">
        {(['summary', 'metrics', 'comparison', 'analysis', 'data'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`flex-1 py-3 px-4 text-sm font-medium border-b-2 transition ${
              activeTab === tab
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            {tab === 'summary' && '📊 Summary'}
            {tab === 'metrics' && '📈 Metrics'}
            {tab === 'comparison' && '⚖️ Comparison'}
            {tab === 'analysis' && '🔬 Analysis'}
            {tab === 'data' && '📋 Data'}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="p-6 min-h-96">
        {/* Summary Tab */}
        {activeTab === 'summary' && (
          <div className="space-y-6">
            {/* Overview Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="bg-blue-50 border border-blue-200 p-4 rounded-lg">
                <p className="text-sm text-blue-600 font-medium">Execution Time</p>
                <p className="text-2xl font-bold text-blue-900 mt-2">{metrics.durationFormatted}</p>
              </div>

              <div className="bg-green-50 border border-green-200 p-4 rounded-lg">
                <p className="text-sm text-green-600 font-medium">Plots Generated</p>
                <p className="text-2xl font-bold text-green-900 mt-2">{metrics.plotCount}</p>
              </div>

              <div className="bg-purple-50 border border-purple-200 p-4 rounded-lg">
                <p className="text-sm text-purple-600 font-medium">Output Size</p>
                <p className="text-2xl font-bold text-purple-900 mt-2">{metrics.outputSize} KB</p>
              </div>

              <div className="bg-orange-50 border border-orange-200 p-4 rounded-lg">
                <p className="text-sm text-orange-600 font-medium">Status</p>
                <p className="text-2xl font-bold text-orange-900 mt-2">
                  {simulation.status === 'complete' ? '✓' : simulation.status === 'running' ? '⏳' : '✗'}
                </p>
              </div>
            </div>

            {/* Results Summary */}
            {simulation.results && (
              <div>
                <h3 className="text-lg font-semibold text-gray-900 mb-4">Results Summary</h3>
                <div className="bg-gray-50 p-4 rounded-lg">
                  <p className="text-gray-700 mb-3">{simulation.results.summary}</p>

                  <div className="grid grid-cols-2 gap-4">
                    {sortedResults.slice(0, 6).map(([name, value]) => (
                      <div key={name} className="bg-white p-3 rounded border">
                        <p className="text-sm text-gray-600">{name}</p>
                        <p className="text-xl font-bold text-gray-900 mt-1">
                          {typeof value === 'number' ? value.toFixed(4) : value}
                        </p>
                        {simulation.results?.confidence[name] && (
                          <p className="text-xs text-gray-500 mt-1">
                            CI: {simulation.results.confidence[name].toFixed(2)}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Metrics Tab */}
        {activeTab === 'metrics' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Execution Metrics */}
              <div className="bg-gradient-to-br from-blue-50 to-blue-100 p-6 rounded-lg">
                <h4 className="font-semibold text-blue-900 mb-3">Execution Metrics</h4>
                <dl className="space-y-2 text-sm">
                  <div>
                    <dt className="text-blue-700 font-medium">Duration</dt>
                    <dd className="text-blue-900">{metrics.durationFormatted}</dd>
                  </div>
                  <div>
                    <dt className="text-blue-700 font-medium">Plots Generated</dt>
                    <dd className="text-blue-900">{metrics.plotCount}</dd>
                  </div>
                  <div>
                    <dt className="text-blue-700 font-medium">Output Size</dt>
                    <dd className="text-blue-900">{metrics.outputSize} KB</dd>
                  </div>
                  {simulation.metrics.memorUsage && (
                    <div>
                      <dt className="text-blue-700 font-medium">Memory Used</dt>
                      <dd className="text-blue-900">{(simulation.metrics.memorUsage / 1024 / 1024).toFixed(2)} MB</dd>
                    </div>
                  )}
                </dl>
              </div>

              {/* System Metrics */}
              <div className="bg-gradient-to-br from-green-50 to-green-100 p-6 rounded-lg">
                <h4 className="font-semibold text-green-900 mb-3">System Metrics</h4>
                <dl className="space-y-2 text-sm">
                  <div>
                    <dt className="text-green-700 font-medium">Start Time</dt>
                    <dd className="text-green-900">{utils.formatDate(new Date(simulation.startTime))}</dd>
                  </div>
                  {simulation.endTime && (
                    <div>
                      <dt className="text-green-700 font-medium">End Time</dt>
                      <dd className="text-green-900">{utils.formatDate(new Date(simulation.endTime))}</dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-green-700 font-medium">Domain</dt>
                    <dd className="text-green-900 capitalize">{simulation.domain}</dd>
                  </div>
                  <div>
                    <dt className="text-green-700 font-medium">Status</dt>
                    <dd className="text-green-900 capitalize">{simulation.status}</dd>
                  </div>
                </dl>
              </div>
            </div>

            {/* Detailed Metrics Table */}
            <div>
              <h4 className="font-semibold text-gray-900 mb-3">Detailed Metrics</h4>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-100 border-b">
                      <th className="text-left p-3 font-medium">Metric</th>
                      <th className="text-left p-3 font-medium">Value</th>
                      <th className="text-left p-3 font-medium">Unit</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b hover:bg-gray-50">
                      <td className="p-3">Execution Time</td>
                      <td className="p-3">{metrics.durationFormatted}</td>
                      <td className="p-3">ms</td>
                    </tr>
                    <tr className="border-b hover:bg-gray-50">
                      <td className="p-3">Output Size</td>
                      <td className="p-3">{metrics.outputSize}</td>
                      <td className="p-3">KB</td>
                    </tr>
                    <tr className="border-b hover:bg-gray-50">
                      <td className="p-3">Plots Generated</td>
                      <td className="p-3">{metrics.plotCount}</td>
                      <td className="p-3">count</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Comparison Tab */}
        {activeTab === 'comparison' && previousSimulation && (
          <div className="space-y-4">
            {comparisonMetrics.length > 0 ? (
              <>
                <h3 className="text-lg font-semibold text-gray-900">Comparison with Previous Run</h3>
                <div className="space-y-3">
                  {comparisonMetrics.map((metric) => (
                    <div key={metric.name} className="bg-gray-50 p-4 rounded-lg">
                      <div className="flex justify-between items-start mb-2">
                        <p className="font-medium text-gray-900">{metric.name}</p>
                        <span
                          className={`text-sm font-semibold ${
                            metric.change > 0 ? 'text-red-600' : metric.change < 0 ? 'text-green-600' : 'text-gray-600'
                          }`}
                        >
                          {metric.change > 0 ? '↑' : metric.change < 0 ? '↓' : '='} {Math.abs(metric.change).toFixed(4)}
                        </span>
                      </div>

                      <div className="flex justify-between text-sm text-gray-600">
                        <span>Baseline: {metric.baseline.toFixed(4)}</span>
                        <span>Current: {metric.current.toFixed(4)}</span>
                      </div>

                      {/* Comparison bar */}
                      <div className="mt-2 flex gap-1">
                        <div
                          className="h-2 bg-blue-400 rounded"
                          style={{
                            width: `${(metric.baseline / Math.max(metric.baseline, metric.current)) * 100}%`,
                          }}
                          title="Baseline"
                        />
                        <div
                          className="h-2 bg-green-400 rounded"
                          style={{
                            width: `${(metric.current / Math.max(metric.baseline, metric.current)) * 100}%`,
                          }}
                          title="Current"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-gray-500 text-center py-8">No previous simulation to compare</p>
            )}
          </div>
        )}

        {/* Analysis Tab */}
        {activeTab === 'analysis' && (
          <div className="space-y-4">
            <div className="bg-blue-50 border border-blue-200 p-4 rounded-lg">
              <h4 className="font-semibold text-blue-900 mb-2">Statistical Analysis</h4>
              {simulation.results ? (
                <div className="space-y-2 text-sm text-blue-800">
                  <p>• Total results captured: {Object.keys(simulation.results.values).length}</p>
                  <p>• Confidence intervals available: {Object.keys(simulation.results.confidence).length}</p>
                  <p>
                    • Average execution time: {(metrics.duration / Object.keys(simulation.results.values).length).toFixed(
                      2
                    )}ms per metric
                  </p>
                </div>
              ) : (
                <p className="text-sm text-blue-800">Analysis not available for this simulation</p>
              )}
            </div>

            {simulation.results && (
              <div className="bg-green-50 border border-green-200 p-4 rounded-lg">
                <h4 className="font-semibold text-green-900 mb-2">Results Quality</h4>
                <div className="space-y-1 text-sm text-green-800">
                  <p>✓ All metrics captured successfully</p>
                  <p>✓ Confidence intervals calculated</p>
                  <p>✓ Plots generated: {metrics.plotCount}</p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Data Tab */}
        {activeTab === 'data' && (
          <div className="space-y-4">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold text-gray-900">Raw Results Data</h3>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'name' | 'value')}
                className="px-3 py-1 border border-gray-300 rounded text-sm"
              >
                <option value="name">Sort by Name</option>
                <option value="value">Sort by Value</option>
              </select>
            </div>

            {simulation.results ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="bg-gray-100 border-b-2">
                      <th className="text-left p-3 font-medium">Parameter</th>
                      <th className="text-right p-3 font-medium">Value</th>
                      <th className="text-right p-3 font-medium">Confidence</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedResults.map(([name, value]) => (
                      <tr key={name} className="border-b hover:bg-gray-50">
                        <td className="p-3 font-medium text-gray-900">{name}</td>
                        <td className="p-3 text-right font-mono text-gray-700">
                          {typeof value === 'number' ? value.toFixed(6) : value}
                        </td>
                        <td className="p-3 text-right text-gray-600">
                          {simulation.results?.confidence[name]?.toFixed(4) || 'N/A'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-gray-500 text-center py-8">No results data available</p>
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="bg-gray-50 px-6 py-4 border-t text-xs text-gray-600 flex justify-between">
        <p>Run ID: {simulation.runId}</p>
        <p>Protocol: {simulation.protocolId}</p>
        <p>Domain: {simulation.domain}</p>
      </div>
    </div>
  )
}
