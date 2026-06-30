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

    const { doi, paper_id } = await req.json();
    if (!doi) return NextResponse.json({ error: 'DOI required' }, { status: 400 });

    let title = '', authors = '', year = '', abstract = '';
    try {
      const crossrefRes = await fetch(`https://api.crossref.org/works/${doi}`);
      const crossrefData = await crossrefRes.json();
      const work = crossrefData.message;
      title = work.title?.[0] || '';
      authors = work.author?.map((a: { given?: string; family?: string }) => `${a.given || ''} ${a.family || ''}`).join(', ') || '';
      year = work.published?.['date-parts']?.[0]?.[0]?.toString() || '';
      abstract = work.abstract?.replace(/<[^>]*>/g, '') || '';
    } catch (e) {
      console.error('Crossref fetch error:', e);
    }

    const result = await callLiteLLM(
      MODELS.SUMMARY,
      'You are a research analyst creating structured paper summaries for student researchers.',
      `Summarize this research paper into a structured matrix.\n\nPaper: ${title} by ${authors} (${year}).\nAbstract: ${abstract}\n\nReturn only valid JSON: {"background": "", "objectives": "", "methods": "", "key_results": "", "limitations": "", "conclusions": ""}`
    );

    const summary = JSON.parse(result.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim());

    if (paper_id) {
      await supabase.from('papers').update({ summary_json: summary }).eq('id', paper_id);
    }

    return NextResponse.json(summary);
  } catch (error) {
    console.error('Summarize error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
