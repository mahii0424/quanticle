import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase-server';
import { callLiteLLM, MODELS } from '@/lib/litellm';

export async function POST(req: NextRequest) {
  try {
    const supabase = await createServerSupabase();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { data: profile } = await supabase
      .from('profiles')
      .select('tier')
      .eq('id', user.id)
      .single();

    if (!profile || profile.tier === 'private') {
      return NextResponse.json({ error: 'Personal tier or higher required' }, { status: 403 });
    }

    const { type, inputs } = await req.json();

    const markdown = await callLiteLLM(
      MODELS.PROTOCOL,
      'You are an expert laboratory scientist generating detailed, reproducible protocols for student researchers.',
      `Generate a detailed ${type} laboratory protocol.\n\nExperiment parameters:\n${JSON.stringify(inputs, null, 2)}\n\nProvide:\n1. Numbered step-by-step procedure\n2. Complete materials list with quantities\n3. Expected results\n4. Troubleshooting guide\n\nAfter each protocol parameter, add 'Explain why: [scientific rationale]'.\nFor any PCR Tm calculations, apply the SantaLucia 1998 nearest-neighbor thermodynamic method.\n\nFormat as clean markdown.`
    );

    const { data: protocol } = await supabase.from('protocols').insert({
      user_id: user.id,
      type,
      inputs,
      output_markdown: markdown,
    }).select().single();

    return NextResponse.json({ id: protocol?.id, markdown });
  } catch (error) {
    console.error('Protocol error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
