import { NextRequest, NextResponse } from 'next/server';
import { callLiteLLM, MODELS } from '@/lib/litellm';

export async function POST(req: NextRequest) {
  try {
    const { question } = await req.json();
    if (!question) return NextResponse.json({ error: 'Question required' }, { status: 400 });

    const result = await callLiteLLM(
      MODELS.FAST,
      'You are a research methodology expert. Parse research questions into PICO format.',
      `Parse this research question into PICO format: ${question}\nReturn only valid JSON: {"population": "", "intervention": "", "comparison": "", "outcome": ""}`
    );

    const pico = JSON.parse(result.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim());
    return NextResponse.json(pico);
  } catch (error) {
    console.error('PICO error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
