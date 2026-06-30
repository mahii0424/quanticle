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
      .select('tier, gap_searches_this_month, gap_reset_date')
      .eq('id', user.id)
      .single();

    if (!profile) return NextResponse.json({ error: 'Profile not found' }, { status: 404 });

    const now = new Date();
    const resetDate = profile.gap_reset_date ? new Date(profile.gap_reset_date) : null;
    let currentCount = profile.gap_searches_this_month || 0;
    
    if (!resetDate || resetDate.getMonth() !== now.getMonth() || resetDate.getFullYear() !== now.getFullYear()) {
      currentCount = 0;
      await supabase.from('profiles').update({
        gap_searches_this_month: 0,
        gap_reset_date: now.toISOString().split('T')[0],
      }).eq('id', user.id);
    }

    if (profile.tier === 'private' && currentCount >= 3) {
      return NextResponse.json({ paywall: true }, { status: 403 });
    }

    await supabase.from('profiles').update({
      gap_searches_this_month: currentCount + 1,
    }).eq('id', user.id);

    const { domain, existing } = await req.json();

    const result = await callLiteLLM(
      MODELS.FAST,
      'You are a research gap analyst specializing in helping student researchers find novel, publishable research questions.',
      `Research domain: ${domain}\nExisting approaches: ${existing || 'None specified'}\n\nIdentify 5 specific, novel research questions. For each, return JSON with keys: question, gap_explanation, pubmed_search_string. Respond only with a valid JSON array.`
    );

    const gaps = JSON.parse(result.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim());

    await supabase.from('gap_sessions').insert({
      user_id: user.id,
      domain,
      gaps_json: gaps,
    });

    return NextResponse.json({ gaps });
  } catch (error) {
    console.error('GAP error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
