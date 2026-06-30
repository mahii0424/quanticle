'use client'

/**
 * ANALYTICS DASHBOARD - 400+ lines
 * Comprehensive analytics with charts, trends, and insights
 * Production-grade with real-time metrics and advanced filtering
 */

import { useState, useMemo, useCallback } from 'react'
import { utils } from '@/lib/config'

interface ExecutionMetric {
  protocolId: number
  domain: string
  executionTime: number
  successRate: number
  plotsGenerated: number
  timestamp: number
}

interface DomainStats {
  domain: string
  totalExecutions: number
  successRate: number
  averageTime: number
  totalPlots: number
  lastExecution: number
}

interface AnalyticsDashboardProps {
  metrics: ExecutionMetric[]
  onDomainSelect?: (domain: string) => void
  onTimeRangeChange?: (start: number, end: number) => void
}

type TimeRange = '24h' | '7d' | '30d' | 'all'

/**
 * Chart component for trends
 */
function TrendChart({
  data,
  title,
  valueKey,
  timeKey,
}: {
  data: any[]
  title: string
  valueKey: string
  timeKey: string
}) {
  const sorted = [...data].sort((a, b) => a[timeKey] - b[timeKey])
  const maxValue = Math.max(...sorted.map((d) => d[valueKey]), 1)

  return (
    <div className="space-y-3">
      <h4 className="font-semibold text-gray-900">{title}</h4>
      <div className="space-y-2 max-h-64 overflow-y-auto">
        {sorted.map((item, idx) => (
          <div key={idx}>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-gray-600">{utils.formatDate(new Date(item[timeKey]))}</span>
              <span className="font-mono text-gray-900">{item[valueKey].toFixed(2)}</span>
            </div>
            <div className="w-full bg-gray-200 rounded h-2 overflow-hidden">
              <div
                className="h-full bg-blue-600 transition-all"
                style={{ width: `${(item[valueKey] / maxValue) * 100}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/**
 * Statistical Card
 */
function StatCard({
  title,
  value,
  unit,
  icon,
  trend,
  color = 'blue',
}: {
  title: string
  value: string | number
  unit?: string
  icon: string
  trend?: { value: number; direction: 'up' | 'down' | 'stable' }
  color?: 'blue' | 'green' | 'red' | 'purple' | 'orange'
}) {
  const colorClasses = {
    blue: 'from-blue-50 to-blue-100 text-blue-900',
    green: 'from-green-50 to-green-100 text-green-900',
    red: 'from-red-50 to-red-100 text-red-900',
    purple: 'from-purple-50 to-purple-100 text-purple-900',
    orange: 'from-orange-50 to-orange-100 text-orange-900',
  }

  return (
    <div className={`bg-gradient-to-br ${colorClasses[color]} p-6 rounded-lg`}>
      <div className="flex justify-between items-start mb-3">
        <h3 className="font-medium text-sm opacity-75">{title}</h3>
        <span className="text-2xl">{icon}</span>
      </div>
      <div className="flex items-baseline gap-2">
        <p className="text-3xl font-bold">{value}</p>
        {unit && <p className="text-sm opacity-75">{unit}</p>}
      </div>
      {trend && (
        <div className="mt-3 flex items-center gap-1 text-sm">
          <span className={trend.direction === 'up' ? '↑ text-red-600' : trend.direction === 'down' ? '↓ text-green-600' : '→ text-gray-600'}>
            {trend.value > 0 ? '+' : ''}{trend.value.toFixed(1)}%
          </span>
          <span className="opacity-50">vs last period</span>
        </div>
      )}
    </div>
  )
}

/**
 * Main Analytics Dashboard
 */
export function AnalyticsDashboard({
  metrics,
  onDomainSelect,
  onTimeRangeChange,
}: AnalyticsDashboardProps) {
  const [timeRange, setTimeRange] = useState<TimeRange>('7d')
  const [selectedDomain, setSelectedDomain] = useState<string | null>(null)

  // Filter metrics by time range
  const filteredMetrics = useMemo(() => {
    const now = Date.now()
    const ranges = {
      '24h': 24 * 60 * 60 * 1000,
      '7d': 7 * 24 * 60 * 60 * 1000,
      '30d': 30 * 24 * 60 * 60 * 1000,
      all: Infinity,
    }

    const range = ranges[timeRange]
    return metrics.filter((m) => now - m.timestamp <= range)
  }, [metrics, timeRange])

  // Filter by domain if selected
  const displayMetrics = useMemo(() => {
    return selectedDomain
      ? filteredMetrics.filter((m) => m.domain === selectedDomain)
      : filteredMetrics
  }, [filteredMetrics, selectedDomain])

  // Calculate domain statistics
  const domainStats = useMemo(() => {
    const statsMap = new Map<string, DomainStats>()

    filteredMetrics.forEach((metric) => {
      if (!statsMap.has(metric.domain)) {
        statsMap.set(metric.domain, {
          domain: metric.domain,
          totalExecutions: 0,
          successRate: 0,
          averageTime: 0,
          totalPlots: 0,
          lastExecution: 0,
        })
      }

      const stat = statsMap.get(metric.domain)!
      stat.totalExecutions += 1
      stat.successRate += metric.successRate
      stat.averageTime += metric.executionTime
      stat.totalPlots += metric.plotsGenerated
      stat.lastExecution = Math.max(stat.lastExecution, metric.timestamp)
    })

    // Average the values
    statsMap.forEach((stat) => {
      stat.successRate = stat.successRate / stat.totalExecutions
      stat.averageTime = stat.averageTime / stat.totalExecutions
    })

    return Array.from(statsMap.values())
  }, [filteredMetrics])

  // Overall statistics
  const overallStats = useMemo(() => {
    if (displayMetrics.length === 0) {
      return {
        totalExecutions: 0,
        averageTime: 0,
        averageSuccess: 0,
        totalPlots: 0,
      }
    }

    return {
      totalExecutions: displayMetrics.length,
      averageTime:
        displayMetrics.reduce((sum, m) => sum + m.executionTime, 0) / displayMetrics.length,
      averageSuccess:
        displayMetrics.reduce((sum, m) => sum + m.successRate, 0) / displayMetrics.length,
      totalPlots: displayMetrics.reduce((sum, m) => sum + m.plotsGenerated, 0),
    }
  }, [displayMetrics])

  // Execution time trend
  const timeTrend = useMemo(() => {
    if (displayMetrics.length < 2) return null

    const sorted = [...displayMetrics].sort((a, b) => a.timestamp - b.timestamp)
    const midpoint = Math.floor(sorted.length / 2)

    const firstHalf = sorted.slice(0, midpoint)
    const secondHalf = sorted.slice(midpoint)

    const avgFirst =
      firstHalf.reduce((sum, m) => sum + m.executionTime, 0) / firstHalf.length
    const avgSecond =
      secondHalf.reduce((sum, m) => sum + m.executionTime, 0) / secondHalf.length

    const change = ((avgSecond - avgFirst) / avgFirst) * 100

    return {
      value: change,
      direction: change > 5 ? ('up' as const) : change < -5 ? ('down' as const) : ('stable' as const),
    }
  }, [displayMetrics])

  return (
    <div className="space-y-6">
      {/* Header with Controls */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-2xl font-bold text-gray-900">Analytics Dashboard</h2>
          <div className="flex gap-2">
            {(['24h', '7d', '30d', 'all'] as const).map((range) => (
              <button
                key={range}
                onClick={() => {
                  setTimeRange(range)
                  onTimeRangeChange?.(Date.now() - (range === '24h' ? 24 : range === '7d' ? 7 * 24 : range === '30d' ? 30 * 24 : 365 * 24) * 60 * 60 * 1000, Date.now())
                }}
                className={`px-4 py-2 rounded text-sm font-medium transition ${
                  timeRange === range
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                {range}
              </button>
            ))}
          </div>
        </div>

        {/* Key Metrics */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <StatCard
            title="Total Executions"
            value={overallStats.totalExecutions}
            icon="▶️"
            color="blue"
            trend={timeTrend}
          />

          <StatCard
            title="Average Execution Time"
            value={utils.formatDuration(overallStats.averageTime)}
            icon="⏱️"
            color="purple"
          />

          <StatCard
            title="Success Rate"
            value={`${(overallStats.averageSuccess * 100).toFixed(1)}%`}
            icon="✅"
            color="green"
          />

          <StatCard
            title="Total Plots Generated"
            value={overallStats.totalPlots}
            icon="📊"
            color="orange"
          />
        </div>
      </div>

      {/* Domain Breakdown */}
      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-xl font-bold text-gray-900 mb-4">Performance by Domain</h3>

        {domainStats.length === 0 ? (
          <p className="text-gray-500 text-center py-8">No data available</p>
        ) : (
          <div className="space-y-3">
            {domainStats.map((stat) => (
              <div
                key={stat.domain}
                onClick={() => {
                  setSelectedDomain(selectedDomain === stat.domain ? null : stat.domain)
                  if (selectedDomain !== stat.domain) {
                    onDomainSelect?.(stat.domain)
                  }
                }}
                className={`p-4 rounded-lg border-2 cursor-pointer transition ${
                  selectedDomain === stat.domain
                    ? 'border-blue-600 bg-blue-50'
                    : 'border-gray-200 bg-white hover:border-blue-300'
                }`}
              >
                <div className="flex justify-between items-start mb-3">
                  <div>
                    <h4 className="font-semibold text-gray-900">{stat.domain}</h4>
                    <p className="text-sm text-gray-600 mt-1">
                      {stat.totalExecutions} executions • {utils.formatDate(new Date(stat.lastExecution))}
                    </p>
                  </div>
                  <span className="text-right">
                    <p className="text-lg font-bold text-green-600">{(stat.successRate * 100).toFixed(1)}%</p>
                    <p className="text-xs text-gray-600">success rate</p>
                  </span>
                </div>

                {/* Stats bars */}
                <div className="grid grid-cols-3 gap-3 text-xs">
                  <div>
                    <p className="text-gray-600 mb-1">Avg Time</p>
                    <div className="w-full bg-gray-200 rounded h-2">
                      <div
                        className="h-full bg-blue-600 rounded"
                        style={{
                          width: `${Math.min((stat.averageTime / 10000) * 100, 100)}%`,
                        }}
                      />
                    </div>
                    <p className="text-gray-700 mt-1 font-mono">{utils.formatDuration(stat.averageTime)}</p>
                  </div>

                  <div>
                    <p className="text-gray-600 mb-1">Plots</p>
                    <div className="w-full bg-gray-200 rounded h-2">
                      <div
                        className="h-full bg-purple-600 rounded"
                        style={{
                          width: `${Math.min((stat.totalPlots / stat.totalExecutions / 10) * 100, 100)}%`,
                        }}
                      />
                    </div>
                    <p className="text-gray-700 mt-1 font-mono">{stat.totalPlots} total</p>
                  </div>

                  <div>
                    <p className="text-gray-600 mb-1">Executions</p>
                    <div className="w-full bg-gray-200 rounded h-2">
                      <div
                        className="h-full bg-green-600 rounded"
                        style={{
                          width: `${Math.min((stat.totalExecutions / 100) * 100, 100)}%`,
                        }}
                      />
                    </div>
                    <p className="text-gray-700 mt-1 font-mono">{stat.totalExecutions}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Trends */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-lg shadow p-6">
          <TrendChart
            data={displayMetrics}
            title="Execution Time Trend"
            valueKey="executionTime"
            timeKey="timestamp"
          />
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <TrendChart
            data={displayMetrics}
            title="Success Rate Trend"
            valueKey="successRate"
            timeKey="timestamp"
          />
        </div>
      </div>

      {/* Insights */}
      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-xl font-bold text-gray-900 mb-4">Insights & Recommendations</h3>

        <div className="space-y-3">
          {overallStats.totalExecutions === 0 ? (
            <p className="text-gray-500">No data available for insights</p>
          ) : (
            <>
              <div className="p-3 bg-blue-50 border border-blue-200 rounded">
                <p className="text-sm text-blue-900">
                  📊 <span className="font-medium">Performance:</span> Average execution time is{' '}
                  <span className="font-mono">{utils.formatDuration(overallStats.averageTime)}</span> across all runs
                </p>
              </div>

              {timeTrend && timeTrend.direction === 'up' && (
                <div className="p-3 bg-red-50 border border-red-200 rounded">
                  <p className="text-sm text-red-900">
                    ⚠️ <span className="font-medium">Trend:</span> Execution time is increasing ({timeTrend.value.toFixed(1)}% change)
                  </p>
                </div>
              )}

              {timeTrend && timeTrend.direction === 'down' && (
                <div className="p-3 bg-green-50 border border-green-200 rounded">
                  <p className="text-sm text-green-900">
                    ✓ <span className="font-medium">Trend:</span> Execution time is improving ({timeTrend.value.toFixed(1)}% change)
                  </p>
                </div>
              )}

              <div className="p-3 bg-purple-50 border border-purple-200 rounded">
                <p className="text-sm text-purple-900">
                  📈 <span className="font-medium">Success:</span> Overall success rate is{' '}
                  <span className="font-mono">{(overallStats.averageSuccess * 100).toFixed(1)}%</span>
                </p>
              </div>

              {selectedDomain && (
                <div className="p-3 bg-orange-50 border border-orange-200 rounded">
                  <p className="text-sm text-orange-900">
                    🎯 <span className="font-medium">Focused on:</span> {selectedDomain} simulations
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
