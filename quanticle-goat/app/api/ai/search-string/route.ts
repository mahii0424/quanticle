import { NextRequest, NextResponse } from 'next/server';
import { callLiteLLM, MODELS } from '@/lib/litellm';

export async function POST(req: NextRequest) {
  try {
    const { pico_json } = await req.json();
    if (!pico_json) return NextResponse.json({ error: 'PICO data required' }, { status: 400 });

    const result = await callLiteLLM(
      MODELS.FAST,
      'You are a biomedical librarian expert in constructing database search strings.',
      `Generate database search strings for this PICO: ${JSON.stringify(pico_json)}\nReturn only valid JSON: {"pubmed_string": "...", "scopus_string": "..."}`
    );

    const { pubmed_string, scopus_string } = JSON.parse(result.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim());

    let pubmed_count = '0';
    let pubmed_ids: string[] = [];
    try {
      const apiKey = process.env.PUBMED_API_KEY ? `&api_key=${process.env.PUBMED_API_KEY}` : '';
      const pubmedRes = await fetch(
        `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=${encodeURIComponent(pubmed_string)}&retmax=20&retmode=json${apiKey}`
      );
      const pubmedData = await pubmedRes.json();
      pubmed_count = pubmedData.esearchresult?.count || '0';
      pubmed_ids = pubmedData.esearchresult?.idlist || [];
    } catch (e) {
      console.error('PubMed fetch error:', e);
    }

    let scopus_count = 0;
    try {
      const scopusRes = await fetch(
        `https://api.elsevier.com/content/search/scopus?query=${encodeURIComponent(scopus_string)}&count=20`,
        { headers: { 'X-ELS-APIKey': process.env.SCOPUS_API_KEY || '' } }
      );
      const scopusData = await scopusRes.json();
      scopus_count = parseInt(scopusData['search-results']?.['opensearch:totalResults'] || '0');
    } catch (e) {
      console.error('Scopus fetch error:', e);
    }

    return NextResponse.json({
      pubmed_string,
      scopus_string,
      pubmed_count,
      scopus_count,
      pubmed_ids,
    });
  } catch (error) {
    console.error('Search string error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
