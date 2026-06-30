/**
 * Stage 4: LLM Call
 * Sends prompt to language model via LiteLLM
 * Uses Ollama (local) by default, supports other providers
 */

import axios from 'axios'

interface LLMResponse {
  model: string
  created_at: string
  message: {
    role: string
    content: string
  }
  done: boolean
}

/**
 * Call LLM with prompt
 * Uses OpenAI-compatible endpoint (Ollama or LiteLLM proxy)
 */
export async function callLLM(
  systemPrompt: string,
  userPrompt: string,
  options: {
    model?: string
    temperature?: number
    maxTokens?: number
    baseUrl?: string
  } = {}
): Promise<string> {
  const model = options.model || process.env.LITELLM_MODEL || 'local/ollama-qwen2.5-coder:7b'
  const baseUrl =
    options.baseUrl ||
    process.env.LITELLM_BASE_URL ||
    'http://localhost:11434/v1'
  const temperature = options.temperature ?? 0.2
  const maxTokens = options.maxTokens ?? 4000

  try {
    // Call LLM endpoint (OpenAI compatible format)
    const response = await axios.post(
      `${baseUrl}/chat/completions`,
      {
        model: model.replace('local/ollama-', ''), // Remove prefix for Ollama
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature,
        max_tokens: maxTokens,
        response_format: { type: 'json_object' }, // Force JSON output
      },
      {
        timeout: 120000, // 2 minute timeout
      }
    )

    const content = response.data.choices[0].message.content

    if (!content) {
      throw new Error('Empty response from LLM')
    }

    return content
  } catch (error) {
    if (axios.isAxiosError(error)) {
      throw new Error(
        `LLM call failed: ${error.message} (${error.response?.status})`
      )
    }
    throw error
  }
}

/**
 * Attempt JSON repair if LLM returns malformed JSON
 * Simple approach: try to extract JSON from response
 */
export function attemptJsonRepair(text: string): string {
  // Try to find JSON object in response
  const jsonMatch = text.match(/\{[\s\S]*\}/)
  if (jsonMatch) {
    return jsonMatch[0]
  }

  // If no JSON found, try to parse as-is
  return text
}

/**
 * Parse LLM response into protocol object
 */
export function parseLLMResponse(responseText: string): unknown {
  try {
    // Try direct parse
    return JSON.parse(responseText)
  } catch (error) {
    // Try repair
    const repaired = attemptJsonRepair(responseText)
    try {
      return JSON.parse(repaired)
    } catch (innerError) {
      throw new Error(
        `Failed to parse LLM response as JSON: ${responseText.substring(0, 200)}`
      )
    }
  }
}
