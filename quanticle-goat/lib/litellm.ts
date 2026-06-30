export async function callLiteLLM(
  model: string,
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  // Route to the correct provider based on model prefix
  if (model.startsWith('groq/')) {
    return callGroq(model.replace('groq/', ''), systemPrompt, userPrompt);
  } else if (model.startsWith('openrouter/')) {
    return callOpenRouter(model.replace('openrouter/', ''), systemPrompt, userPrompt);
  } else if (model.startsWith('siliconflow/')) {
    return callSiliconFlow(model.replace('siliconflow/', ''), systemPrompt, userPrompt);
  }
  
  throw new Error(`Unknown provider for model: ${model}`);
}

async function callGroq(
  model: string,
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${process.env.GROQ_API_KEY}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.7,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Groq API error: ${response.status} - ${error}`);
  }

  const data = await response.json();
  return data.choices[0]?.message?.content || '';
}

async function callOpenRouter(
  model: string,
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${process.env.OPENROUTER_API_KEY}`,
      'HTTP-Referer': 'https://quanticle.app',
      'X-Title': 'Quanticle',
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.7,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`OpenRouter API error: ${response.status} - ${error}`);
  }

  const data = await response.json();
  return data.choices[0]?.message?.content || '';
}

async function callSiliconFlow(
  model: string,
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  const response = await fetch('https://api.siliconflow.cn/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${process.env.SILICONFLOW_API_KEY}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.7,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`SiliconFlow API error: ${response.status} - ${error}`);
  }

  const data = await response.json();
  return data.choices[0]?.message?.content || '';
}

export const MODELS = {
  FAST: 'groq/llama3-70b-8192',
  PROTOCOL: 'siliconflow/Qwen/Qwen2.5-72B-Instruct',
  SUMMARY: 'openrouter/google/gemini-flash-1.5',
} as const;
