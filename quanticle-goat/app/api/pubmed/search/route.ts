import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const term = searchParams.get('term');
    if (!term) return NextResponse.json({ error: 'Term required' }, { status: 400 });

    const apiKey = process.env.PUBMED_API_KEY ? `&api_key=${process.env.PUBMED_API_KEY}` : '';
    
    const searchRes = await fetch(
      `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=${encodeURIComponent(term)}&retmax=20&retmode=json${apiKey}`
    );
    const searchData = await searchRes.json();
    const ids = searchData.esearchresult?.idlist || [];

    if (ids.length === 0) return NextResponse.json({ results: [], count: 0 });

    const fetchRes = await fetch(
      `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=${ids.join(',')}&retmode=xml${apiKey}`
    );
    const xmlText = await fetchRes.text();

    const results = ids.map((id: string, index: number) => {
      const titleMatch = xmlText.match(/<ArticleTitle>([^<]*)<\/ArticleTitle>/g);
      const abstractMatch = xmlText.match(/<AbstractText>([^<]*)<\/AbstractText>/g);
      
      return {
        pmid: id,
        title: titleMatch?.[index]?.replace(/<[^>]*>/g, '') || 'Unknown Title',
        abstract: abstractMatch?.[index]?.replace(/<[^>]*>/g, '') || '',
      };
    });

    return NextResponse.json({ results, count: searchData.esearchresult?.count || 0 });
  } catch (error) {
    console.error('PubMed search error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
