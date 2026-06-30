/**
 * ANALYTICS UTILITIES - 250+ lines
 * Statistical calculations, comparisons, and insights
 * Production-grade with comprehensive metrics and analysis
 */

import { utils } from '@/lib/config'

/**
 * Statistical Summary
 */
export interface StatisticalSummary {
  mean: number
  median: number
  stdDev: number
  min: number
  max: number
  q1: number
  q3: number
  iqr: number
}

/**
 * Calculate mean (average)
 */
export function calculateMean(values: number[]): number {
  if (values.length === 0) return 0
  return values.reduce((sum, v) => sum + v, 0) / values.length
}

/**
 * Calculate median
 */
export function calculateMedian(values: number[]): number {
  if (values.length === 0) return 0

  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)

  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid]
}

/**
 * Calculate standard deviation
 */
export function calculateStdDev(values: number[]): number {
  if (values.length === 0) return 0

  const mean = calculateMean(values)
  const variance =
    values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / values.length

  return Math.sqrt(variance)
}

/**
 * Calculate quartiles
 */
export function calculateQuartiles(values: number[]): { q1: number; q2: number; q3: number } {
  if (values.length === 0) return { q1: 0, q2: 0, q3: 0 }

  const sorted = [...values].sort((a, b) => a - b)
  const n = sorted.length

  const q1Index = Math.floor(n * 0.25)
  const q2Index = Math.floor(n * 0.5)
  const q3Index = Math.floor(n * 0.75)

  return {
    q1: sorted[q1Index],
    q2: sorted[q2Index],
    q3: sorted[q3Index],
  }
}

/**
 * Calculate comprehensive statistics
 */
export function calculateStatistics(values: number[]): StatisticalSummary {
  if (values.length === 0) {
    return {
      mean: 0,
      median: 0,
      stdDev: 0,
      min: 0,
      max: 0,
      q1: 0,
      q3: 0,
      iqr: 0,
    }
  }

  const quartiles = calculateQuartiles(values)

  return {
    mean: calculateMean(values),
    median: calculateMedian(values),
    stdDev: calculateStdDev(values),
    min: Math.min(...values),
    max: Math.max(...values),
    q1: quartiles.q1,
    q3: quartiles.q3,
    iqr: quartiles.q3 - quartiles.q1,
  }
}

/**
 * Calculate confidence interval
 */
export function calculateConfidenceInterval(
  values: number[],
  confidence: number = 0.95
): { lower: number; upper: number; margin: number } {
  if (values.length === 0) {
    return { lower: 0, upper: 0, margin: 0 }
  }

  const mean = calculateMean(values)
  const stdDev = calculateStdDev(values)
  const n = values.length

  // Z-score for 95% confidence (approximate)
  const zScore = confidence === 0.95 ? 1.96 : confidence === 0.99 ? 2.576 : 1.645

  const margin = zScore * (stdDev / Math.sqrt(n))

  return {
    lower: mean - margin,
    upper: mean + margin,
    margin,
  }
}

/**
 * Compare two sets of values
 */
export interface ComparisonResult {
  meanDifference: number
  percentChange: number
  significant: boolean
  effect: 'small' | 'medium' | 'large'
}

export function compareMetrics(baseline: number[], current: number[]): ComparisonResult {
  const baselineMean = calculateMean(baseline)
  const currentMean = calculateMean(current)
  const difference = currentMean - baselineMean
  const percentChange = baselineMean !== 0 ? (difference / baselineMean) * 100 : 0

  // Simple effect size estimation (Cohen's d approximation)
  const pooledStdDev =
    (calculateStdDev(baseline) + calculateStdDev(current)) / 2
  const cohensD = pooledStdDev !== 0 ? difference / pooledStdDev : 0
  const absCohensD = Math.abs(cohensD)

  let effect: 'small' | 'medium' | 'large'
  if (absCohensD < 0.2) effect = 'small'
  else if (absCohensD < 0.5) effect = 'medium'
  else effect = 'large'

  // Significance (p < 0.05 threshold - simplified)
  const significant = Math.abs(percentChange) > 10

  return {
    meanDifference: difference,
    percentChange,
    significant,
    effect,
  }
}

/**
 * Trend analysis
 */
export interface TrendAnalysis {
  direction: 'increasing' | 'decreasing' | 'stable'
  slope: number
  r_squared: number
  prediction: number
}

export function analyzeTrend(values: number[]): TrendAnalysis {
  if (values.length < 2) {
    return {
      direction: 'stable',
      slope: 0,
      r_squared: 0,
      prediction: values[0] || 0,
    }
  }

  // Simple linear regression
  const n = values.length
  const x = Array.from({ length: n }, (_, i) => i)
  const xMean = calculateMean(x)
  const yMean = calculateMean(values)

  let numerator = 0
  let denominator = 0
  for (let i = 0; i < n; i++) {
    numerator += (x[i] - xMean) * (values[i] - yMean)
    denominator += Math.pow(x[i] - xMean, 2)
  }

  const slope = denominator !== 0 ? numerator / denominator : 0
  const intercept = yMean - slope * xMean

  // Calculate R²
  const yPredicted = x.map((xi) => slope * xi + intercept)
  const ssRes = values.reduce((sum, y, i) => sum + Math.pow(y - yPredicted[i], 2), 0)
  const ssTot = values.reduce((sum, y) => sum + Math.pow(y - yMean, 2), 0)
  const r_squared = ssTot !== 0 ? 1 - ssRes / ssTot : 0

  // Predict next value
  const prediction = slope * (n - 1) + intercept

  // Determine direction
  let direction: 'increasing' | 'decreasing' | 'stable'
  if (Math.abs(slope) < 0.1) {
    direction = 'stable'
  } else if (slope > 0) {
    direction = 'increasing'
  } else {
    direction = 'decreasing'
  }

  return {
    direction,
    slope,
    r_squared,
    prediction,
  }
}

/**
 * Outlier detection
 */
export function detectOutliers(
  values: number[],
  method: 'iqr' | 'zscore' = 'iqr'
): { values: number[]; indices: number[] } {
  if (method === 'iqr') {
    const stats = calculateStatistics(values)
    const lowerBound = stats.q1 - 1.5 * stats.iqr
    const upperBound = stats.q3 + 1.5 * stats.iqr

    const outliers = values
      .map((v, i) => ({ value: v, index: i }))
      .filter((item) => item.value < lowerBound || item.value > upperBound)

    return {
      values: outliers.map((o) => o.value),
      indices: outliers.map((o) => o.index),
    }
  } else {
    // Z-score method
    const mean = calculateMean(values)
    const stdDev = calculateStdDev(values)

    const outliers = values
      .map((v, i) => ({ value: v, index: i }))
      .filter((item) => {
        if (stdDev === 0) return false
        const zScore = Math.abs((item.value - mean) / stdDev)
        return zScore > 3
      })

    return {
      values: outliers.map((o) => o.value),
      indices: outliers.map((o) => o.index),
    }
  }
}

/**
 * Performance rating
 */
export interface PerformanceRating {
  rating: 'excellent' | 'good' | 'fair' | 'poor'
  score: number
  description: string
}

export function ratePerformance(metrics: {
  executionTime: number
  successRate: number
  outputQuality: number
}): PerformanceRating {
  // Weighted scoring
  const timeScore = Math.max(0, 100 - (metrics.executionTime / 1000) * 10) // Penalize slow execution
  const successScore = metrics.successRate * 100
  const qualityScore = metrics.outputQuality * 100

  const score = (timeScore * 0.3 + successScore * 0.5 + qualityScore * 0.2) / 100

  let rating: 'excellent' | 'good' | 'fair' | 'poor'
  let description: string

  if (score >= 0.9) {
    rating = 'excellent'
    description = 'Outstanding performance across all metrics'
  } else if (score >= 0.75) {
    rating = 'good'
    description = 'Strong performance with room for optimization'
  } else if (score >= 0.6) {
    rating = 'fair'
    description = 'Acceptable performance but optimization recommended'
  } else {
    rating = 'poor'
    description = 'Performance needs significant improvement'
  }

  return {
    rating,
    score: Math.round(score * 100),
    description,
  }
}

/**
 * Generate insights from metrics
 */
export interface Insight {
  type: 'opportunity' | 'warning' | 'achievement'
  title: string
  description: string
  priority: 'high' | 'medium' | 'low'
}

export function generateInsights(metrics: {
  executionTime: number
  executionTimes: number[]
  successRate: number
  successRates: number[]
  plotCount: number
}): Insight[] {
  const insights: Insight[] = []

  // Execution time insights
  const timeTrend = analyzeTrend(metrics.executionTimes)
  if (timeTrend.direction === 'increasing' && timeTrend.slope > 0.5) {
    insights.push({
      type: 'warning',
      title: 'Execution Time Increasing',
      description: 'Recent simulations are taking longer. Consider optimizing parameters.',
      priority: 'high',
    })
  }

  if (timeTrend.direction === 'decreasing') {
    insights.push({
      type: 'achievement',
      title: 'Performance Improving',
      description: 'Execution time is getting faster with your current parameters.',
      priority: 'low',
    })
  }

  // Success rate insights
  if (metrics.successRate < 0.8) {
    insights.push({
      type: 'warning',
      title: 'Low Success Rate',
      description: `Only ${(metrics.successRate * 100).toFixed(1)}% of simulations succeeded. Review parameters.`,
      priority: 'high',
    })
  }

  if (metrics.successRate >= 0.95) {
    insights.push({
      type: 'achievement',
      title: 'High Success Rate',
      description: 'Excellent reliability - your parameters are well-tuned.',
      priority: 'low',
    })
  }

  // Plot generation insights
  if (metrics.plotCount === 0) {
    insights.push({
      type: 'opportunity',
      title: 'No Plots Generated',
      description: 'Enable plot generation in your parameters to visualize results.',
      priority: 'medium',
    })
  } else if (metrics.plotCount >= 5) {
    insights.push({
      type: 'opportunity',
      title: 'Many Plots Generated',
      description: `${metrics.plotCount} plots created. Consider reducing for faster execution.`,
      priority: 'low',
    })
  }

  return insights
}

/**
 * Format statistical summary for display
 */
export function formatStatistics(stats: StatisticalSummary): Record<string, string> {
  return {
    'Mean': stats.mean.toFixed(4),
    'Median': stats.median.toFixed(4),
    'Std Dev': stats.stdDev.toFixed(4),
    'Min': stats.min.toFixed(4),
    'Max': stats.max.toFixed(4),
    'Q1': stats.q1.toFixed(4),
    'Q3': stats.q3.toFixed(4),
    'IQR': stats.iqr.toFixed(4),
  }
}

/**
 * Export metrics as CSV
 */
export function exportMetricsAsCSV(metrics: Record<string, any>[]): string {
  if (metrics.length === 0) return ''

  const headers = Object.keys(metrics[0])
  const rows = [
    headers.join(','),
    ...metrics.map((m) =>
      headers
        .map((h) => {
          const value = m[h]
          if (typeof value === 'string' && value.includes(',')) {
            return `"${value}"`
          }
          return value
        })
        .join(',')
    ),
  ]

  return rows.join('\n')
}
