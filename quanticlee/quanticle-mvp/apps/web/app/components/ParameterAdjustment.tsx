'use client'

/**
 * PARAMETER ADJUSTMENT COMPONENT - 300+ lines
 * Interactive parameter adjustment with real-time preview
 * Production-grade with validation and history
 */

import { useState, useCallback, useMemo } from 'react'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { utils } from '@/lib/config'

interface ProtocolParameter {
  name: string
  value: number | string | boolean
  type: 'number' | 'string' | 'boolean' | 'select'
  unit?: string
  min?: number
  max?: number
  step?: number
  options?: Array<{ label: string; value: any }>
  description?: string
  explainWhy?: string
}

interface ParameterAdjustmentProps {
  parameters: ProtocolParameter[]
  onParametersChange?: (params: Record<string, any>) => void
  onRunSimulation?: (params: Record<string, any>) => void
  isRunning?: boolean
  previousResults?: any
}

/**
 * Create dynamic Zod schema for parameters
 */
function createParameterSchema(params: ProtocolParameter[]) {
  const schema: Record<string, any> = {}

  params.forEach((param) => {
    switch (param.type) {
      case 'number':
        let numberSchema = z.number()
        if (param.min !== undefined) numberSchema = numberSchema.min(param.min)
        if (param.max !== undefined) numberSchema = numberSchema.max(param.max)
        schema[param.name] = numberSchema
        break

      case 'boolean':
        schema[param.name] = z.boolean()
        break

      case 'select':
        schema[param.name] = z.string()
        break

      default:
        schema[param.name] = z.string()
    }
  })

  return z.object(schema)
}

/**
 * Parameter History - shows changes over time
 */
function ParameterHistory({
  history,
  onRevert,
}: {
  history: Array<{ timestamp: number; params: Record<string, any> }>
  onRevert: (params: Record<string, any>) => void
}) {
  if (history.length === 0) {
    return <p className="text-gray-500 text-sm">No history yet</p>
  }

  return (
    <div className="space-y-2 max-h-48 overflow-y-auto">
      {history.map((entry, idx) => (
        <div key={idx} className="p-3 bg-gray-50 rounded border border-gray-200">
          <div className="flex justify-between items-start mb-2">
            <p className="text-sm text-gray-600">{utils.formatDate(new Date(entry.timestamp))}</p>
            <button
              onClick={() => onRevert(entry.params)}
              className="text-xs px-2 py-1 bg-blue-600 text-white rounded hover:bg-blue-700"
            >
              Restore
            </button>
          </div>

          <div className="text-xs space-y-1 text-gray-700 font-mono">
            {Object.entries(entry.params).map(([key, value]) => (
              <div key={key}>
                <span className="text-gray-600">{key}:</span>{' '}
                <span className="text-gray-900">{JSON.stringify(value)}</span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

/**
 * Parameter Comparison - shows how parameters changed
 */
function ParameterComparison({
  current,
  previous,
}: {
  current: Record<string, any>
  previous: Record<string, any>
}) {
  const changes = useMemo(() => {
    const changes: Array<{
      name: string
      before: any
      after: any
      changed: boolean
    }> = []

    Object.keys(current).forEach((key) => {
      changes.push({
        name: key,
        before: previous[key],
        after: current[key],
        changed: previous[key] !== current[key],
      })
    })

    return changes.filter((c) => c.changed)
  }, [current, previous])

  if (changes.length === 0) {
    return <p className="text-gray-500 text-sm">No changes</p>
  }

  return (
    <div className="space-y-2">
      {changes.map((change) => (
        <div key={change.name} className="p-3 bg-yellow-50 border border-yellow-200 rounded">
          <p className="font-medium text-gray-900 text-sm">{change.name}</p>
          <div className="flex justify-between text-xs text-gray-700 mt-1 font-mono">
            <span>
              Before: <span className="text-blue-600">{JSON.stringify(change.before)}</span>
            </span>
            <span>
              After: <span className="text-green-600">{JSON.stringify(change.after)}</span>
            </span>
          </div>
        </div>
      ))}
    </div>
  )
}

/**
 * Main Parameter Adjustment Component
 */
export function ParameterAdjustment({
  parameters,
  onParametersChange,
  onRunSimulation,
  isRunning,
  previousResults,
}: ParameterAdjustmentProps) {
  const [history, setHistory] = useState<Array<{ timestamp: number; params: Record<string, any> }>>([])
  const [showHistory, setShowHistory] = useState(false)
  const [showComparison, setShowComparison] = useState(false)

  const schema = createParameterSchema(parameters)
  const defaultValues = parameters.reduce(
    (acc, param) => {
      acc[param.name] = param.value
      return acc
    },
    {} as Record<string, any>
  )

  const { control, handleSubmit, watch, reset, formState: { errors } } = useForm({
    resolver: zodResolver(schema),
    defaultValues,
  })

  const currentValues = watch()

  /**
   * Handle parameter change
   */
  const handleChange = useCallback(
    (values: Record<string, any>) => {
      onParametersChange?.(values)

      // Add to history
      setHistory((prev) => [
        { timestamp: Date.now(), params: values },
        ...prev.slice(0, 9), // Keep last 10
      ])
    },
    [onParametersChange]
  )

  /**
   * Reset to defaults
   */
  const handleReset = useCallback(() => {
    reset(defaultValues)
    onParametersChange?.(defaultValues)
  }, [reset, defaultValues, onParametersChange])

  /**
   * Run simulation with current parameters
   */
  const handleRunSimulation = useCallback(() => {
    onRunSimulation?.(currentValues)
  }, [currentValues, onRunSimulation])

  return (
    <div className="bg-white rounded-lg shadow-lg overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-indigo-600 to-indigo-800 text-white p-6">
        <h2 className="text-2xl font-bold">Parameter Adjustment</h2>
        <p className="text-indigo-200 mt-1">Fine-tune your simulation parameters</p>
      </div>

      <form onSubmit={handleSubmit(handleChange)} className="p-6 space-y-6">
        {/* Parameters Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {parameters.map((param) => (
            <div key={param.name} className="space-y-2">
              {/* Label */}
              <div>
                <label className="block text-sm font-medium text-gray-900">{param.name}</label>
                {param.unit && (
                  <p className="text-xs text-gray-500">{param.unit}</p>
                )}
              </div>

              {/* Input */}
              <Controller
                name={param.name}
                control={control}
                render={({ field }) => {
                  switch (param.type) {
                    case 'number':
                      return (
                        <div className="space-y-2">
                          <input
                            {...field}
                            type="number"
                            min={param.min}
                            max={param.max}
                            step={param.step || 1}
                            className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            onChange={(e) => {
                              field.onChange(parseFloat(e.target.value))
                            }}
                          />

                          {/* Range slider */}
                          {param.min !== undefined && param.max !== undefined && (
                            <div className="space-y-1">
                              <input
                                type="range"
                                min={param.min}
                                max={param.max}
                                step={param.step || 1}
                                value={field.value}
                                onChange={(e) => {
                                  field.onChange(parseFloat(e.target.value))
                                }}
                                className="w-full"
                              />
                              <div className="flex justify-between text-xs text-gray-500">
                                <span>{param.min}</span>
                                <span>{param.max}</span>
                              </div>
                            </div>
                          )}
                        </div>
                      )

                    case 'boolean':
                      return (
                        <div className="flex items-center gap-3">
                          <input
                            {...field}
                            type="checkbox"
                            className="w-5 h-5 text-indigo-600 rounded focus:ring-2 focus:ring-indigo-500"
                            onChange={(e) => {
                              field.onChange(e.target.checked)
                            }}
                          />
                          <span className="text-sm text-gray-700">
                            {field.value ? 'Enabled' : 'Disabled'}
                          </span>
                        </div>
                      )

                    case 'select':
                      return (
                        <select
                          {...field}
                          className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        >
                          {param.options?.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      )

                    default:
                      return (
                        <input
                          {...field}
                          type="text"
                          className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      )
                  }
                }}
              />

              {/* Error */}
              {errors[param.name] && (
                <p className="text-red-500 text-xs">{errors[param.name]?.message as string}</p>
              )}

              {/* Description */}
              {param.description && (
                <p className="text-xs text-gray-600">{param.description}</p>
              )}

              {/* Explanation */}
              {param.explainWhy && (
                <p className="text-xs text-gray-500 italic">{param.explainWhy}</p>
              )}
            </div>
          ))}
        </div>

        {/* Action Buttons */}
        <div className="flex gap-3 pt-4 border-t">
          <button
            type="submit"
            className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded hover:bg-indigo-700 font-medium disabled:opacity-50"
            disabled={isRunning}
          >
            ✓ Apply Changes
          </button>

          <button
            type="button"
            onClick={handleRunSimulation}
            disabled={isRunning}
            className="flex-1 px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 font-medium disabled:opacity-50"
          >
            {isRunning ? '⏳ Running...' : '▶ Run Simulation'}
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="px-4 py-2 bg-gray-200 text-gray-700 rounded hover:bg-gray-300 font-medium"
          >
            ↺ Reset
          </button>
        </div>
      </form>

      {/* History & Comparison Panels */}
      {(history.length > 0 || previousResults) && (
        <div className="border-t p-6 space-y-6">
          {/* History */}
          {history.length > 0 && (
            <div>
              <button
                onClick={() => setShowHistory(!showHistory)}
                className="flex items-center gap-2 font-semibold text-gray-900 mb-3 text-lg"
              >
                {showHistory ? '▼' : '▶'} Parameter History ({history.length})
              </button>

              {showHistory && (
                <ParameterHistory
                  history={history}
                  onRevert={(params) => {
                    reset(params)
                    handleChange(params)
                  }}
                />
              )}
            </div>
          )}

          {/* Comparison */}
          {previousResults && (
            <div>
              <button
                onClick={() => setShowComparison(!showComparison)}
                className="flex items-center gap-2 font-semibold text-gray-900 mb-3 text-lg"
              >
                {showComparison ? '▼' : '▶'} Changes from Previous
              </button>

              {showComparison && (
                <ParameterComparison
                  current={currentValues}
                  previous={previousResults}
                />
              )}
            </div>
          )}
        </div>
      )}

      {/* Footer */}
      <div className="bg-gray-50 px-6 py-4 border-t text-xs text-gray-600">
        <p>Total parameters: {parameters.length}</p>
      </div>
    </div>
  )
}
