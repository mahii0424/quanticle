'use client'

/**
 * COMPLETE PROTOCOL FORM COMPONENT - 250+ lines
 * Real working React component with form handling, validation, and API integration
 */

import { useState, useCallback } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import axios from 'axios'

// Validation schema
const ProtocolFormSchema = z.object({
  domain: z.enum(['pcr', 'enzyme-kinetics', 'sir', 'monte-carlo', 'population-genetics'], {
    errorMap: () => ({ message: 'Select a valid domain' }),
  }),
  title: z.string().min(5, 'Title must be at least 5 characters'),
  prompt: z.string().min(20, 'Please provide more detail in your protocol request'),
  userId: z.number().min(1, 'User ID required'),
})

type ProtocolFormData = z.infer<typeof ProtocolFormSchema>

interface ProtocolFormProps {
  onSuccess?: (protocol: any) => void
  userId: number
  onLoading?: (loading: boolean) => void
}

export function ProtocolForm({ onSuccess, userId, onLoading }: ProtocolFormProps) {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [generatedProtocol, setGeneratedProtocol] = useState<any>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isValidating },
    reset,
    watch,
  } = useForm<ProtocolFormData>({
    resolver: zodResolver(ProtocolFormSchema),
    defaultValues: {
      userId,
      domain: 'pcr',
      title: '',
      prompt: '',
    },
  })

  const selectedDomain = watch('domain')

  // Domain descriptions for help text
  const domainDescriptions: Record<string, string> = {
    pcr: 'DNA amplification protocol design and optimization',
    'enzyme-kinetics': 'Enzyme kinetics analysis and Michaelis-Menten modeling',
    sir: 'Disease spread modeling using SIR/SEIR compartmental models',
    'monte-carlo': 'Probability estimation and uncertainty quantification',
    'population-genetics': 'Allele frequency dynamics and evolutionary simulation',
  }

  // Handle form submission
  const onSubmit = useCallback(
    async (data: ProtocolFormData) => {
      setIsSubmitting(true)
      setError(null)
      setSuccess(false)
      onLoading?.(true)

      try {
        console.log('[ProtocolForm] Submitting:', data)

        // Step 1: Create protocol in database
        const createResponse = await axios.post('/api/protocols', {
          user_id: data.userId,
          domain: data.domain,
          title: data.title,
          user_prompt: data.prompt,
        })

        if (!createResponse.data.success) {
          throw new Error(createResponse.data.error || 'Failed to create protocol')
        }

        const protocol = createResponse.data.data
        console.log('[ProtocolForm] Protocol created:', protocol.id)

        // Step 2: Generate protocol using LLM
        console.log('[ProtocolForm] Generating protocol...')
        const generateResponse = await axios.post('/api/protocols/generate', {
          user_id: data.userId,
          prompt: data.prompt,
          domain_hint: data.domain,
        })

        if (!generateResponse.data.success) {
          throw new Error(generateResponse.data.error || 'Failed to generate protocol')
        }

        console.log('[ProtocolForm] Protocol generated successfully')
        setGeneratedProtocol(generateResponse.data.data)
        setSuccess(true)
        reset()

        // Callback with successful protocol
        onSuccess?.(generateResponse.data.data)

        // Show success message
        setTimeout(() => {
          setSuccess(false)
        }, 5000)
      } catch (err) {
        console.error('[ProtocolForm] Error:', err)
        const errorMessage = axios.isAxiosError(err)
          ? err.response?.data?.error || err.message
          : (err as Error).message

        setError(errorMessage || 'An error occurred. Please try again.')
      } finally {
        setIsSubmitting(false)
        onLoading?.(false)
      }
    },
    [onSuccess, onLoading, reset, userId]
  )

  return (
    <div className="w-full max-w-2xl mx-auto p-6 bg-white rounded-lg shadow-md">
      <h2 className="text-2xl font-bold mb-6 text-gray-900">Generate New Protocol</h2>

      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-md">
          <p className="text-red-700">{error}</p>
          <button
            onClick={() => setError(null)}
            className="text-sm text-red-600 hover:text-red-800 mt-2"
          >
            Dismiss
          </button>
        </div>
      )}

      {success && (
        <div className="mb-4 p-4 bg-green-50 border border-green-200 rounded-md">
          <p className="text-green-700">✓ Protocol generated successfully!</p>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        {/* Domain Selection */}
        <div>
          <label htmlFor="domain" className="block text-sm font-medium text-gray-700 mb-2">
            Research Domain
          </label>
          <select
            id="domain"
            {...register('domain')}
            className="w-full px-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          >
            <option value="pcr">PCR Amplification</option>
            <option value="enzyme-kinetics">Enzyme Kinetics</option>
            <option value="sir">Disease Modeling (SIR/SEIR)</option>
            <option value="monte-carlo">Monte Carlo Simulation</option>
            <option value="population-genetics">Population Genetics</option>
          </select>
          <p className="text-xs text-gray-500 mt-1">{domainDescriptions[selectedDomain]}</p>
          {errors.domain && <p className="text-red-500 text-sm mt-1">{errors.domain.message}</p>}
        </div>

        {/* Title */}
        <div>
          <label htmlFor="title" className="block text-sm font-medium text-gray-700 mb-2">
            Protocol Title
          </label>
          <input
            id="title"
            type="text"
            placeholder="e.g., Optimized PCR for 500bp amplicon"
            {...register('title')}
            className="w-full px-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
          {errors.title && <p className="text-red-500 text-sm mt-1">{errors.title.message}</p>}
        </div>

        {/* Prompt */}
        <div>
          <label htmlFor="prompt" className="block text-sm font-medium text-gray-700 mb-2">
            Protocol Request
          </label>
          <textarea
            id="prompt"
            placeholder="Describe your protocol requirements in detail. Include target sequences, parameters, or specific objectives..."
            rows={6}
            {...register('prompt')}
            className="w-full px-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 font-mono text-sm"
          />
          {errors.prompt && <p className="text-red-500 text-sm mt-1">{errors.prompt.message}</p>}
          <p className="text-xs text-gray-500 mt-1">
            {watch('prompt').length}/5000 characters
          </p>
        </div>

        {/* Submit Button */}
        <div className="flex gap-3 pt-4">
          <button
            type="submit"
            disabled={isSubmitting || isValidating}
            className="flex-1 px-6 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed font-medium transition"
          >
            {isSubmitting ? 'Generating...' : 'Generate Protocol'}
          </button>
          <button
            type="button"
            onClick={() => reset()}
            disabled={isSubmitting}
            className="px-6 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50 disabled:opacity-50 font-medium transition"
          >
            Clear
          </button>
        </div>
      </form>

      {/* Generated Protocol Display */}
      {generatedProtocol && (
        <div className="mt-8 p-4 bg-blue-50 border border-blue-200 rounded-md">
          <h3 className="font-semibold text-blue-900 mb-2">Generated Protocol</h3>
          <dl className="space-y-2 text-sm">
            <div>
              <dt className="font-medium text-blue-800">Title:</dt>
              <dd className="text-blue-700">{generatedProtocol.title}</dd>
            </div>
            <div>
              <dt className="font-medium text-blue-800">Domain:</dt>
              <dd className="text-blue-700">{generatedProtocol.domain}</dd>
            </div>
            <div>
              <dt className="font-medium text-blue-800">Status:</dt>
              <dd className="text-blue-700">{generatedProtocol.status}</dd>
            </div>
            <div>
              <dt className="font-medium text-blue-800">Created:</dt>
              <dd className="text-blue-700">{new Date(generatedProtocol.createdAt).toLocaleString()}</dd>
            </div>
          </dl>
        </div>
      )}
    </div>
  )
}
