'use client'

/**
 * SIMULATION COMPARISON COMPONENT - 400+ lines
 * Compare multiple simulations side-by-side with detailed analysis
 * Production-grade with advanced filtering and visualization
 */

import { useState, useMemo, useCallback } from 'react'
import { utils } from '@/lib/config'

interface SimulationSnapshot {
  id: string
  name: string
  runId: string
  timestamp: number
  parameters: Record<string, any>
  results: {
    values: Record<string, number>
    confidence: Record<string, number>
  }
  metrics: {
    executionTime: number
  }
}

interface ComparisonResult {
  metric: string
  baseline: number
  other: number
  difference: number
  percentChange: number
  improved: boolean
}

interface SimulationComparisonProps {
  simulations: SimulationSnapshot[]
  baselineIndex?: number
  onSelectSimulation?: (id: string) => void
  onExportComparison?: (format: 'json' | 'csv' | 'html') => void
}

type ComparisonView = 'table' | 'chart' | 'heatmap' | 'timeline'
type SortOption = 'name' | 'difference' | 'percentChange'

/**
 * Comparison Matrix - shows all metrics for all simulations
 */
function ComparisonMatrix({
  simulations,
  baselineIndex = 0,
}: {
  simulations: SimulationSnapshot[]
  baselineIndex?: number
}) {
  const [sortBy, setSortBy] = useState<SortOption>('name')
  const [filterMetric, setFilterMetric] = useState('')

  // Get all metrics
  const allMetrics = useMemo(() => {
    const metrics = new Set<string>()
    simulations.forEach((sim) => {
      Object.keys(sim.results.values).forEach((key) => metrics.add(key))
    })
    return Array.from(metrics).sort()
  }, [simulations])

  // Filter metrics
  const filteredMetrics = useMemo(() => {
    return allMetrics.filter((m) => m.toLowerCase().includes(filterMetric.toLowerCase()))
  }, [allMetrics, filterMetric])

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="flex gap-4 mb-4">
        <div className="flex-1">
          <input
            type="text"
            placeholder="Filter metrics..."
            value={filterMetric}
            onChange={(e) => setFilterMetric(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortOption)}
          className="px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="name">Sort by Name</option>
          <option value="difference">Sort by Difference</option>
          <option value="percentChange">Sort by % Change</option>
        </select>
      </div>

      {/* Comparison Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="bg-gray-100 border-b-2">
              <th className="text-left p-3 font-medium">Metric</th>
              {simulations.map((sim, idx) => (
                <th key={sim.id} className="text-right p-3 font-medium">
                  <div>{sim.name}</div>
                  <div className="text-xs text-gray-600 font-normal">
                    {idx === baselineIndex ? '📌 Baseline' : ''}
                  </div>
                </th>
              ))}
              {baselineIndex !== null && (
                <th className="text-right p-3 font-medium">Δ vs Baseline</th>
              )}
            </tr>
          </thead>
          <tbody>
            {filteredMetrics.map((metric) => (
              <tr key={metric} className="border-b hover:bg-gray-50">
                <td className="p-3 font-medium text-gray-900">{metric}</td>

                {/* Values for each simulation */}
                {simulations.map((sim) => {
                  const value = sim.results.values[metric] || 0
                  return (
                    <td key={sim.id} className="p-3 text-right font-mono text-gray-700">
                      <div>{value.toFixed(4)}</div>
                      <div className="text-xs text-gray-500">
                        CI: {(sim.results.confidence[metric] || 0).toFixed(4)}
                      </div>
                    </td>
                  )
                })}

                {/* Difference from baseline */}
                {baselineIndex !== null && (
                  <td className="p-3 text-right">
                    {simulations.map((sim, idx) => {
                      if (idx === baselineIndex) return null

                      const baseline = simulations[baselineIndex].results.values[metric] || 0
                      const current = sim.results.values[metric] || 0
                      const diff = current - baseline
                      const pct = baseline !== 0 ? (diff / baseline) * 100 : 0

                      return (
                        <div
                          key={sim.id}
                          className={`font-mono text-sm ${
                            diff > 0 ? 'text-red-600' : diff < 0 ? 'text-green-600' : 'text-gray-600'
                          }`}
                        >
                          {diff > 0 ? '+' : ''}{diff.toFixed(4)} ({pct > 0 ? '+' : ''}{pct.toFixed(1)}%)
                        </div>
                      )
                    })}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/**
 * Heatmap View - visual representation of metrics
 */
function HeatmapView({ simulations }: { simulations: SimulationSnapshot[] }) {
  const allMetrics = useMemo(() => {
    const metrics = new Set<string>()
    simulations.forEach((sim) => {
      Object.keys(sim.results.values).forEach((key) => metrics.add(key))
    })
    return Array.from(metrics).sort()
  }, [simulations])

  // Normalize values for heatmap (0-1 scale)
  const getNormalizedValue = (metric: string, value: number) => {
    const values = simulations
      .map((sim) => sim.results.values[metric] || 0)
      .filter((v) => v !== 0)

    if (values.length === 0) return 0.5
    const min = Math.min(...values)
    const max = Math.max(...values)
    if (max === min) return 0.5
    return (value - min) / (max - min)
  }

  // Color mapping function
  const getHeatmapColor = (normalized: number): string => {
    if (normalized < 0.25) return '#10b981' // Green
    if (normalized < 0.5) return '#fbbf24' // Yellow
    if (normalized < 0.75) return '#f97316' // Orange
    return '#ef4444' // Red
  }

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="bg-gray-100 border-b-2">
              <th className="text-left p-3 font-medium">Metric</th>
              {simulations.map((sim) => (
                <th key={sim.id} className="text-center p-3 font-medium">{sim.name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {allMetrics.map((metric) => (
              <tr key={metric} className="border-b">
                <td className="p-3 font-medium text-gray-900">{metric}</td>

                {simulations.map((sim) => {
                  const value = sim.results.values[metric] || 0
                  const normalized = getNormalizedValue(metric, value)
                  const color = getHeatmapColor(normalized)

                  return (
                    <td
                      key={sim.id}
                      className="p-3 text-center font-mono text-white text-sm"
                      style={{
                        backgroundColor: color,
                      }}
                      title={`${metric}: ${value.toFixed(4)}`}
                    >
                      {value.toFixed(2)}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Legend */}
      <div className="flex gap-4 text-xs justify-center">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6" style={{ backgroundColor: '#10b981' }}></div>
          <span>Low</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-6 h-6" style={{ backgroundColor: '#fbbf24' }}></div>
          <span>Medium-Low</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-6 h-6" style={{ backgroundColor: '#f97316' }}></div>
          <span>Medium-High</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-6 h-6" style={{ backgroundColor: '#ef4444' }}></div>
          <span>High</span>
        </div>
      </div>
    </div>
  )
}

/**
 * Timeline View - show metric changes over simulations
 */
function TimelineView({ simulations }: { simulations: SimulationSnapshot[] }) {
  const [selectedMetric, setSelectedMetric] = useState<string>('')

  const metrics = useMemo(() => {
    const m = new Set<string>()
    simulations.forEach((sim) => {
      Object.keys(sim.results.values).forEach((key) => m.add(key))
    })
    return Array.from(m).sort()
  }, [simulations])

  const activeMetric = selectedMetric || metrics[0]

  // Get values for selected metric
  const timelineData = useMemo(() => {
    return simulations.map((sim) => ({
      name: sim.name,
      value: sim.results.values[activeMetric] || 0,
      timestamp: sim.timestamp,
    }))
  }, [simulations, activeMetric])

  const maxValue = Math.max(...timelineData.map((d) => d.value))
  const minValue = Math.min(...timelineData.map((d) => d.value))
  const range = maxValue - minValue || 1

  return (
    <div className="space-y-4">
      {/* Metric selector */}
      <select
        value={activeMetric}
        onChange={(e) => setSelectedMetric(e.target.value)}
        className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
      >
        {metrics.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
      </select>

      {/* Timeline chart */}
      <div className="space-y-3">
        {timelineData.map((data, idx) => {
          const percentage = ((data.value - minValue) / range) * 100
          return (
            <div key={idx}>
              <div className="flex justify-between text-sm mb-1">
                <span className="font-medium text-gray-900">{data.name}</span>
                <span className="font-mono text-gray-700">{data.value.toFixed(4)}</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden">
                <div
                  className="h-full bg-blue-600 transition-all"
                  style={{ width: `${Math.max(percentage, 5)}%` }}
                />
              </div>
            </div>
          )
        })}
      </div>

      {/* Statistics */}
      <div className="grid grid-cols-3 gap-4 text-sm bg-gray-50 p-4 rounded">
        <div>
          <p className="text-gray-600">Min</p>
          <p className="text-xl font-bold text-gray-900">{minValue.toFixed(4)}</p>
        </div>
        <div>
          <p className="text-gray-600">Max</p>
          <p className="text-xl font-bold text-gray-900">{maxValue.toFixed(4)}</p>
        </div>
        <div>
          <p className="text-gray-600">Range</p>
          <p className="text-xl font-bold text-gray-900">{range.toFixed(4)}</p>
        </div>
      </div>
    </div>
  )
}

/**
 * Main Simulation Comparison Component
 */
export function SimulationComparison({
  simulations,
  baselineIndex = 0,
  onSelectSimulation,
  onExportComparison,
}: SimulationComparisonProps) {
  const [view, setView] = useState<ComparisonView>('table')
  const [selectedSim, setSelectedSim] = useState<string | null>(null)

  if (simulations.length === 0) {
    return (
      <div className="bg-white rounded-lg shadow p-8 text-center">
        <p className="text-gray-500 text-lg">No simulations to compare</p>
        <p className="text-gray-400 text-sm mt-2">Run multiple simulations to see comparisons</p>
      </div>
    )
  }

  return (
    <div className="bg-white rounded-lg shadow-lg overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-teal-600 to-teal-800 text-white p-6">
        <div className="flex justify-between items-start">
          <div>
            <h2 className="text-2xl font-bold">Simulation Comparison</h2>
            <p className="text-teal-200 mt-1">Comparing {simulations.length} simulations</p>
          </div>
          {onExportComparison && (
            <button
              onClick={() => onExportComparison('csv')}
              className="px-4 py-2 bg-white text-teal-600 rounded hover:bg-teal-50 font-medium"
            >
              ⬇ Export
            </button>
          )}
        </div>
      </div>

      {/* View Selector */}
      <div className="flex border-b bg-gray-50">
        {(['table', 'chart', 'heatmap', 'timeline'] as const).map((v) => (
          <button
            key={v}
            onClick={() => setView(v)}
            className={`flex-1 py-3 px-4 text-sm font-medium border-b-2 transition ${
              view === v
                ? 'border-teal-600 text-teal-600'
                : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            {v === 'table' && '📊 Table'}
            {v === 'chart' && '📈 Chart'}
            {v === 'heatmap' && '🔥 Heatmap'}
            {v === 'timeline' && '📅 Timeline'}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="p-6">
        {view === 'table' && (
          <ComparisonMatrix simulations={simulations} baselineIndex={baselineIndex} />
        )}

        {view === 'chart' && (
          <div className="text-center py-8 text-gray-500">
            <p>Chart view - coming in extended release</p>
          </div>
        )}

        {view === 'heatmap' && <HeatmapView simulations={simulations} />}

        {view === 'timeline' && <TimelineView simulations={simulations} />}
      </div>

      {/* Footer - Simulation Summary */}
      <div className="bg-gray-50 px-6 py-4 border-t">
        <h4 className="font-semibold text-gray-900 mb-3">Simulations Summary</h4>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {simulations.map((sim) => (
            <div
              key={sim.id}
              onClick={() => {
                setSelectedSim(sim.id)
                onSelectSimulation?.(sim.id)
              }}
              className={`p-3 rounded border-2 cursor-pointer transition ${
                selectedSim === sim.id
                  ? 'border-teal-600 bg-teal-50'
                  : 'border-gray-200 bg-white hover:border-teal-300'
              }`}
            >
              <p className="font-medium text-gray-900 truncate">{sim.name}</p>
              <p className="text-xs text-gray-600 mt-1">
                {utils.formatDate(new Date(sim.timestamp))}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                Metrics: {Object.keys(sim.results.values).length}
              </p>
              <p className="text-xs text-gray-500">
                Time: {utils.formatDuration(sim.metrics.executionTime)}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
