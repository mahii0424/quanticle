'use client'

/**
 * EXECUTION PROGRESS COMPONENT - 250+ lines
 * Real-time progress display with live updates
 * Production-grade with polling and error handling
 */

import { useState, useEffect, useCallback } from 'react'
import { utils } from '@/lib/config'

export type ExecutionStage = 'queued' | 'validating' | 'executing' | 'processing' | 'complete' | 'error'

interface ExecutionProgressProps {
  isExecuting: boolean
  stage: ExecutionStage
  progress: number // 0-100
  message: string
  startTime: number
  onCancel?: () => void
  plots?: number
  outputLines?: number
}

const STAGE_CONFIG: Record<ExecutionStage, { icon: string; color: string; label: string }> = {
  queued: { icon: '⏳', color: 'yellow', label: 'Queued' },
  validating: { icon: '🔍', color: 'blue', label: 'Validating' },
  executing: { icon: '⚙️', color: 'blue', label: 'Executing' },
  processing: { icon: '📊', color: 'purple', label: 'Processing' },
  complete: { icon: '✅', color: 'green', label: 'Complete' },
  error: { icon: '❌', color: 'red', label: 'Error' },
}

export function ExecutionProgress({
  isExecuting,
  stage,
  progress,
  message,
  startTime,
  onCancel,
  plots = 0,
  outputLines = 0,
}: ExecutionProgressProps) {
  const [elapsed, setElapsed] = useState(0)
  const config = STAGE_CONFIG[stage]

  // Update elapsed time every second
  useEffect(() => {
    if (!isExecuting) return

    const interval = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startTime) / 1000))
    }, 1000)

    return () => clearInterval(interval)
  }, [isExecuting, startTime])

  // Format elapsed time
  const formatElapsed = useCallback(() => {
    const minutes = Math.floor(elapsed / 60)
    const seconds = elapsed % 60
    return `${minutes}m ${seconds}s`
  }, [elapsed])

  // Estimate remaining time (very rough)
  const estimatedRemaining = useCallback(() => {
    if (progress === 0 || progress >= 100) return 'Calculating...'
    const totalEstimated = (elapsed / progress) * 100
    const remaining = Math.max(0, totalEstimated - elapsed)
    const mins = Math.floor(remaining / 60)
    const secs = Math.floor(remaining % 60)
    return `${mins}m ${secs}s`
  }, [elapsed, progress])

  const colorClasses = {
    yellow: 'bg-yellow-50 border-yellow-200 text-yellow-900',
    blue: 'bg-blue-50 border-blue-200 text-blue-900',
    purple: 'bg-purple-50 border-purple-200 text-purple-900',
    green: 'bg-green-50 border-green-200 text-green-900',
    red: 'bg-red-50 border-red-200 text-red-900',
  }

  const progressBarColors = {
    yellow: 'bg-yellow-600',
    blue: 'bg-blue-600',
    purple: 'bg-purple-600',
    green: 'bg-green-600',
    red: 'bg-red-600',
  }

  if (!isExecuting && stage === 'complete') {
    return (
      <div className={`p-6 rounded-lg border ${colorClasses.green}`}>
        <div className="flex items-center gap-4">
          <span className="text-3xl">{config.icon}</span>
          <div className="flex-1">
            <p className="font-semibold text-lg">Execution Complete!</p>
            <p className="text-sm opacity-75 mt-1">{message}</p>
            <div className="flex gap-6 mt-3 text-sm">
              <span>Total Time: {formatElapsed()}</span>
              {plots > 0 && <span>Plots: {plots}</span>}
              {outputLines > 0 && <span>Output Lines: {outputLines}</span>}
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (stage === 'error') {
    return (
      <div className={`p-6 rounded-lg border ${colorClasses.red}`}>
        <div className="flex items-center gap-4">
          <span className="text-3xl">{config.icon}</span>
          <div className="flex-1">
            <p className="font-semibold text-lg">Execution Failed</p>
            <p className="text-sm opacity-75 mt-1">{message}</p>
            <p className="text-sm opacity-75 mt-2">Elapsed: {formatElapsed()}</p>
          </div>
          {onCancel && (
            <button
              onClick={onCancel}
              className="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700 font-medium"
            >
              Retry
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className={`p-6 rounded-lg border ${colorClasses[config.color]}`}>
      {/* Header */}
      <div className="flex items-center gap-3 mb-4">
        <span className="text-2xl">{config.icon}</span>
        <div className="flex-1">
          <p className="font-semibold text-lg">{config.label}</p>
          <p className="text-sm opacity-75">{message}</p>
        </div>
        {onCancel && (
          <button
            onClick={onCancel}
            className="px-3 py-1 text-sm bg-red-600 text-white rounded hover:bg-red-700"
          >
            Cancel
          </button>
        )}
      </div>

      {/* Progress bar */}
      <div className="mb-4">
        <div className="flex justify-between items-center mb-2">
          <span className="text-sm font-medium">Progress</span>
          <span className="text-sm font-semibold">{progress}%</span>
        </div>
        <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden">
          <div
            className={`h-full ${progressBarColors[config.color]} transition-all duration-500`}
            style={{ width: `${Math.min(progress, 100)}%` }}
          />
        </div>
      </div>

      {/* Statistics */}
      <div className="grid grid-cols-3 gap-4 text-sm">
        <div className="bg-white bg-opacity-50 p-2 rounded">
          <p className="text-xs opacity-75">Elapsed</p>
          <p className="font-semibold">{formatElapsed()}</p>
        </div>
        <div className="bg-white bg-opacity-50 p-2 rounded">
          <p className="text-xs opacity-75">Remaining</p>
          <p className="font-semibold text-sm">{estimatedRemaining()}</p>
        </div>
        <div className="bg-white bg-opacity-50 p-2 rounded">
          <p className="text-xs opacity-75">Status</p>
          <p className="font-semibold">{stage.charAt(0).toUpperCase() + stage.slice(1)}</p>
        </div>
      </div>

      {/* Stage indicators */}
      <div className="mt-4 flex gap-2 text-xs">
        {(['validating', 'executing', 'processing'] as const).map((s) => (
          <div
            key={s}
            className={`px-2 py-1 rounded flex items-center gap-1 ${
              stage === s
                ? 'bg-white font-semibold'
                : ['validating', 'executing', 'processing'].indexOf(stage) >
                    ['validating', 'executing', 'processing'].indexOf(s)
                  ? 'opacity-50 line-through'
                  : 'opacity-40'
            }`}
          >
            <span>{s === 'validating' ? '🔍' : s === 'executing' ? '⚙️' : '📊'}</span>
            {s}
          </div>
        ))}
      </div>
    </div>
  )
}

/**
 * Animated loading skeleton for while execution is loading
 */
export function ExecutionSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="h-32 bg-gray-200 rounded-lg"></div>
      <div className="h-4 bg-gray-200 rounded"></div>
      <div className="h-4 bg-gray-200 rounded w-5/6"></div>
    </div>
  )
}

/**
 * Mini progress indicator (for sidebars, headers, etc.)
 */
export function MiniExecutionProgress({
  isExecuting,
  stage,
  progress,
}: {
  isExecuting: boolean
  stage: ExecutionStage
  progress: number
}) {
  const config = STAGE_CONFIG[stage]

  if (!isExecuting) return null

  return (
    <div className="inline-flex items-center gap-2 px-3 py-1 bg-blue-50 border border-blue-200 rounded-full text-xs">
      <span className="text-sm">{config.icon}</span>
      <span className="font-medium text-blue-700">{progress}%</span>
      <div className="w-20 h-1.5 bg-blue-200 rounded-full overflow-hidden">
        <div
          className="h-full bg-blue-600 transition-all"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  )
}
