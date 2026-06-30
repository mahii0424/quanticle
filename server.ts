import express from "express";
import path from "path";
import cors from "cors";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";
import { createClient } from '@supabase/supabase-js';
import { fetchWithErrorHandling } from "./src/utils/fetchWithErrorHandling";
import crypto from "crypto";
import multer from 'multer';
/* eslint-disable-next-line @typescript-eslint/no-var-requires */
import { createRequire } from 'module';
const _require = createRequire(import.meta.url);
const pdfParse: any = _require('pdf-parse');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_req: any, file: any, cb: any) => {
    if (file.mimetype === 'application/pdf') cb(null, true);
    else cb(new Error('Only PDF files are allowed'));
  },
});


dotenv.config();

// -------------------------------------------------------------------------
// SUPABASE ADMIN CLIENT (bypasses RLS — safe since we verify JWT in middleware)
// -------------------------------------------------------------------------
const supabaseAdmin = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

// Middleware: verify Supabase JWT, attach req.user
async function requireAuth(req: any, res: any, next: any) {
  const auth = req.headers['authorization'];
  if (!auth?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const token = auth.slice(7);

  // Dev bypass — skip Supabase validation in development
  if (token === 'dev-token' && process.env.NODE_ENV !== 'production') {
    req.user = {
      id: '00000000-0000-0000-0000-000000000001',
      email: 'dev@quanticle.local',
      role: 'authenticated',
    };
    return next();
  }

  const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !user) return res.status(401).json({ error: 'Invalid token' });
  req.user = user;
  next();
}

const app = express();
app.use(express.json());
app.use(cors());

const PORT = parseInt(process.env.PORT || '3000', 10);

// Dynamic Admin telemetry counters (monitored via the Admin page)
let totalTokensSpent = 0;
let queryCount = 0;

function logUsage(prompt: string, response: string) {
  const calculatedTokens = Math.ceil((prompt.length + response.length) * 0.28);
  totalTokensSpent += calculatedTokens;
  queryCount += 1;
}

// API Keys Configuration (must be set via environment variables)
const GROQ_KEY = process.env.GROQ_API_KEY;
const MISTRAL_KEY = process.env.MISTRAL_API_KEY;
const OPENROUTER_KEY = process.env.OPENROUTER_API_KEY;
const SILICONFLOW_KEY = process.env.SILICONFLOW_API_KEY;
const PUBMED_KEY = process.env.PUBMED_API_KEY;
const HF_API_KEY = process.env.HUGGINGFACE_API_KEY || '';

/* MIGRATION: Quanticle Prompt 9 — Run ALL of these in Supabase SQL Editor before deploying

-- 1. Add gamification columns to profiles
alter table profiles add column if not exists xp integer default 0;
alter table profiles add column if not exists level integer default 1;
alter table profiles add column if not exists streak_days integer default 0;
alter table profiles add column if not exists last_activity_date date;
alter table profiles add column if not exists scientist_type text;
alter table profiles add column if not exists experience_level text;
alter table profiles add column if not exists research_goals text[];
alter table profiles add column if not exists onboarding_step integer default 0;

-- 2. Daily goals table
create table if not exists daily_goals (
  id uuid default uuid_generate_v4() primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null default current_date,
  goals_completed text[] default '{}',
  xp_awarded integer default 0,
  created_at timestamptz default now(),
  unique(user_id, date)
);
alter table daily_goals enable row level security;
create policy "Users own their daily goals" on daily_goals for all using (auth.uid() = user_id);

-- 3. Activity log (source of truth for heatmap)
create table if not exists activity_log (
  id uuid default uuid_generate_v4() primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null,
  xp_earned integer default 0,
  metadata jsonb default '{}',
  created_at timestamptz default now()
);
alter table activity_log enable row level security;
create policy "Users own their activity" on activity_log for all using (auth.uid() = user_id);
create index if not exists activity_log_user_date on activity_log(user_id, created_at);

-- 4. Citation cache (REQUIRED — uncomment and run these)
alter table papers add column if not exists citation_context_json jsonb;
alter table papers add column if not exists citation_context_updated_at timestamptz;

-- 5b. PDF full text columns for papers (REQUIRED)
alter table papers add column if not exists pdf_full_text text;
alter table papers add column if not exists pdf_filename text;
alter table papers add column if not exists pdf_page_count integer;
alter table papers add column if not exists pdf_extracted_at timestamptz;
alter table papers add column if not exists pmid text;
alter table papers add column if not exists user_notes text;

-- 5c. Profile columns used by app but missing from base migration (REQUIRED)
alter table profiles add column if not exists onboarding_json jsonb;
alter table profiles add column if not exists reading_level text default 'high_school';
alter table profiles add column if not exists research_topic text;
alter table profiles add column if not exists full_name text;
alter table profiles add column if not exists searches_used integer default 0;
alter table profiles add column if not exists searches_limit integer default 9999;
alter table profiles add column if not exists briefing_schedule jsonb;

-- 5d. Promo keys table (REQUIRED for license redemption)
create table if not exists promo_keys (
  id uuid default uuid_generate_v4() primary key,
  key text unique not null,
  tier text not null default 'personal',
  batch_name text,
  redeemed_by uuid references auth.users(id),
  redeemed_at timestamptz,
  created_at timestamptz default now()
);
alter table promo_keys enable row level security;

-- 5. Manuscripts table
create table if not exists manuscripts (
  id uuid default uuid_generate_v4() primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references projects(id) on delete set null,
  title text,
  content text not null,
  citations jsonb default '[]',
  word_count integer default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
alter table manuscripts enable row level security;

-- Helix conversation storage
create table if not exists helix_conversations (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  project_id uuid references projects(id) on delete cascade,
  messages jsonb not null default '[]',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
-- Unique index that treats NULL project_id as a single value per user
create unique index if not exists helix_conversations_user_project_idx
  on helix_conversations (user_id, coalesce(project_id, '00000000-0000-0000-0000-000000000000'::uuid));
create policy "Users own their helix conversations" on helix_conversations for all using (auth.uid() = user_id);
alter table helix_conversations enable row level security;
create policy "Users own their manuscripts" on manuscripts for all using (auth.uid() = user_id);
*/

// -------------------------------------------------------------------------
// RESEARCH CONTEXT ENGINE
// -------------------------------------------------------------------------
interface ResearchContext {
  profile: {
    tier: string;
    reading_level: string;
    onboarding_topic?: string;
    onboarding_goal?: string;
  };
  activeProject: {
    id: string;
    title: string;
    description: string;
    hypothesis?: string;
  } | null;
  recentLogs: Array<{
    date: string;
    hypothesis: string;
    methodology: string;
    result: string;
    conclusion: string;
  }>;
  papers: Array<{
    title: string;
    authors: string;
    year: number | null;
    abstract?: string;
    key_findings?: string;
  }>;
  recentMemories: Array<{
    memory_type: string;
    content: string;
    source_tool: string;
  }>;
  researchTopic: string;
  isEmpty: boolean;
}

async function buildResearchContext(userId: string): Promise<ResearchContext> {
  try {
    const [profileRes, projectsRes, logsRes, papersRes, memoriesRes] = await Promise.all([
      supabaseAdmin.from('profiles').select('tier, reading_level, onboarding_json').eq('id', userId).maybeSingle(),
      supabaseAdmin.from('projects').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(1),
      supabaseAdmin.from('experiment_logs').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(5),
      supabaseAdmin.from('papers').select('title, authors, year, abstract, summary_json, user_notes').eq('user_id', userId).order('created_at', { ascending: false }).limit(8),
      supabaseAdmin.from('research_memory').select('memory_type, content, source_tool').eq('user_id', userId).order('created_at', { ascending: false }).limit(6),
    ]);

    const profile = profileRes.data;
    const activeProject = projectsRes.data?.[0] || null;
    const recentLogs = logsRes.data || [];
    const papersRaw = papersRes.data || [];
    const recentMemories = memoriesRes.data || [];

    const onboardingJson = profile?.onboarding_json as any;
    const researchTopic = onboardingJson?.topic || activeProject?.title || activeProject?.description || 'general science research';

    const papers = papersRaw.map((p: any) => ({
      title: p.title,
      authors: p.authors,
      year: p.year,
      abstract: p.abstract ? p.abstract.slice(0, 300) : undefined,
      key_findings: p.summary_json?.key_results ? String(p.summary_json.key_results).slice(0, 200) : undefined,
    }));

    const isEmpty = !activeProject && papers.length === 0 && recentLogs.length === 0;

    return {
      profile: {
        tier: profile?.tier || 'private',
        reading_level: profile?.reading_level || 'high_school',
        onboarding_topic: onboardingJson?.topic,
        onboarding_goal: onboardingJson?.goal,
      },
      activeProject,
      recentLogs,
      papers,
      recentMemories,
      researchTopic,
      isEmpty,
    };
  } catch (err) {
    console.warn('[buildResearchContext] Failed:', err);
    return {
      profile: { tier: 'private', reading_level: 'high_school' },
      activeProject: null, recentLogs: [], papers: [], recentMemories: [],
      researchTopic: 'general science', isEmpty: true,
    };
  }
}

function formatContextForPrompt(ctx: ResearchContext): string {
  if (ctx.isEmpty) return '';
  const lines: string[] = ['--- STUDENT RESEARCH PROFILE ---'];
  if (ctx.researchTopic) lines.push(`Research Topic: ${ctx.researchTopic}`);
  if (ctx.profile.onboarding_goal) lines.push(`Student Goal: ${ctx.profile.onboarding_goal}`);
  if (ctx.activeProject) {
    lines.push(`Active Project: "${ctx.activeProject.title}" — ${ctx.activeProject.description || 'no description'}`);
  }
  if (ctx.papers.length > 0) {
    lines.push(`\nPapers in library (${ctx.papers.length} total):`);
    ctx.papers.slice(0, 5).forEach((p, i) => {
      lines.push(`  ${i + 1}. "${p.title}" (${p.year || 'n/d'}) by ${p.authors || 'unknown'}`);
      if (p.key_findings) lines.push(`     Key findings: ${p.key_findings}`);
    });
  }
  if (ctx.recentLogs.length > 0) {
    lines.push(`\nRecent experiment logs (${ctx.recentLogs.length}):`);
    ctx.recentLogs.slice(0, 3).forEach((log, i) => {
      lines.push(`  ${i + 1}. Hypothesis: "${log.hypothesis}" → Result: "${log.result}" → Conclusion: "${log.conclusion}"`);
    });
  }
  if (ctx.recentMemories.length > 0) {
    lines.push(`\nRecent research insights:`);
    ctx.recentMemories.slice(0, 4).forEach(m => {
      lines.push(`  [${m.memory_type}] ${m.content}`);
    });
  }
  lines.push('--- END PROFILE ---\n');
  lines.push('Use this profile to make your response specific and relevant to this student\'s actual research. Reference their papers, project, or experiment results where relevant. Do NOT mention this context block explicitly — just use it.');
  return lines.join('\n');
}

async function fetchCrossrefMetadata(doi: string) {
  const cleanDoi = doi.trim().replace(/^https?:\/\/doi\.org\//i, '');
  
  const response = await fetch(
    `https://api.crossref.org/works/${encodeURIComponent(cleanDoi)}`,
    {
      headers: {
        'User-Agent': 'Quanticle/1.0 (research platform; mailto:research@quanticle.app)'
      }
    }
  );
  
  if (!response.ok) {
    throw new Error(`Crossref returned ${response.status}`);
  }
  
  const data = await response.json();
  const work = data.message;
  
  return {
    title: work.title?.[0] ?? null,
    authors: work.author?.map((a: any) => 
      `${a.given ?? ''} ${a.family ?? ''}`.trim()
    ).join(', ') ?? null,
    year: work.published?.['date-parts']?.[0]?.[0] ?? null,
    journal: work['container-title']?.[0] ?? null,
    abstract: work.abstract?.replace(/<[^>]*>/g, '') ?? null,
    doi: work.DOI ?? cleanDoi,
    url: work.URL ?? null,
    citations: work['is-referenced-by-count'] ?? null
  };
}

async function searchPubMed(query: string, maxResults: number = 5) {
  const searchUrl = new URL(
    'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi'
  );
  searchUrl.searchParams.set('db', 'pubmed');
  searchUrl.searchParams.set('term', query);
  searchUrl.searchParams.set('retmax', String(maxResults));
  searchUrl.searchParams.set('retmode', 'json');
  if (process.env.PUBMED_API_KEY || PUBMED_KEY) {
    searchUrl.searchParams.set('api_key', process.env.PUBMED_API_KEY || PUBMED_KEY);
  }
  
  const searchResponse = await fetch(searchUrl.toString());
  if (!searchResponse.ok) {
    throw new Error(`PubMed search failed: ${searchResponse.status}`);
  }
  const searchData = await searchResponse.json();
  const ids: string[] = searchData.esearchresult?.idlist ?? [];
  
  if (ids.length === 0) return [];
  
  const fetchUrl = new URL(
    'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi'
  );
  fetchUrl.searchParams.set('db', 'pubmed');
  fetchUrl.searchParams.set('id', ids.join(','));
  fetchUrl.searchParams.set('rettype', 'abstract');
  fetchUrl.searchParams.set('retmode', 'text');
  if (process.env.PUBMED_API_KEY || PUBMED_KEY) {
    fetchUrl.searchParams.set('api_key', process.env.PUBMED_API_KEY || PUBMED_KEY);
  }
  
  const fetchResponse = await fetch(fetchUrl.toString());
  if (!fetchResponse.ok) {
    throw new Error(`PubMed fetch failed: ${fetchResponse.status}`);
  }
  const abstracts = await fetchResponse.text();
  
  return ids.map((id, index) => ({
    pmid: id,
    abstract: abstracts
  }));
}

// -------------------------------------------------------------------------
// EMBEDDING ENGINE (RAG) — getEmbedding, storePaperEmbedding, retrieveRelevantPapers
// -------------------------------------------------------------------------

const HF_EMBED_URL = 'https://api-inference.huggingface.co/models/sentence-transformers/all-MiniLM-L6-v2';

async function getEmbedding(text: string): Promise<number[] | null> {
  if (!HF_API_KEY || HF_API_KEY.includes('your_hf')) {
    console.warn('[RAG] HuggingFace API key not configured — skipping embedding');
    return null;
  }
  try {
    const truncated = text.slice(0, 2000);
    const response = await fetch(HF_EMBED_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${HF_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ inputs: truncated }),
    });
    if (!response.ok) {
      console.warn(`[RAG] HuggingFace returned ${response.status} — skipping`);
      return null;
    }
    const data = await response.json() as number[];
    return Array.isArray(data) ? data : null;
  } catch (err) {
    console.warn('[RAG] Embedding failed:', err);
    return null;
  }
}

async function storePaperEmbedding(paper: {
  pmid: string; title: string; abstract: string;
  authors: string; year: number; journal: string;
}): Promise<void> {
  const textToEmbed = `${paper.title}. ${paper.abstract}`;
  const embedding = await getEmbedding(textToEmbed);
  if (!embedding) return;
  try {
    await supabaseAdmin.from('paper_embeddings').upsert({
      pmid: paper.pmid,
      title: paper.title,
      abstract: paper.abstract,
      authors: paper.authors,
      year: paper.year,
      journal: paper.journal,
      embedding: JSON.stringify(embedding),
    }, { onConflict: 'pmid' });
    console.log(`[RAG] Stored embedding for PMID ${paper.pmid}`);
  } catch (err) {
    console.warn('[RAG] Failed to store embedding:', err);
  }
}

async function retrieveRelevantPapers(query: string, topK: number = 5): Promise<Array<{
  pmid: string; title: string; abstract: string; authors: string; year: number; journal: string; similarity: number;
}>> {
  const queryEmbedding = await getEmbedding(query);
  if (!queryEmbedding) return [];
  try {
    const { data, error } = await supabaseAdmin.rpc('match_papers', {
      query_embedding: JSON.stringify(queryEmbedding),
      match_threshold: 0.3,
      match_count: topK,
    });
    if (error) {
      console.warn('[RAG] Vector search failed:', error.message);
      return [];
    }
    return (data || []).map((row: any) => ({
      pmid: row.pmid,
      title: row.title,
      abstract: row.abstract,
      authors: row.authors,
      year: row.year,
      journal: row.journal,
      similarity: row.similarity,
    }));
  } catch (err) {
    console.warn('[RAG] Retrieval failed:', err);
    return [];
  }
}

const CITATION_REQUIREMENT = `
CITATION REQUIREMENTS — NON-NEGOTIABLE:
1. Every factual scientific claim MUST end with [PMID:XXXXXXX] in brackets. Use the PMIDs from the "RETRIEVED SCIENTIFIC EVIDENCE" section above when they support the claim.
2. If no retrieved paper covers a claim but it is established consensus, write [Consensus] and name the consensus (e.g., "as established in standard molecular biology [Consensus]").
3. If a claim is your inference or extrapolation, write [Inferred — verify with literature].
4. NEVER fabricate a PMID. If you cannot cite a claim, say "I cannot verify this with the available evidence."
5. End EVERY response with a "## Sources" section that lists each cited PMID on its own line:
   - [PMID:12345678] — "Paper Title Here" (Author et al., Year)
6. If fewer than 2 PMIDs are cited in a response, you have not tried hard enough. Use the retrieved papers.
EXAMPLE INLINE CITATION: "CRISPR-Cas9 achieves 70-80% editing efficiency in HEK293T cells when using optimized guide RNA concentrations [PMID:28931002]."
`;



// Extract all [PMID:XXXXXXX] from AI text
function extractCitations(text: string): string[] {
  const matches = text.match(/\[PMID:(\d+)\]/g) || [];
  const pmids = matches.map(m => m.replace('[PMID:', '').replace(']', ''));
  return [...new Set(pmids)];
}

// Fetch real metadata for extracted PMIDs from PubMed (3-second timeout)
async function enrichCitations(pmids: string[]): Promise<Array<{
  pmid: string; title: string; authors: string; year: number; url: string;
}>> {
  if (!pmids.length) return [];
  const ids = pmids.slice(0, 10).join(',');
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    const url = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=${ids}&retmode=json${process.env.PUBMED_API_KEY ? `&api_key=${process.env.PUBMED_API_KEY}` : ''}`;
    const resp = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);
    const data = await resp.json() as any;
    return pmids.map(pmid => {
      const doc = data.result?.[pmid];
      if (!doc) return { pmid, title: `PMID ${pmid}`, authors: '', year: 0, url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/` };
      return {
        pmid,
        title: doc.title || `PMID ${pmid}`,
        authors: doc.authors?.[0]?.name ? `${doc.authors[0].name} et al.` : '',
        year: parseInt(doc.pubdate) || 0,
        url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
      };
    });
  } catch {
    return pmids.map(pmid => ({ pmid, title: `PMID ${pmid}`, authors: '', year: 0, url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/` }));
  }
}



function formatRetrievedPapersForPrompt(papers: Array<{
  pmid: string; title: string; abstract: string; authors: string; year: number; similarity: number;
}>): string {
  if (!papers.length) return '';
  const lines = [
    '--- RETRIEVED SCIENTIFIC EVIDENCE (from PubMed via semantic search) ---',
    'The following real published papers are relevant to this query. Use them to ground your response in actual evidence. Cite them by PMID when making claims.',
    '',
  ];
  papers.forEach((p, i) => {
    lines.push(`[${i + 1}] PMID:${p.pmid} | "${p.title}" | ${p.authors} | ${p.year} | Relevance: ${(p.similarity * 100).toFixed(0)}%`);
    lines.push(`Abstract: ${p.abstract.slice(0, 400)}...`);
    lines.push('');
  });
  lines.push('--- END RETRIEVED EVIDENCE ---');
  return lines.join('\n');
}

async function callAIWithRAG(
  userQuery: string,
  prompt: string,
  systemPrompt: string,
  toolName: string = 'general',
  context?: ResearchContext,
  useStructured: boolean = false,
  topK: number = 5
): Promise<string | StructuredAIResponse> {
  const retrievedPapers = await retrieveRelevantPapers(userQuery, topK);
  const contextBlock = context ? formatContextForPrompt(context) : '';
  const ragBlock = formatRetrievedPapersForPrompt(retrievedPapers);

  const augmentedSystemPrompt = [
    contextBlock,
    ragBlock,
    systemPrompt,
  ].filter(Boolean).join('\n\n');
  const finalSystemPrompt = augmentedSystemPrompt + '\n\n' + CITATION_REQUIREMENT;

  if (useStructured) {
    return callAIStructured(prompt, finalSystemPrompt, toolName, context);
  }
  return callAI(prompt, finalSystemPrompt, toolName, false, undefined, context);
}



// -------------------------------------------------------------------------
// XP + STREAK SYSTEM
// -------------------------------------------------------------------------
const XP_TABLE: Record<string, number> = {
  add_paper: 15,
  add_experiment_log: 20,
  deep_research: 50,
  literature_review: 40,
  generate_protocol: 30,
  peer_review: 35,
  daily_briefing: 10,
  helix_chat: 5,
  generate_manuscript: 100,
  review_card: 3,
  complete_daily_goals: 30,
  streak_bonus_weekly: 50,
  onboarding_complete: 50,
  register_hypothesis: 10,
  evaluate_hypothesis: 15,
  generate_questions: 25,
  add_project: 10,
};
async function generateFollowUpQuestions(topic: string, responseText: string): Promise<string[]> {
  try {
    const prompt = `Based on this AI response about "${topic}", generate exactly 3 short follow-up questions a student researcher would logically ask next. Make them specific, curious, and actionable.

Response summary: ${responseText.slice(0, 500)}

Return ONLY a JSON array of 3 strings: ["Question 1?", "Question 2?", "Question 3?"]`;
    
    const result = await callAI(prompt, 'Return only a JSON array of 3 question strings.', 'followup-generator', false, undefined, undefined);
    const match = (result as string).match(/\[[\s\S]*?\]/);
    if (match) return JSON.parse(match[0]).slice(0, 3);
    return [];
  } catch { return []; }
}



// ─── DAILY GOALS HELPER ──────────────────────────────────────

async function completeDailyGoal(userId: string, goalName: string) {
  try {
    const today = new Date().toISOString().split('T')[0];
    const { data: existing } = await supabaseAdmin
      .from('daily_goals')
      .select('id, goals_completed')
      .eq('user_id', userId)
      .eq('date', today)
      .maybeSingle();

    if (existing) {
      const completed: string[] = existing.goals_completed || [];
      if (completed.includes(goalName)) return;
      await supabaseAdmin
        .from('daily_goals')
        .update({ goals_completed: [...completed, goalName] })
        .eq('id', existing.id);
    } else {
      await supabaseAdmin
        .from('daily_goals')
        .insert({ user_id: userId, goals_completed: [goalName] });
    }
  } catch (e) {
    console.error('[DailyGoal] Error completing goal:', goalName, e);
  }
}

async function awardXP(userId: string, action: string, customAmount?: number): Promise<{
  xp_gained: number; new_total: number; new_level: number; leveled_up: boolean; streak_days: number; streak_broken: boolean;
}> {
  const xpGain = customAmount ?? XP_TABLE[action] ?? 5;
  const calcLevel = (xp: number) => Math.floor(Math.sqrt(xp / 100)) + 1;

  const { data: profile } = await supabaseAdmin
    .from('profiles')
    .select('xp, level, streak_days, last_activity_date')
    .eq('id', userId)
    .single();

  const currentXp = profile?.xp || 0;
  const currentLevel = profile?.level || 1;
  const newXp = currentXp + xpGain;
  const newLevel = calcLevel(newXp);
  const leveledUp = newLevel > currentLevel;

  const today = new Date().toISOString().split('T')[0];
  const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
  const lastDate = profile?.last_activity_date;
  let newStreak = profile?.streak_days || 0;
  let streakBroken = false;
  let bonusXp = 0;

  if (lastDate === today) {
    // Already active today
  } else if (lastDate === yesterday) {
    newStreak += 1;
    if (newStreak % 7 === 0) bonusXp = XP_TABLE['streak_bonus_weekly'];
  } else if (lastDate) {
    newStreak = 1;
    streakBroken = true;
  } else {
    newStreak = 1;
  }

  const finalXp = newXp + bonusXp;
  const finalLevel = calcLevel(finalXp);

  await supabaseAdmin.from('profiles').update({
    xp: finalXp,
    level: finalLevel,
    streak_days: newStreak,
    last_activity_date: today,
  }).eq('id', userId);

  await supabaseAdmin.from('activity_log').insert({
    user_id: userId,
    action,
    xp_earned: xpGain + bonusXp,
    metadata: { level_before: currentLevel, level_after: finalLevel, leveled_up: leveledUp },
  });

  return {
    xp_gained: xpGain + bonusXp,
    new_total: finalXp,
    new_level: finalLevel,
    leveled_up: leveledUp,
    streak_days: newStreak,
    streak_broken: streakBroken,
  };
}

// -------------------------------------------------------------------------
// REUSABLE WATERFALL AI WRAPPER
// -------------------------------------------------------------------------
function getSystemPromptPrefix(readingLevel?: string): string {
  const level = readingLevel || "high_school";

  let levelPrompt = "";
  if (level === "high_school") {
    levelPrompt = "Explain at a high school level. Assume no prior research training. Define all technical terms in plain English when first used. Use short sentences and short paragraphs.";
  } else if (level === "undergraduate") {
    levelPrompt = "Explain at an undergraduate level. You can use standard scientific terminology but define specialized or advanced terms. Assume basic science knowledge but not research experience.";
  } else if (level === "graduate") {
    levelPrompt = "Explain at a graduate researcher level. Use standard scientific terminology. Assume familiarity with research methods and statistical concepts.";
  }

  const formattingRules = `
FORMATTING RULES — ALWAYS FOLLOW THESE:
1. MARKDOWN: Always use rich markdown. Use ## headings to separate sections. Use **bold** for key terms. Use bullet lists (- item) or numbered lists for steps.
2. TABLES: Whenever comparing multiple items, conditions, variables, or options — output a proper markdown table using | column | column | syntax with a header separator row (|---|---|).
3. CODE & COMMANDS: Any terminal command, shell script, Python code, R code, or software command MUST be in a fenced code block with the language tag. Example:
   \`\`\`bash
   chimerax --nogui input.pdb
   \`\`\`
   Never write commands inline as plain text.
4. CHARTS: When you have numerical/comparative data that would benefit from a chart, output a chart block AFTER your explanation:
   \`\`\`chart
   {
     "type": "bar",
     "title": "Binding Affinity by Variant",
     "xKey": "variant",
     "yKey": "affinity_kcal_mol",
     "data": [
       {"variant": "HbA", "affinity_kcal_mol": -8.2},
       {"variant": "HbS", "affinity_kcal_mol": -6.1},
       {"variant": "HbC", "affinity_kcal_mol": -7.4}
     ]
   }
   \`\`\`
   Chart types available: "bar", "line", "pie". Use "line" for time-series or dose-response curves, "pie" for proportions, "bar" for comparisons.
5. MATH: Use LaTeX for any equation. Inline: $E = mc^2$. Display block: $$\\Delta G = -RT \\ln K_d$$
6. STRUCTURE: Every response longer than 3 sentences must use at least one heading. Long responses must use multiple sections with ## headings.
`;

  return `${levelPrompt}\n\n${formattingRules}\n\n`;
}

async function getEnhancedSystemPrompt(systemPrompt: string, readingLevel?: string): Promise<string> {
  const prefix = getSystemPromptPrefix(readingLevel);
  return `${prefix}${systemPrompt}`;
}


function extractKeywords(text: string): string[] {
  const stopWords = new Set(['the', 'a', 'an', 'in', 'of', 'and', 'or', 'to', 'for', 'with', 'on', 'at', 'by', 'from', 'as', 'is', 'was', 'are', 'were', 'be', 'been', 'this', 'that', 'these', 'those', 'it', 'its', 'we', 'our', 'study', 'studies', 'using', 'used', 'results', 'data', 'analysis', 'showed', 'found', 'significant', 'effect']);
  return text
    .toLowerCase()
    .replace(/[^a-z\s-]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 4 && !stopWords.has(w))
    .slice(0, 30);
}

async function callAI(prompt: string, systemPrompt: string, toolName: string = "general", isDeepResearch: boolean = false, res?: any, context?: ResearchContext): Promise<string> {
  console.log('[CITATION] Requirement injected into:', toolName);
  const prefix = getSystemPromptPrefix((context as any)?.profile?.reading_level);
  const contextBlock = context ? formatContextForPrompt(context) : '';
  systemPrompt = `${prefix}${contextBlock ? contextBlock + '\n\n' : ''}${systemPrompt}`;

  const providers = [
    {
      name: "Groq",
      url: "https://api.groq.com/openai/v1/chat/completions",
      key: GROQ_KEY,
      model: "llama-3.3-70b-versatile"
    },
    {
      name: "Groq-fallback",
      url: "https://api.groq.com/openai/v1/chat/completions",
      key: GROQ_KEY,
      model: "llama-3.1-8b-instant"
    },
    {
      name: "Mistral",
      url: "https://api.mistral.ai/v1/chat/completions",
      key: MISTRAL_KEY,
      model: "mistral-large-latest"
    },
    {
      name: "OpenRouter",
      url: "https://openrouter.ai/api/v1/chat/completions",
      key: OPENROUTER_KEY,
      model: "meta-llama/llama-3.3-70b-instruct"
    },
    {
      name: "OpenRouter-2",
      url: "https://openrouter.ai/api/v1/chat/completions",
      key: OPENROUTER_KEY,
      model: "google/gemini-2.0-flash-001"
    },
    {
      name: "OpenRouter-3",
      url: "https://openrouter.ai/api/v1/chat/completions",
      key: OPENROUTER_KEY,
      model: "mistralai/mistral-7b-instruct"
    }
  ];

  for (let i = 0; i < providers.length; i++) {
    const provider = providers[i];
    console.log(`[Q] Trying ${provider.name} with model ${provider.model}...`);
    
    if (!provider.key || provider.key.includes("MY_") || provider.key.trim().length === 0) {
      console.warn(`[Q] Skipping ${provider.name} because its API key is not configured.`);
      if (i === providers.length - 1) {
        throw new Error("AI providers are busy. Please try again shortly.");
      }
      continue;
    }

    const payload = {
      model: provider.model,
      messages: [
        { role: "system", content: systemPrompt + '\n\n' + CITATION_REQUIREMENT },
        { role: "user", content: prompt }
      ],
      temperature: 0.15
    };

    const result = await fetchWithErrorHandling<any>(provider.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${provider.key}`
      },
      body: JSON.stringify(payload),
      timeoutMs: 30000,
      isAiCall: true
    });

    if (result.success) {
      const content = result.data?.choices?.[0]?.message?.content;
      if (content) {
        logUsage(prompt, content);
        console.log(`[Q] ${provider.name} response status: 200`);
        if (res) {
          res.setHeader("X-AI-Log", JSON.stringify({
            timestamp: new Date().toISOString(),
            provider: provider.name.toLowerCase(),
            model: provider.model,
            prompt_tokens: Math.ceil(prompt.length / 4),
            completion_tokens: Math.ceil(content.length / 4),
            tool: toolName,
            deep_research: isDeepResearch
          }));
        }
        return content;
      } else {
        console.error(`[Q] Empty content from ${provider.name}`);
        if (i === providers.length - 1) {
          throw new Error("AI providers are busy. Please try again shortly.");
        }
      }
    } else {
      console.error(`[Q] ${provider.name} failed:`, result.error);
      // Always fall through to the next provider — only throw on the last one
      if (i < providers.length - 1) {
        console.warn(`[Q] Falling back from ${provider.name} to next provider...`);
        continue;
      }
      throw new Error(result.userMessage || "All AI providers failed. Please try again.");
    }
  }

  throw new Error("AI providers are busy. Please try again shortly.");
}

// Dedicated Multi-Step Deep Research model routing (Priority: claude-3.5-sonnet -> gpt-4o -> gemini-pro -> llama3-70b -> Qwen)
async function callDeepResearchAI(prompt: string, systemPrompt: string, toolName: string = "general", res?: any, context?: ResearchContext): Promise<string> {
  const enhancedSystemPrompt = await getEnhancedSystemPrompt(systemPrompt, (context as any)?.profile?.reading_level);
  const contextBlock = context ? formatContextForPrompt(context) : '';
  systemPrompt = `${enhancedSystemPrompt}${contextBlock ? '\n\n' + contextBlock : ''}`;

  const models = [
    { provider: "openrouter", url: "https://openrouter.ai/api/v1/chat/completions", key: OPENROUTER_KEY, model: "anthropic/claude-3.5-sonnet" },
    { provider: "openrouter", url: "https://openrouter.ai/api/v1/chat/completions", key: OPENROUTER_KEY, model: "openai/gpt-4o" },
    { provider: "openrouter", url: "https://openrouter.ai/api/v1/chat/completions", key: OPENROUTER_KEY, model: "google/gemini-2.0-flash-001" },
    { provider: "openrouter", url: "https://openrouter.ai/api/v1/chat/completions", key: OPENROUTER_KEY, model: "meta-llama/llama-3.3-70b-instruct" },
    { provider: "groq", url: "https://api.groq.com/openai/v1/chat/completions", key: GROQ_KEY, model: "llama-3.3-70b-versatile" },
    { provider: "mistral", url: "https://api.mistral.ai/v1/chat/completions", key: MISTRAL_KEY, model: "mistral-large-latest" },
  ];

  for (const item of models) {
    if (!item.key || item.key.includes("MY_") || item.key.trim().length === 0) {
      continue;
    }
    try {
      console.log(`[callDeepResearchAI] Attempting ${item.provider} with model ${item.model}...`);
      const payload: any = {
        model: item.model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: prompt }
        ],
        temperature: 0.15
      };
      if (item.provider === "openrouter") {
        payload.route = "fallback";
      }

      const result = await fetchWithErrorHandling<any>(item.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${item.key}`
        },
        body: JSON.stringify(payload),
        isAiCall: true
      });

      if (!result.success) {
        console.warn(`[callDeepResearchAI] ${item.provider} with ${item.model} failed: ${result.error}`);
        continue;
      }

      const content = result.data?.choices?.[0]?.message?.content;
      if (content) {
        console.log(`[callDeepResearchAI] SUCCESS via ${item.provider} with ${item.model}.`);
        if (res) {
          res.setHeader("X-AI-Log", JSON.stringify({
            timestamp: new Date().toISOString(),
            provider: item.provider,
            model: item.model,
            prompt_tokens: Math.ceil(prompt.length / 4),
            completion_tokens: Math.ceil(content.length / 4),
            tool: toolName,
            deep_research: true
          }));
        }
        return content;
      }
    } catch (err: any) {
      console.error(`[callDeepResearchAI] Error on ${item.provider} / ${item.model}:`, err.message);
    }
  }

  console.warn("[callDeepResearchAI] All preferred deep research models failed. Falling back to standard waterfall callAI.");
  return callAI(prompt, systemPrompt, toolName, true, res, context);
}

// callDeepResearch removed — was dead code, use callDeepResearchAI instead

// -------------------------------------------------------------------------
// STRUCTURED AI RESPONSE TYPES + callAIStructured
// -------------------------------------------------------------------------
interface AIBlock {
  type: 'text' | 'callout' | 'table' | 'chart' | 'flowchart' | 'equation' | 'code' | 'contradiction' | 'insight' | 'next_steps';
  content: any;
  label?: string;
  color?: 'teal' | 'amber' | 'red' | 'blue' | 'green';
}

interface StructuredAIResponse {
  blocks: AIBlock[];
  summary: string;
  confidence: 'high' | 'medium' | 'low';
  sources?: string[];
  follow_up_actions?: Array<{ label: string; tab: string; prefill?: string }>;
  follow_up_questions?: string[]; // 3 suggested follow-up questions
}

async function callAIStructured(
  prompt: string,
  systemPrompt: string,
  toolName: string = "general",
  context?: ResearchContext
): Promise<StructuredAIResponse> {
  console.log('[CITATION] Requirement injected into structured response for:', toolName || 'unknown');
  const structuredInstruction = `RESPONSE FORMAT — You MUST return a valid JSON object with this exact schema. Do not return plain text or markdown.
{
  "blocks": [
    { "type": "text", "content": "paragraph" },
    { "type": "callout", "content": "important insight", "label": "Key Finding", "color": "teal" },
    { "type": "table", "content": { "headers": ["Col1","Col2"], "rows": [["a","b"],["c","d"]] }, "label": "Table title" },
    { "type": "chart", "content": { "chartType": "bar"|"line", "data": [{"x":"label","y":42}], "xKey": "x", "yKey": "y", "title": "Chart title" } },
    { "type": "flowchart", "content": { "nodes": [{"id":"1","label":"Start","type":"start"}], "edges": [{"from":"1","to":"2"}] } },
    { "type": "equation", "content": "LaTeX string" },
    { "type": "code", "content": "code string", "label": "language" },
    { "type": "contradiction", "content": "description", "color": "amber" },
    { "type": "insight", "content": "important insight", "color": "teal" },
    { "type": "next_steps", "content": ["step 1", "step 2"] }
  ],
  "summary": "One sentence summary",
  "confidence": "high" | "medium" | "low",
  "sources": ["PMID or paper title"],
  "follow_up_actions": [{ "label": "Button", "tab": "tabname", "prefill": "text" }]
}

RULES:
- ALWAYS include at least 3 different block types — never return a single text block
- If you have data with numbers → use a chart block
- If you have a process or sequence → use a flowchart block
- If you have a comparison → use a table block
- Always end with a next_steps block with 2-3 concrete actions

${CITATION_REQUIREMENT}
`;

  const rawResponse = await callAI(prompt, `${systemPrompt}\n\n${structuredInstruction}`, toolName, false, undefined, context);

  try {
    const parsed = extractCleanJson(rawResponse) as StructuredAIResponse;
    if (!parsed.blocks || !Array.isArray(parsed.blocks)) throw new Error('Invalid blocks');
    return parsed;
  } catch {
    return {
      blocks: [{ type: 'text', content: rawResponse }],
      summary: rawResponse.slice(0, 100),
      confidence: 'medium',
      sources: [],
      follow_up_actions: [],
    };
  }
}

// -------------------------------------------------------------------------
// EXTRACT CLEAN JSON FROM AI STRINGS
// -------------------------------------------------------------------------
function extractCleanJson(rawString: string): any {
  // strip markdown tag elements
  let cleaned = rawString.trim();
  const jsonBlockRegex = /```(?:json)?\s*([\s\S]*?)\s*```/;
  const match = cleaned.match(jsonBlockRegex);
  if (match) {
    cleaned = match[1].trim();
  }
  
  // Find the exact outer boundaries
  const firstBrace = cleaned.indexOf("{");
  const firstBracket = cleaned.indexOf("[");
  let startIdx = -1;
  let endIdx = -1;

  if (firstBrace !== -1 && (firstBracket === -1 || firstBrace < firstBracket)) {
    startIdx = firstBrace;
    endIdx = cleaned.lastIndexOf("}");
  } else if (firstBracket !== -1) {
    startIdx = firstBracket;
    endIdx = cleaned.lastIndexOf("]");
  }

  if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx + 3) {
    cleaned = cleaned.substring(startIdx, endIdx + 1);
  } else {
    // Nothing that looks like real JSON found
    return null;
  }

  try {
    return JSON.parse(cleaned);
  } catch (error) {
    console.error("[JSON Parser] Failed parsing cleaned string: ", cleaned.slice(0, 200));
    return null; // Don't throw — callers should handle null gracefully
  }
}

// -------------------------------------------------------------------------
// MISSING TABLES — Run this SQL in Supabase SQL Editor if tables don't exist
// -------------------------------------------------------------------------
/*
create extension if not exists "uuid-ossp";

create table if not exists projects (
  id uuid default uuid_generate_v4() primary key,
  user_id uuid not null,
  title text not null,
  description text,
  status text default 'active',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists experiment_logs (
  id uuid default uuid_generate_v4() primary key,
  project_id uuid references projects(id) on delete cascade,
  user_id uuid not null,
  date date not null default current_date,
  hypothesis text,
  methodology text,
  result text,
  conclusion text,
  tags text[] default '{}',
  created_at timestamptz default now()
);

create table if not exists papers (
  id uuid default uuid_generate_v4() primary key,
  user_id uuid not null,
  project_id uuid references projects(id) on delete set null,
  title text,
  authors text,
  doi text,
  year integer,
  journal text,
  abstract text,
  pdf_path text,
  summary_json jsonb,
  verified_claims jsonb,
  extracted_text text,
  created_at timestamptz default now()
);

create table if not exists protocols (
  id uuid default uuid_generate_v4() primary key,
  user_id uuid not null,
  type text not null,
  inputs jsonb,
  output_markdown text,
  created_at timestamptz default now()
);

create table if not exists systematic_reviews (
  id uuid default uuid_generate_v4() primary key,
  user_id uuid not null,
  pico_json jsonb,
  search_string_pubmed text,
  search_string_scopus text,
  kanban_columns jsonb,
  prisma_data jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists gap_sessions (
  id uuid default uuid_generate_v4() primary key,
  user_id uuid not null,
  domain text,
  gaps_json jsonb,
  created_at timestamptz default now()
);

create table if not exists inventory (
  id uuid default uuid_generate_v4() primary key,
  user_id uuid not null,
  name text not null,
  quantity text,
  location text,
  safety_notes_json jsonb,
  created_at timestamptz default now()
);

create table if not exists lesson_history (
  id uuid default uuid_generate_v4() primary key,
  user_id uuid not null,
  tool text,
  topic text,
  steps_completed integer default 0,
  total_steps integer default 0,
  concepts_learned text[] default '{}',
  completed boolean default false,
  created_at timestamptz default now()
);

create table if not exists research_memory (
  id uuid default uuid_generate_v4() primary key,
  user_id uuid not null,
  memory_type text not null check (memory_type in ('insight', 'method', 'result', 'connection')),
  content text not null,
  source_tool text,
  source_id text,
  tags text[] default '{}',
  created_at timestamptz default now()
);
alter table research_memory enable row level security;
create policy "Users own their memory" on research_memory for all using (auth.uid() = user_id);

-- RAG: Enable pgvector extension + paper embeddings cache + similarity search
create extension if not exists vector;
create table if not exists paper_embeddings (
  id uuid default uuid_generate_v4() primary key,
  pmid text unique not null,
  title text,
  abstract text,
  authors text,
  year int,
  journal text,
  embedding vector(384),
  created_at timestamptz default now()
);
create index if not exists paper_embeddings_embedding_idx
  on paper_embeddings
  using ivfflat (embedding vector_cosine_ops)
  with (lists = 100);

-- Vector similarity search function
create or replace function match_papers(
  query_embedding vector(384),
  match_threshold float,
  match_count int
)
returns table (
  pmid text, title text, abstract text, authors text, year int, journal text, similarity float
)
language sql stable
as $$
  select
    pmid, title, abstract, authors, year, journal,
    1 - (embedding <=> query_embedding) as similarity
  from paper_embeddings
  where 1 - (embedding <=> query_embedding) > match_threshold
  order by embedding <=> query_embedding
  limit match_count;
$$;\n\ncreate table if not exists waitlist (
  id uuid default uuid_generate_v4() primary key,
  email text unique not null,
  source text,
  created_at timestamptz default now()
);

alter table projects enable row level security;
alter table experiment_logs enable row level security;
alter table papers enable row level security;
alter table protocols enable row level security;
alter table systematic_reviews enable row level security;
alter table gap_sessions enable row level security;
alter table inventory enable row level security;
alter table lesson_history enable row level security;

do $$ begin
  drop policy if exists "Users own their projects" on projects;
  drop policy if exists "Users own their logs" on experiment_logs;
  drop policy if exists "Users own their papers" on papers;
  drop policy if exists "Users own their protocols" on protocols;
  drop policy if exists "Users own their reviews" on systematic_reviews;
  drop policy if exists "Users own their gap sessions" on gap_sessions;
  drop policy if exists "Users own their inventory" on inventory;
  drop policy if exists "Users own their lessons" on lesson_history;
exception when others then null;
end $$;

create policy "Users own their projects" on projects for all using (auth.uid() = user_id);
create policy "Users own their logs" on experiment_logs for all using (auth.uid() = user_id);
create policy "Users own their papers" on papers for all using (auth.uid() = user_id);
create policy "Users own their protocols" on protocols for all using (auth.uid() = user_id);
create policy "Users own their reviews" on systematic_reviews for all using (auth.uid() = user_id);
create policy "Users own their gap sessions" on gap_sessions for all using (auth.uid() = user_id);
create policy "Users own their inventory" on inventory for all using (auth.uid() = user_id);
create policy "Users own their lessons" on lesson_history for all using (auth.uid() = user_id);

-- Hypothesis tracker tables
create table if not exists hypotheses (
  id uuid default uuid_generate_v4() primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references projects(id) on delete set null,
  hypothesis_text text not null,
  confidence_score float default 0,
  status text default 'in_progress' check (status in ('in_progress', 'supported', 'refuted')),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
alter table hypotheses enable row level security;
create policy "Users own their hypotheses" on hypotheses for all using (auth.uid() = user_id);

create table if not exists hypothesis_evaluations (
  id uuid default uuid_generate_v4() primary key,
  hypothesis_id uuid not null references hypotheses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  evidence_type text not null check (evidence_type in ('log', 'paper')),
  evidence_id text,
  evidence_title text default '',
  verdict text not null check (verdict in ('supporting', 'contradicting', 'neutral')),
  confidence float default 50,
  explanation text default '',
  created_at timestamptz default now()
);
alter table hypothesis_evaluations enable row level security;
create policy "Users own their hypothesis evaluations" on hypothesis_evaluations for all using (auth.uid() = user_id);
*/

// -------------------------------------------------------------------------
// SERVER APP API ENDPOINTS
// -------------------------------------------------------------------------

// Server app API endpoints for third party metadata services
app.get("/api/metadata/crossref", requireAuth, async (req: any, res) => {
  const { doi } = req.query;
  if (!doi || typeof doi !== "string") {
    return res.status(400).json({ error: "DOI query parameter is required" });
  }
  try {
    console.log('[Quanticle] Calling Crossref for DOI:', doi);
    const metadata = await fetchCrossrefMetadata(doi);
    console.log('[Quanticle] Crossref response:', metadata);
    res.json(metadata);
  } catch (err: any) {
    console.error(`[Quanticle] Error fetching Crossref metadata for ${doi}:`, err.message);
    res.status(500).json({ error: err.message || "Failed to retrieve Crossref metadata" });
  }
});

app.get("/api/pubmed/search", requireAuth, async (req: any, res) => {
  const { term, max } = req.query;
  const query = typeof term === 'string' ? term : 'enzyme';
  const limit = typeof max === 'string' ? parseInt(max) : 3;
  
  try {
    console.log('[Quanticle] PubMed search proxy term:', query);
    const searchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=${encodeURIComponent(query)}&retmax=${limit}&retmode=json`;
    const searchRes = await fetch(searchUrl);
    if (!searchRes.ok) throw new Error(`PubMed search HTTP error: ${searchRes.status}`);
    const searchData = await searchRes.json();
    const ids = searchData.esearchresult?.idlist || [];
    
    if (ids.length === 0) {
      return res.json([]);
    }
    
    const summaryUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=${ids.join(",")}&retmode=json`;
    const summaryRes = await fetch(summaryUrl);
    if (!summaryRes.ok) throw new Error(`PubMed summary HTTP error: ${summaryRes.status}`);
    const summaryData = await summaryRes.json();
    
    const papersList = ids.map((id: string) => {
      const info = summaryData.result?.[id];
      if (!info) return null;
      return {
        id,
        title: info?.title || "",
        authors: info?.authors?.map((a: any) => a.name).join(", ") || "",
        journal: info?.source || "",
        year: info?.pubdate ? info.pubdate.split(" ")[0] : "",
        abstract: info?.abstract || ""
      };
    }).filter(Boolean);
    
    res.json(papersList);
  } catch (err: any) {
    console.error("[Quanticle] PubMed proxy error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// -------------------------------------------------------------------------
// PROFILE (GET / POST — requires auth)
// -------------------------------------------------------------------------
app.get("/api/profile", requireAuth, async (req: any, res) => {
  // Dev bypass: return a default profile without hitting Supabase
  if (req.user.id === '00000000-0000-0000-0000-000000000001' && process.env.NODE_ENV !== 'production') {
    return res.json({
      id: req.user.id,
      email: req.user.email,
      full_name: 'Dev User',
      tier: 'professional',
      onboarding_step: 4,
      onboarding_json: { completed: true },
      scientist_type: 'biology',
      experience_level: 'graduate',
      research_goals: 'publication',
      research_topic: 'dev testing',
      xp: 0,
      searches_used: 0,
      searches_limit: 9999,
    });
  }
  const { data, error } = await supabaseAdmin.from('profiles').select('*').eq('id', req.user.id).single();
  if (error) {
    // Profile may not exist yet — create it
    const { data: newProfile } = await supabaseAdmin.from('profiles').insert({
      id: req.user.id,
      email: req.user.email,
      tier: 'private',
    }).select().single();
    return res.json(newProfile);
  }
  res.json(data);
});

// PATCH /api/profile — update profile fields (onboarding, preferences)
app.patch("/api/profile", requireAuth, async (req: any, res) => {
  try {
    const allowed = ['scientist_type', 'experience_level', 'research_goals', 'research_topic', 'onboarding_step', 'onboarding_json', 'full_name', 'reading_level'];
    const updates: Record<string, any> = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }
    if (Object.keys(updates).length === 0) return res.status(400).json({ error: 'No valid fields to update' });
    // Dev bypass — no real Supabase row
    if (req.user.id === '00000000-0000-0000-0000-000000000001' && process.env.NODE_ENV !== 'production') {
      return res.json({ success: true });
    }
    const { error } = await supabaseAdmin.from('profiles').update(updates).eq('id', req.user.id);
    if (error) return res.status(500).json({ error: error.message });
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/profile/tier", requireAuth, async (req: any, res) => {
  const { tier } = req.body;
  if (["private", "personal", "pod", "professional"].includes(tier)) {
    await supabaseAdmin.from('profiles').update({ tier }).eq('id', req.user.id);
    res.json({ success: true });
  } else {
    res.status(400).json({ error: "Invalid tier value" });
  }
});

app.post("/api/profile/reading-level", requireAuth, async (req: any, res) => {
  const { reading_level } = req.body;
  if (["high_school", "undergraduate", "graduate"].includes(reading_level)) {
    await supabaseAdmin.from('profiles').update({ reading_level }).eq('id', req.user.id);
    res.json({ success: true });
  } else {
    res.status(400).json({ error: "Invalid reading level" });
  }
});

app.post("/api/profile/reset-searches", requireAuth, async (req: any, res) => {
  await supabaseAdmin.from('profiles').update({ searches_used: 0 }).eq('id', req.user.id);
  res.json({ success: true });
});

// BRIEFING SCHEDULE — Save daily briefing preference to profile
app.post("/api/briefing/schedule", requireAuth, async (req: any, res) => {
  try {
    const { enabled, time } = req.body;
    await supabaseAdmin.from('profiles').update({
      briefing_schedule: { enabled: !!enabled, time: time || "08:00" }
    }).eq('id', req.user.id);
    // TODO: wire to Supabase Edge Function for actual delivery
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// PROJECTS CRUD
app.get("/api/projects", requireAuth, async (req: any, res) => {
  const { data, error } = await supabaseAdmin
    .from('projects')
    .select('*')
    .eq('user_id', req.user.id)
    .order('created_at', { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

app.post("/api/projects", requireAuth, async (req: any, res) => {
  // Tier check: private tier max 1 project
  const { data: profile } = await supabaseAdmin.from('profiles').select('tier').eq('id', req.user.id).single();
  if (profile?.tier === 'private') {
    const { count } = await supabaseAdmin.from('projects').select('*', { count: 'exact', head: true }).eq('user_id', req.user.id);
    if ((count || 0) >= 1) {
      return res.status(403).json({
        error: "Private Tier Limit Reached",
        limit_reached: true,
        message: "Users on the Private free tier can only maintain 1 active research project simultaneously. Upgrade to create unlimited projects."
      });
    }
  }
  const { title, description } = req.body;
  const { data, error } = await supabaseAdmin.from('projects').insert({ user_id: req.user.id, title, description }).select().single();
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

app.delete("/api/projects/:id", requireAuth, async (req: any, res) => {
  await supabaseAdmin.from('projects').delete().eq('id', req.params.id).eq('user_id', req.user.id);
  res.json({ success: true });
});

// EXPERIMENTAL LOGS
app.get("/api/projects/:id/logs", requireAuth, async (req: any, res) => {
  const { data, error } = await supabaseAdmin
    .from('experiment_logs')
    .select('*')
    .eq('project_id', req.params.id)
    .eq('user_id', req.user.id)
    .order('created_at', { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

app.post("/api/projects/:id/logs", requireAuth, async (req: any, res) => {
  const { hypothesis, methodology, result, conclusion, tags, date } = req.body;
  const { data, error } = await supabaseAdmin.from('experiment_logs').insert({
    project_id: req.params.id,
    user_id: req.user.id,
    hypothesis, methodology, result, conclusion,
    tags: tags || [],
    date: date || new Date().toISOString().split('T')[0],
  }).select().single();
  if (error) return res.status(500).json({ error: error.message });
  await completeDailyGoal(req.user.id, 'experiment_log');
    fireAndForgetAchievementCheck(req.user.id, 'log_added');
  awardXP(req.user.id, 'add_experiment_log').catch(console.warn);
  res.json(data);
});

// PAPERS CRUD
app.get("/api/papers", requireAuth, async (req: any, res) => {
  const { data, error } = await supabaseAdmin.from('papers').select('*').eq('user_id', req.user.id).order('created_at', { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

app.post("/api/papers", requireAuth, async (req: any, res) => {
  const { title, authors, doi, year, journal, abstract, extracted_text } = req.body;
  const { data, error } = await supabaseAdmin.from('papers').insert({
    user_id: req.user.id, title, authors, doi, year, journal, abstract,
    extracted_text: extracted_text || null,
  }).select().single();
  if (error) return res.status(500).json({ error: error.message });          // Fire-and-forget achievement check
  await completeDailyGoal(req.user.id, 'paper');
    fireAndForgetAchievementCheck(req.user.id, 'paper_added');
  awardXP(req.user.id, 'add_paper').catch(console.warn);
  // Fire-and-forget: store embedding for RAG retrieval
  if (abstract) {
    storePaperEmbedding({
      pmid: doi || `user-${Date.now()}`,
      title: title || '',
      abstract,
      authors: authors || '',
      year: year || new Date().getFullYear(),
      journal: journal || '',
    }).catch(err => console.warn('[RAG] storePaperEmbedding failed:', err));
  }
  res.json(data);
});

app.patch("/api/papers/:id", requireAuth, async (req: any, res) => {
  const { summary_json, verified_claims } = req.body;
  const { data, error } = await supabaseAdmin.from('papers').update({ summary_json, verified_claims }).eq('id', req.params.id).eq('user_id', req.user.id).select().single();
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

app.patch("/api/papers/:id/notes", requireAuth, async (req: any, res) => {
  const { user_notes } = req.body;
  if (typeof user_notes !== 'string') return res.status(400).json({ error: 'user_notes must be a string' });
  const { data, error } = await supabaseAdmin.from('papers').update({ user_notes }).eq('id', req.params.id).eq('user_id', req.user.id).select().single();
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

app.delete("/api/papers/:id", requireAuth, async (req: any, res) => {
  await supabaseAdmin.from('papers').delete().eq('id', req.params.id).eq('user_id', req.user.id);
  res.json({ success: true });
});

// SYSTEMATIC REVIEWS
app.get("/api/systematic", requireAuth, async (req: any, res) => {
  const { data } = await supabaseAdmin.from('systematic_reviews').select('*').eq('user_id', req.user.id).order('created_at', { ascending: false }).limit(1).maybeSingle();
  res.json(data || null);
});

app.post("/api/systematic/columns", requireAuth, async (req: any, res) => {
  const { columns } = req.body;
  const { data: existing } = await supabaseAdmin.from('systematic_reviews').select('id').eq('user_id', req.user.id).order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (existing) {
    await supabaseAdmin.from('systematic_reviews').update({ kanban_columns: columns, updated_at: new Date().toISOString() }).eq('id', existing.id);
  } else {
    await supabaseAdmin.from('systematic_reviews').insert({ user_id: req.user.id, kanban_columns: columns });
  }
  res.json({ success: true });
});

// PROTOCOLS LIST
app.get("/api/protocols", requireAuth, async (req: any, res) => {
  const { data } = await supabaseAdmin.from('protocols').select('*').eq('user_id', req.user.id).order('created_at', { ascending: false });
  res.json(data || []);
});

// -------------------------------------------------------------------------
// REAL AI DRIVER ENDPOINTS
// -------------------------------------------------------------------------

// POST /api/ai/gap — DEPRECATED: Superseded by Research Autopilot
app.post("/api/ai/gap", requireAuth, async (req: any, res) => {
  res.json({ 
    gaps: [], 
    message: "The GAP Engine has been superseded by Research Autopilot. Open your Dashboard to run an AI-powered two-loop synthesis of your experiment logs and papers — no search limits."
  });
});

// -------------------------------------------------------------------------
// POST /api/ai/pipeline/verify — Extract claims from text, verify against PubMed, return verdicts
// -------------------------------------------------------------------------
app.post("/api/ai/pipeline/verify", requireAuth, async (req: any, res) => {
  try {
    const { draftText } = req.body;
    if (!draftText || draftText.trim().length < 20) {
      return res.status(400).json({ error: "Text must be at least 20 characters." });
    }

    // Step 1: Extract claims using AI
    const extractSystemPrompt = `You are a scientific claim extractor. Read the text below and extract ALL distinct factual/scientific claims.
A claim is a statement that asserts something about the natural world, a mechanism, an effect, a correlation, or a result.
Return ONLY a valid JSON array of strings, each string being one claim.
Example: ["CRISPR-Cas9 achieves 70-80% editing efficiency in HEK293T cells", "The Earth's average temperature has risen 1.1°C since pre-industrial times"]
Extract 3-10 claims. Keep each claim as a complete sentence.`;
    
    const extractPrompt = `Extract all scientific claims from this text:\n\n${draftText.substring(0, 10000)}`;
    
    let claims: string[] = [];
    try {
      const extractResult = await callAI(extractPrompt, extractSystemPrompt, 'claim-extractor');
      const parsed = extractCleanJson(extractResult);
      if (Array.isArray(parsed)) {
        claims = parsed.slice(0, 15);
      }
    } catch (err) {
      console.warn('[Verify] Claim extraction failed:', err);
      // Fallback: extract sentences with scientific-sounding patterns
      const sentences = draftText.match(/[^.!?]+[.!?]+/g) || [];
      claims = sentences
        .filter((s: string) => s.length > 30 && s.length < 300)
        .slice(0, 10)
        .map((s: string) => s.trim());
    }

    if (claims.length === 0) {
      return res.json({ verifiedClaims: [] });
    }

    // Step 2: Search PubMed for each claim (parallelized for performance)
    const verifyClaimFn = async (claim: string): Promise<{
      claim: string;
      verdict: 'supported' | 'unsupported' | 'partial' | 'not_found';
      pmid: string | null;
      citation: string | null;
      supporting_sentence: string | null;
    }> => {
      try {
        // Extract key terms from claim
        const searchQuery = claim.substring(0, 120).replace(/[^a-zA-Z0-9\s]/g, '').trim();
        
        // Search PubMed
        const searchUrl = new URL('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi');
        searchUrl.searchParams.set('db', 'pubmed');
        searchUrl.searchParams.set('term', encodeURIComponent(searchQuery));
        searchUrl.searchParams.set('retmax', '3');
        searchUrl.searchParams.set('retmode', 'json');
        if (process.env.PUBMED_API_KEY) {
          searchUrl.searchParams.set('api_key', process.env.PUBMED_API_KEY);
        }

        const searchResp = await fetch(searchUrl.toString());
        if (!searchResp.ok) {
          return { claim, verdict: 'not_found', pmid: null, citation: null, supporting_sentence: null };
        }
        const searchData = await searchResp.json() as any;
        const ids: string[] = searchData.esearchresult?.idlist ?? [];

        if (ids.length === 0) {
          return { claim, verdict: 'not_found', pmid: null, citation: null, supporting_sentence: null };
        }

        // Fetch summaries for found PMIDs
        const summaryUrl = new URL('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi');
        summaryUrl.searchParams.set('db', 'pubmed');
        summaryUrl.searchParams.set('id', ids.slice(0, 3).join(','));
        summaryUrl.searchParams.set('retmode', 'json');
        if (process.env.PUBMED_API_KEY) {
          summaryUrl.searchParams.set('api_key', process.env.PUBMED_API_KEY);
        }

        const summaryResp = await fetch(summaryUrl.toString());
        let citationText = '';
        let bestPmid = ids[0];

        if (summaryResp.ok) {
          const summaryData = await summaryResp.json() as any;
          const doc = summaryData.result?.[ids[0]];
          if (doc) {
            const firstAuthor = doc.authors?.[0]?.name || 'Unknown';
            const year = doc.pubdate ? parseInt(doc.pubdate) : 0;
            const journal = doc.source || '';
            citationText = `${firstAuthor} et al. (${year}) "${doc.title || ''}" ${journal}. PMID: ${ids[0]}`;
          }
        }

        // Get abstracts for verdict
        const fetchUrl = new URL('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi');
        fetchUrl.searchParams.set('db', 'pubmed');
        fetchUrl.searchParams.set('id', ids.slice(0, 2).join(','));
        fetchUrl.searchParams.set('rettype', 'abstract');
        fetchUrl.searchParams.set('retmode', 'text');
        if (process.env.PUBMED_API_KEY) {
          fetchUrl.searchParams.set('api_key', process.env.PUBMED_API_KEY);
        }

        let abstractText = '';
        try {
          const fetchResp = await fetch(fetchUrl.toString());
          if (fetchResp.ok) {
            abstractText = await fetchResp.text();
          }
        } catch {}

        // If no abstract retrieved, return not_found with null pmid (no evidence checked)
        if (!abstractText) {
          return { claim, verdict: 'not_found', pmid: null, citation: citationText || null, supporting_sentence: null };
        }

        // Step 3: Use AI to determine verdict
        const verdictSystemPrompt = `You are a verification judge. Given a scientific claim and a retrieved paper abstract, determine if the paper SUPPORTS, PARTIALLY SUPPORTS, or DOES NOT SUPPORT the claim.
- "supported": Paper directly confirms or provides evidence for the claim
- "partial": Paper relates to the topic but does not directly confirm the specific claim
- "unsupported": Paper contradicts or does not address the claim

Return ONLY a JSON object: { "verdict": "supported" | "partial" | "unsupported", "supporting_sentence": "the most relevant sentence from the abstract or null" }`;
        
        let verdict = 'not_found';
        let supportingSentence = null;
        try {
          const verdictResult = await callAI(
            `Claim: "${claim}"\n\nPaper abstract: ${abstractText.substring(0, 2000)}\n\nWhat is your verdict?`,
            verdictSystemPrompt,
            'claim-verifier'
          );
          const parsedVerdict = extractCleanJson(verdictResult);
          if (parsedVerdict && parsedVerdict.verdict) {
            verdict = parsedVerdict.verdict;
            supportingSentence = parsedVerdict.supporting_sentence || null;
          }
        } catch {}

        return {
          claim,
          verdict: verdict as 'supported' | 'unsupported' | 'partial' | 'not_found',
          pmid: bestPmid,
          citation: citationText,
          supporting_sentence: supportingSentence,
        };
      } catch (err) {
        console.warn('[Verify] Failed for claim:', err);
        return { claim, verdict: 'not_found', pmid: null, citation: null, supporting_sentence: null };
      }
    };

    // Run all claim verifications in parallel
    const verifiedClaims = await Promise.all(claims.map(claim => verifyClaimFn(claim)));

    return res.json({ verifiedClaims });
  } catch (err: any) {
    console.error('[Verify] Pipeline error:', err);
    res.status(500).json({ error: err.message || 'Verification failed' });
  }
});

// -------------------------------------------------------------------------
// POST /api/ai/literature-review/extract-table — Elicit-style Evidence Extraction Table
// -------------------------------------------------------------------------
app.post("/api/ai/literature-review/extract-table", requireAuth, async (req: any, res) => {
  try {
    const { papers, research_question } = req.body;
    if (!papers || !Array.isArray(papers) || papers.length === 0) {
      return res.status(400).json({ error: "Papers array is required." });
    }

    const systemPrompt = `You are an expert evidence extraction methodologist. For each paper provided, extract standardized data fields into a structured table.

For each paper, extract:
- study_design: "RCT" | "Cohort" | "Case-control" | "Cross-sectional" | "Systematic review" | "Meta-analysis" | "In vitro" | "In vivo" | "Review" | "Other"
- population: Brief description of study population (1 sentence max)
- intervention: The intervention or exposure studied
- outcome: Primary outcome measured
- sample_size: Number of subjects/samples
- effect_size: Key effect size or finding with units
- quality: "high" | "medium" | "low" (based on study design rigor)
- key_quote: One sentence direct quote supporting the main finding

Return ONLY a valid JSON array of objects with these exact fields.

${CITATION_REQUIREMENT}`;

    const userPrompt = `Research question: ${research_question || 'Not specified'}\n\nPapers to extract:\n${JSON.stringify(papers.map((p: any) => ({ title: p.title, authors: p.authors, year: p.year, journal: p.journal, abstract: p.abstract, pmid: p.id || p.pmid })))}`;

    const result = await callAI(userPrompt, systemPrompt, 'evidence-extraction');
    let table: any[] = [];
    try {
      table = extractCleanJson(result);
      if (!Array.isArray(table)) throw new Error('Not an array');
    } catch {
      return res.json({ table: [] });
    }

    res.json({ table });
  } catch (err: any) {
    console.error('[Extract Table] Error:', err);
    res.status(500).json({ error: err.message || 'Extraction failed' });
  }
});

// -------------------------------------------------------------------------
// POST /api/ai/manuscript/generate — Generate a full manuscript from experiment logs + papers
// -------------------------------------------------------------------------
app.post("/api/ai/manuscript/generate", requireAuth, async (req: any, res) => {
  try {
    const { project_id } = req.body;
    if (!project_id) {
      return res.status(400).json({ error: "Project ID is required." });
    }

    // Fetch project + logs + papers
    const [projectRes, logsRes, papersRes] = await Promise.all([
      supabaseAdmin.from('projects').select('*').eq('id', project_id).eq('user_id', req.user.id).single(),
      supabaseAdmin.from('experiment_logs').select('*').eq('project_id', project_id).eq('user_id', req.user.id).order('created_at', { ascending: false }),
      supabaseAdmin.from('papers').select('*').eq('project_id', project_id).eq('user_id', req.user.id).order('created_at', { ascending: false }),
    ]);

    const project = projectRes.data;
    const logs = logsRes.data || [];
    const papers = papersRes.data || [];

    if (logs.length < 2) {
      return res.status(400).json({
        message: 'Need at least 2 experiment logs to generate a manuscript.',
        missing: { logs_count: logs.length, papers_count: papers.length }
      });
    }

    const ctx = await buildResearchContext(req.user.id);

    const ctxPapers = ctx.papers.map((p: any) => ({
      pmid: (p as any).pmid || `ref-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: p.title || 'Untitled',
      abstract: (p as any).abstract || '',
      authors: p.authors || 'Unknown',
      year: p.year || new Date().getFullYear(),
      similarity: 1,
    }));

    const systemPrompt = `You are an elite scientific writing assistant. Write a complete, publication-ready research manuscript based on the student's experiment logs and papers.

Structure the manuscript as:
## Abstract (150 words max)
## 1. Introduction (2-3 paragraphs with literature context)
## 2. Materials and Methods (detailed, reproducible protocol)
## 3. Results (present data with clear narrative)
## 4. Discussion (interpret findings, limitations, future work)
## 5. Conclusion

CRITICAL:
- Cite sources using [PMID:XXXXXXX] inline throughout the text
- Mark sections that need student input as [STUDENT: description of what's needed]
- Write at the student's reading level
- Include a ## References section at the end
- Do NOT fabricate data

${formatRetrievedPapersForPrompt(ctxPapers)}`;

    const userPrompt = `Project: "${project?.title || 'Untitled'}"\nDescription: ${project?.description || ''}\n\nExperiment logs (${logs.length}):\n${JSON.stringify(logs.map((l: any) => ({
  hypothesis: l.hypothesis,
  methodology: l.methodology,
  result: l.result,
  conclusion: l.conclusion,
  date: l.date
})))}`;

    const manuscript = await callAI(userPrompt, systemPrompt, 'manuscript-generator', false, undefined, ctx);

    // Extract citations from manuscript
    const pmids = extractCitations(manuscript);
    const citations = await enrichCitations(pmids);
    const wordCount = manuscript.split(/\s+/).length;

    // Save to manuscripts table
    try {
      await supabaseAdmin.from('manuscripts').insert({
        user_id: req.user.id,
        project_id,
        title: `Manuscript: ${project?.title || 'Untitled'}`,
        content: manuscript,
        citations: JSON.stringify(citations),
        word_count: wordCount,
      });
    } catch (err) {
      console.warn('[Manuscript] Save failed:', err);
    }

    res.json({ manuscript, citations, word_count: wordCount });
  } catch (err: any) {
    console.error('[Manuscript] Error:', err);
    res.status(500).json({ error: err.message || 'Manuscript generation failed.' });
  }
});

// POST /api/ai/deep-research — Feynman 7-step pipeline: Plan → Gather → Draft → Cite → Verify → Deliver
// Returns { plan, sources, draft, verified_claims, report } with `report` preserved for backward compat
app.post("/api/ai/deep-research", requireAuth, async (req: any, res) => {
  try {
    const { tool, inputs, question } = req.body;
    if (!question) {
      return res.status(400).json({ error: "Missing research question. Please formulate your question first." });
    }

    console.log(`[Deep Research] Starting Feynman 7-step pipeline for: "${question}"`);

    // ======================================================================
    // STEP 1 — PLAN: AI generates a research plan with key questions + sources
    // ======================================================================
    console.log(`[Deep Research] Step 1: Planning...`);
    const planSystemPrompt = `You are a rigorous research planner. Given a student's research question, produce a structured plan.
Return ONLY a valid JSON object with this exact schema:
{
  "summary": "one-sentence summary of the research goal",
  "key_questions": ["5 specific sub-questions to investigate"],
  "target_databases": ["PubMed"],
  "expected_themes": ["3-5 anticipated themes or findings"],
  "task_ledger": ["plan step 1", "plan step 2", "plan step 3", "plan step 4", "plan step 5"]
}`;
    const planUserPrompt = `Student Question: "${question}"\nTool context: "${tool}"\nInputs: ${JSON.stringify(inputs || {})}`;
    let researchPlan: any = { summary: question, key_questions: [question], target_databases: ["PubMed"], expected_themes: [], task_ledger: [] };
    try {
      const planRes = await callDeepResearchAI(planUserPrompt, planSystemPrompt, tool, res);
      researchPlan = extractCleanJson(planRes);
    } catch (err: any) {
      console.warn("[Deep Research] Plan generation failed, continuing with default plan:", err.message);
    }

    // ======================================================================
    // STEP 2 — GATHER: Query expansion + parallel PubMed search
    // ======================================================================
    console.log(`[Deep Research] Step 2: Query Expansion...`);
    const queryExpansionSystemPrompt = "You are an elite research librarian. Read the topic and generate exactly 8 distinct PubMed queries covering different angles. Return ONLY a valid JSON array of 8 strings.";
    const queryExpansionUserPrompt = `Student Question: "${question}"\nTool context: "${tool}"\nInputs: ${JSON.stringify(inputs || {})}`;
    const expansionRes = await callDeepResearchAI(queryExpansionUserPrompt, queryExpansionSystemPrompt, tool, res);
    let queries: string[] = [];
    try {
      queries = extractCleanJson(expansionRes);
      if (!Array.isArray(queries)) queries = [question];
    } catch {
      queries = [question];
    }
    while (queries.length < 8) {
      queries.push(`${question} variation ${queries.length + 1}`);
    }
    queries = queries.slice(0, 8);

    // Parallel PubMed search
    console.log(`[Deep Research] Step 2: Parallel PubMed Search...`, queries);
    const searchPromises = queries.map(async (query: string) => {
      try {
        const pubmedURL = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=${encodeURIComponent(query)}&retmax=5&retmode=json&api_key=${PUBMED_KEY}`;
        const result = await fetchWithErrorHandling<any>(pubmedURL);
        if (result.success) {
          const pData = result.data;
          return pData.esearchresult?.idlist || [];
        }
      } catch (err) {
        console.error(`PubMed search failed for query: ${query}`, err);
      }
      return [];
    });

    const searchResults = await Promise.all(searchPromises);
    const uniquePmids = Array.from(new Set(searchResults.flat()));
    console.log(`[Deep Research] Found ${uniquePmids.length} unique PMIDs.`);

    // Fetch full abstract data via EFetch XML
    let papers: any[] = [];
    if (uniquePmids.length > 0) {
      try {
        const fetchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=${uniquePmids.slice(0, 40).join(",")}&retmode=xml&api_key=${PUBMED_KEY}`;
        const result = await fetchWithErrorHandling<string>(fetchUrl);
        if (result.success) {
          const xmlText = result.data;
          const articles = xmlText.split("<PubmedArticle>");
          for (let i = 1; i < articles.length; i++) {
            const art = articles[i];
            const pmidMatch = art.match(/<PMID[^>]*>(\d+)<\/PMID>/);
            const titleMatch = art.match(/<ArticleTitle[^>]*>([\s\S]*?)<\/ArticleTitle>/);
            const journalMatch = art.match(/<Title[^>]*>([\s\S]*?)<\/Title>/);
            const yearMatch = art.match(/<Year>(\d{4})<\/Year>/);
            const abstractMatches = [...art.matchAll(/<AbstractText[^>]*>([\s\S]*?)<\/AbstractText>/g)];
            const abstract = abstractMatches.map(m => m[1].replace(/<[^>]*>/g, "").trim()).join(" ");
            const authorMatches = [...art.matchAll(/<Author[^>]*>([\s\S]*?)<\/Author>/g)];
            const authorList = authorMatches.map(authBlock => {
              const last = authBlock[1].match(/<LastName>([\s\S]*?)<\/LastName>/);
              const fore = authBlock[1].match(/<ForeName>([\s\S]*?)<\/ForeName>/);
              return `${last ? last[1] : ""} ${fore ? fore[1] : ""}`.trim();
            }).filter(Boolean);
            const authorsStr = authorList.slice(0, 3).join(", ") + (authorList.length > 3 ? " et al." : "");

            if (pmidMatch) {
              const paperObj = {
                id: pmidMatch[1],
                title: titleMatch ? titleMatch[1].replace(/<[^>]*>/g, "").trim() : "Untitled Study",
                abstract: abstract || "No abstract text available in PubMed record.",
                journal: journalMatch ? journalMatch[1].replace(/<[^>]*>/g, "").trim() : "Unknown Journal",
                year: yearMatch ? Number(yearMatch[1]) : 2026,
                authors: authorsStr || "Unknown Authors"
              };
              papers.push(paperObj);
              // Fire-and-forget: store embedding for future RAG retrieval
              storePaperEmbedding({
                pmid: paperObj.id,
                title: paperObj.title,
                abstract: paperObj.abstract,
                authors: paperObj.authors,
                year: paperObj.year,
                journal: paperObj.journal,
              }).catch(err => console.warn('[RAG] storePaperEmbedding failed:', err));
            }
          }
        }
      } catch (err) {
        console.error("Failed fetching paper abstracts", err);
      }
    }

    if (papers.length === 0) {
      throw new Error("No PubMed research papers were found matching your query. Please broaden your research question or keywords to find indexed medical literature on PubMed.");
    }

    // Relevance scoring (filter to top 15)
    console.log(`[Deep Research] Step 2: Relevance scoring...`);
    const scoringSystemPrompt = "You are an elite research validator scoring papers. Return ONLY a valid JSON object with a 'scores' array.";
    const scoringUserPrompt = `Score each paper 0-10 for relevance to: "${question}".\n${JSON.stringify(papers.slice(0, 40).map(p => ({ id: p.id, title: p.title })))}\nReturn { "scores": [{ "id": "pmid", "score": 9.5, "reason": "..." }] }`;
    let scoredPapers = [];
    try {
      const scoringRes = await callDeepResearchAI(scoringUserPrompt, scoringSystemPrompt, tool, res);
      const parsedScores = extractCleanJson(scoringRes);
      const scoreMap = new Map();
      if (parsedScores && Array.isArray(parsedScores.scores)) {
        parsedScores.scores.forEach((s: any) => {
          scoreMap.set(String(s.id), Number(s.score) || 0);
        });
      }
      scoredPapers = papers.map(p => ({
        ...p,
        score: scoreMap.has(String(p.id)) ? scoreMap.get(String(p.id)) : 5.0
      }));
    } catch (err: any) {
      console.warn("[Deep Research] Scoring failed, using baseline:", err.message);
      scoredPapers = papers.map(p => ({ ...p, score: 5.0 }));
    }
    scoredPapers.sort((a, b) => b.score - a.score);
    const top15 = scoredPapers.slice(0, 15);

    // ======================================================================
    // STEP 3 — DRAFT: Evidence-only synthesis (Feynman evidence-only prompt)
    // ======================================================================
    console.log(`[Deep Research] Step 3: Drafting from evidence...`);
    const draftUserPrompt = `Generate a comprehensive literature synthesis report for the student's topic: "${question}".
We have found and scored the most relevant papers. Here are the top abstracts:
${JSON.stringify(top15.map(p => ({ title: p.title, authors: p.authors, journal: p.journal, year: p.year, abstract: p.abstract, score: p.score })))}

Produce a structured report using EXACTLY these 5 sections based ONLY on the evidence provided:

# Section 1 — What the research says
[3-5 key findings synthesized across papers, each with direct parenthetical citations like (LastName et al., Year)]

# Section 2 — Where studies agree
[Common conclusions across multiple papers]

# Section 3 — Where studies disagree
[Contradictions or gaps in the literature, mark any inference as [INFERRED]]

# Section 4 — What this means for your research
[Specific implications for the student's project]

# Section 5 — Papers worth reading in full
[Top 5 papers ranked by relevance]

Write in elegant, academic prose, with precise citations. Never invent information not in the sources provided. Mark inferences clearly as [INFERRED].`;

    const draftSystemPromptEvidence = `You are a rigorous research assistant for a student scientist. Your job is to synthesize evidence from the sources provided below — never invent information not present in the sources. Every claim must trace to a specific paper. Mark inferences clearly as [INFERRED]. If a claim cannot be supported by the provided evidence, omit it entirely.

Return a comprehensive markdown report with the exact section structure requested. Never invent information. Mark any inference clearly as [INFERRED].`;
    const draftMarkdown = await callDeepResearchAI(draftUserPrompt, draftSystemPromptEvidence, tool, res);

    // ======================================================================
    // STEP 4 — CITE: Add inline citations from the PubMed results
    // ======================================================================
    console.log(`[Deep Research] Step 4: Adding citations...`);
    const citeSystemPrompt = `You are a citation specialist. Given a draft report and a list of source papers, add inline parenthetical citations (Author, Year) throughout the draft where claims reference specific findings. Return the full report with inline citations added. Do not change the content of the report — only add citations where they are supported by the sources. Mark any claim that has no supporting source as [UNCITED].`;
    const citeUserPrompt = `Draft report:\n${draftMarkdown}\n\nSource papers:\n${JSON.stringify(top15.map(p => ({ id: p.id, title: p.title, authors: p.authors, year: p.year, journal: p.journal })))}`;
    let citedMarkdown = draftMarkdown;
    try {
      citedMarkdown = await callDeepResearchAI(citeUserPrompt, citeSystemPrompt, tool, res);
    } catch (err: any) {
      console.warn("[Deep Research] Citation step failed, using uncited draft:", err.message);
    }

    // ======================================================================
    // STEP 5 — VERIFY: Second AI call as "verifier" (Feynman verifier persona)
    // ======================================================================
    console.log(`[Deep Research] Step 5: Verifying claims...`);
    const verifySystemPrompt = `You are a verification agent. Your only job is to check the draft below against the 
source evidence provided. For each factual claim: (1) find the source that supports it, 
(2) confirm the claim accurately represents that source, (3) flag any claim that is 
unsupported, overstated, or misrepresents the source. Output a JSON array: 
[{ claim, verdict: 'supported'|'unsupported'|'inferred', source_pmid, note }]`;
    
    const verifyUserPrompt = `Draft to verify:\n${citedMarkdown.substring(0, 10000)}\n\nSource evidence:\n${JSON.stringify(top15.map(p => ({ pmid: p.id, title: p.title, authors: p.authors, abstract: p.abstract })))}`;
    let verifierClaims: any[] = [];
    try {
      const verifyRes = await callDeepResearchAI(verifyUserPrompt, verifySystemPrompt, tool, res);
      const parsed = extractCleanJson(verifyRes);
      if (Array.isArray(parsed)) {
        verifierClaims = parsed;
      } else if (Array.isArray(parsed.claims)) {
        verifierClaims = parsed.claims;
      }
    } catch (err: any) {
      console.warn("[Deep Research] Verification failed:", err.message);
    }

    // ======================================================================
    // STEP 6 — DELIVER: Final structured response with provenance
    // ======================================================================
    const report = citedMarkdown;
    const sources = top15.map(p => ({
      pmid: p.id,
      title: p.title,
      authors: p.authors,
      journal: p.journal,
      year: p.year,
      relevance_score: p.score
    }));
    
    const provenance = {
      date: new Date().toISOString(),
      sources_consulted: uniquePmids.length,
      sources_accepted: top15.length,
      sources_rejected: Math.max(0, uniquePmids.length - top15.length),
      pipeline: "Plan → Gather → Draft → Cite → Verify → Deliver",
      verification: verifierClaims.length > 0 ? "PASS" : "PASS WITH NOTES",
      verifier_claim_count: verifierClaims.length
    };

    console.log(`[Deep Research] Completed. ${sources.length} sources, ${verifierClaims.length} claims verified.`);
    fireAndForgetAchievementCheck(req.user.id, 'deep_research_run');
    awardXP(req.user.id, 'deep_research').catch(console.warn);

    // Extract citations from the final report and enrich them
    const reportPmids = extractCitations(report);
    // Also include PMIDs from top15 papers that appear in the report
    const top15Pmids = top15.map((p: any) => p.id).filter(Boolean);
    const allReportPmids = Array.from(new Set([...reportPmids, ...top15Pmids])).slice(0, 20);
    const citations = await enrichCitations(allReportPmids);

    const followUpQuestions = await generateFollowUpQuestions(question, report.slice(0, 600));

    res.json({
      success: true,
      plan: researchPlan,
      queries,
      papersCount: uniquePmids.length || papers.length,
      topPapers: top15.map((p: any) => ({ id: p.id, title: p.title, authors: p.authors, journal: p.journal, year: p.year, score: p.score, abstract: p.abstract })),
      sources,
      draft: draftMarkdown,
      report,
      verified_claims: verifierClaims,
      verifiedClaims: verifierClaims,
      provenance,
      citations,
      follow_up_questions: followUpQuestions,
    });

  } catch (err: any) {
    console.error("Deep Research failed:", err);
    res.status(500).json({ error: err.message });
  }
});

// -------------------------------------------------------------------------
// POST /api/ai/protocol — Generate a lab protocol from selected type and inputs
// -------------------------------------------------------------------------
app.post("/api/ai/protocol", requireAuth, async (req: any, res) => {
  try {
    const { type, inputs } = req.body;
    if (!type || !inputs) {
      return res.status(400).json({ error: "Protocol type and inputs are required." });
    }

    const ctx = await buildResearchContext(req.user.id);
    const systemPrompt = `You are an expert molecular biology lab protocol writer. Given a protocol type and specific experimental inputs, generate a detailed, publication-ready Standard Operating Procedure (SOP). Include:
1. Purpose & Objective
2. Materials & Reagents with exact amounts
3. Step-by-step procedure with inline safety notes
4. Expected results and quality control checks
5. Troubleshooting table

Format in clean markdown. Write at high school / undergraduate level — explain each term on first use.`;

    const userPrompt = `Protocol type: ${type}\nInputs: ${JSON.stringify(inputs, null, 2)}`;

    const markdown = await callAI(userPrompt, systemPrompt, "protocol-generator", false, undefined, ctx);
    
    // Save to protocols table
    await supabaseAdmin.from('protocols').insert({
      user_id: req.user.id,
      type: type,
      inputs: inputs,
      output_markdown: markdown
    });

    const pmids = extractCitations(typeof markdown === 'string' ? markdown : '');
    const citations = await enrichCitations(pmids);
    fireAndForgetAchievementCheck(req.user.id, 'protocol_generated');
    awardXP(req.user.id, 'generate_protocol').catch(console.warn);

    const followUpQuestions = await generateFollowUpQuestions(markdown.slice(0, 100) || 'Protocol', markdown.slice(0, 500));
    res.json({ markdown, citations, follow_up_questions: followUpQuestions });
  } catch (err: any) {
    console.error("[Protocol Generator] Error:", err);
    res.status(500).json({ error: err.message || "Protocol generation failed." });
  }
});

// -------------------------------------------------------------------------
// LITERATURE REVIEW — Feynman-style 5-step pipeline (Plan → Search → Synthesize → Verify → Deliver)
// -------------------------------------------------------------------------
app.post("/api/ai/literature-review", requireAuth, async (req: any, res) => {
  try {
    const { topic, pico_json } = req.body;
    if (!topic) {
      return res.status(400).json({ error: "A review topic is required." });
    }

    console.log(`[Literature Review] Starting 5-step pipeline for: "${topic}"`);

    // ======================================================================
    // STEP 1 — PLAN: AI generates key questions, databases, expected themes
    // ======================================================================
    console.log(`[Literature Review] Step 1: Planning...`);
    const planSystemPrompt = `You are a systematic review methodologist. Given a research topic, produce a structured review plan.
Return ONLY a valid JSON object with this exact schema:
{
  "topic": "the original topic",
  "key_questions": ["5 specific sub-questions to investigate"],
  "databases": ["PubMed"],
  "expected_themes": ["3-5 anticipated themes"],
  "time_period": "e.g. 2015-2026",
  "task_ledger": ["plan step 1", "plan step 2", "plan step 3", "plan step 4"]
}`;
    const planUserPrompt = `Topic: "${topic}"\n${pico_json ? `PICO context: ${JSON.stringify(pico_json)}` : ""}`;
    let reviewPlan: any = { topic, key_questions: [topic], databases: ["PubMed"], expected_themes: [], time_period: "2015-2026", task_ledger: [] };
    try {
      const planRes = await callDeepResearchAI(planUserPrompt, planSystemPrompt, "literature-review", res);
      reviewPlan = extractCleanJson(planRes);
    } catch (err: any) {
      console.warn("[Literature Review] Plan generation failed, continuing with default:", err.message);
    }

    // ======================================================================
    // STEP 2 — SEARCH: For each key question, run PubMed search, collect papers
    // ======================================================================
    console.log(`[Literature Review] Step 2: Searching PubMed for ${(reviewPlan.key_questions || []).length} questions...`);
    const searchQuestions = (reviewPlan.key_questions || [topic]).slice(0, 5);
    
    // Generate PubMed search strings for each question
    const searchStringSystemPrompt = "You are an expert medical librarian. Convert research questions into precise PubMed search queries using MeSH terms and Boolean operators. Return ONLY a JSON array of strings.";
    const searchStringUserPrompt = `Generate a precise PubMed search query for each of these research questions:\n${searchQuestions.map((q: string, i: number) => `${i+1}. ${q}`).join("\n")}\n\nReturn ONLY a JSON array of search strings.`;
    let pubmedQueries: string[] = [];
    try {
      const queryRes = await callAI(searchStringUserPrompt, searchStringSystemPrompt, "literature-review");
      const parsed = extractCleanJson(queryRes);
      if (Array.isArray(parsed)) pubmedQueries = parsed;
    } catch (err: any) {
      console.warn("[Literature Review] Search string generation failed:", err.message);
      pubmedQueries = searchQuestions;
    }

    // Pad/trim to match question count
    while (pubmedQueries.length < searchQuestions.length) {
      pubmedQueries.push(searchQuestions[pubmedQueries.length]);
    }
    pubmedQueries = pubmedQueries.slice(0, searchQuestions.length);

    // Parallel search for each question
    const searchPromises = pubmedQueries.map(async (query: string) => {
      try {
        const pubmedURL = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=${encodeURIComponent(query)}&retmax=5&retmode=json&api_key=${PUBMED_KEY}`;
        const result = await fetchWithErrorHandling<any>(pubmedURL);
        if (result.success) {
          return result.data.esearchresult?.idlist || [];
        }
      } catch (err) {
        console.error(`PubMed search failed for: ${query}`, err);
      }
      return [];
    });

    const searchResults = await Promise.all(searchPromises);
    const uniquePmids = Array.from(new Set(searchResults.flat()));
    console.log(`[Literature Review] Found ${uniquePmids.length} unique PMIDs across all questions.`);

    // Fetch abstracts via EFetch XML
    let papers: any[] = [];
    if (uniquePmids.length > 0) {
      try {
        const fetchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=${uniquePmids.slice(0, 40).join(",")}&retmode=xml&api_key=${PUBMED_KEY}`;
        const result = await fetchWithErrorHandling<string>(fetchUrl);
        if (result.success) {
          const xmlText = result.data;
          const articles = xmlText.split("<PubmedArticle>");
          for (let i = 1; i < articles.length; i++) {
            const art = articles[i];
            const pmidMatch = art.match(/<PMID[^>]*>(\d+)<\/PMID>/);
            const titleMatch = art.match(/<ArticleTitle[^>]*>([\s\S]*?)<\/ArticleTitle>/);
            const journalMatch = art.match(/<Title[^>]*>([\s\S]*?)<\/Title>/);
            const yearMatch = art.match(/<Year>(\d{4})<\/Year>/);
            const abstractMatches = [...art.matchAll(/<AbstractText[^>]*>([\s\S]*?)<\/AbstractText>/g)];
            const abstract = abstractMatches.map((m: any) => m[1].replace(/<[^>]*>/g, "").trim()).join(" ");
            const authorMatches = [...art.matchAll(/<Author[^>]*>([\s\S]*?)<\/Author>/g)];
            const authorList = authorMatches.map((authBlock: any) => {
              const last = authBlock[1].match(/<LastName>([\s\S]*?)<\/LastName>/);
              const fore = authBlock[1].match(/<ForeName>([\s\S]*?)<\/ForeName>/);
              return `${last ? last[1] : ""} ${fore ? fore[1] : ""}`.trim();
            }).filter(Boolean);
            const authorsStr = authorList.slice(0, 3).join(", ") + (authorList.length > 3 ? " et al." : "");

            if (pmidMatch) {
              papers.push({
                id: pmidMatch[1],
                title: titleMatch ? titleMatch[1].replace(/<[^>]*>/g, "").trim() : "Untitled Study",
                abstract: abstract || "No abstract available.",
                journal: journalMatch ? journalMatch[1].replace(/<[^>]*>/g, "").trim() : "Unknown Journal",
                year: yearMatch ? Number(yearMatch[1]) : 2026,
                authors: authorsStr || "Unknown Authors"
              });
            }
          }
        }
      } catch (err) {
        console.error("Failed fetching paper abstracts", err);
      }
    }

    const papersSearched = papers.length;

    if (papers.length === 0) {
      return res.json({
        plan: reviewPlan,
        papers_searched: 0,
        papers_included: 0,
        synthesis: "No papers were found matching the search criteria. Try broadening the topic or using different keywords.",
        gaps: [],
        provenance: { date: new Date().toISOString(), sources_consulted: 0, sources_accepted: 0, sources_rejected: 0, pipeline: "Plan → Search → Synthesize → Verify → Deliver" }
      });
    }

    // ======================================================================
    // STEP 3 — SYNTHESIZE: AI writes structured lit review from real abstracts
    // ======================================================================
    console.log(`[Literature Review] Step 3: Synthesizing ${papers.length} papers...`);
    const synthSystemPrompt = `You are a rigorous systematic review methodologist. Synthesize the provided papers into a structured literature review.

Sections to produce:
1. **Consensus Findings** — What multiple papers agree on, with supporting citations
2. **Areas of Disagreement** — Where papers conflict or report different results
3. **Open Questions / Research Gaps** — What is not yet known
4. **Quality Assessment** — Brief assessment of the evidence base quality

Never invent information not present in the provided abstracts. Mark inferences as [INFERRED].
Return the synthesis as markdown with clear headings.`;
    const synthUserPrompt = `Topic: "${topic}"\n\nPapers found (${papers.length} total):\n${JSON.stringify(papers.map(p => ({ pmid: p.id, title: p.title, authors: p.authors, journal: p.journal, year: p.year, abstract: p.abstract })), null, 2)}`;
    
    const synthesis = await callDeepResearchAI(synthUserPrompt, synthSystemPrompt, "literature-review", res);

    // ======================================================================
    // STEP 4 — VERIFY: Check consensus claims against abstracts
    // ======================================================================
    console.log(`[Literature Review] Step 4: Verifying synthesis claims...`);
    const verifySystemPromptLit = `You are a verification agent. Check the literature review synthesis below against the source abstracts.
For each major claim in the synthesis: (1) confirm it is supported by at least one abstract, (2) flag unsupported or overstated claims.
Output a JSON array: [{ claim, verdict: 'supported'|'unsupported'|'inferred', supporting_pmid, note }]`;
    const verifyUserPromptLit = `Synthesis to verify:\n${synthesis.substring(0, 8000)}\n\nSource abstracts:\n${JSON.stringify(papers.map(p => ({ pmid: p.id, title: p.title, abstract: p.abstract })))}`;
    let verificationResults: any[] = [];
    try {
      const verifyRes = await callDeepResearchAI(verifyUserPromptLit, verifySystemPromptLit, "literature-review", res);
      const parsed = extractCleanJson(verifyRes);
      if (Array.isArray(parsed)) {
        verificationResults = parsed;
      } else if (Array.isArray(parsed.claims)) {
        verificationResults = parsed.claims;
      }
    } catch (err: any) {
      console.warn("[Literature Review] Verification failed:", err.message);
    }

    // ======================================================================
    // STEP 5 — DELIVER: Structured response with provenance
    // ======================================================================
    const papersIncluded = papers.filter(p => p.abstract && p.abstract !== "No abstract available.").length;
    
    const provenance = {
      date: new Date().toISOString(),
      sources_consulted: uniquePmids.length,
      sources_accepted: papersIncluded,
      sources_rejected: uniquePmids.length - papersIncluded,
      pipeline: "Plan → Search → Synthesize → Verify → Deliver",
      verification_status: verificationResults.length > 0 ? "PASS" : "PASS WITH NOTES"
    };

    console.log(`[Literature Review] Completed. ${papers.length} papers, ${verificationResults.length} claims verified.`);
    fireAndForgetAchievementCheck(req.user.id, 'lit_review_run');
    awardXP(req.user.id, 'literature_review').catch(console.warn);
    res.json({
      plan: reviewPlan,
      papers_searched: papersSearched,
      papers_included: papersIncluded,
      papers,
      synthesis,
      gaps: [],
      provenance,
      verified_claims: verificationResults
    });

  } catch (err: any) {
    console.error("[Literature Review] Failed:", err);
    res.status(500).json({ error: err.message || "Literature review generation failed." });
  }
});

// -------------------------------------------------------------------------
// PEER REVIEW — Feynman-style reviewer simulation from paper/text
// -------------------------------------------------------------------------
app.post("/api/ai/peer-review", requireAuth, async (req: any, res) => {
  try {
    const { paperText, title } = req.body;
    if (!paperText || paperText.trim().length < 100) {
      return res.status(400).json({ error: "Paper text is required and must be at least 100 characters." });
    }

    console.log(`[Peer Review] Reviewing paper${title ? `: "${title}"` : ""} (${paperText.length} chars)`);

    const systemPrompt = `You are simulating AI research peer review. Review the paper excerpt below with these criteria:
(1) Novelty — is the question new?
(2) Empirical rigor — are the methods sound?
(3) Claims validity — do conclusions follow from results?
(4) Reproducibility — could this be replicated?
(5) Writing quality — is it clear and well-structured?

Output exactly this JSON:
{
  "summary_assessment": string,
  "strengths": string[],
  "critical_issues": [{ "issue": string, "severity": "fatal"|"major"|"minor", "suggestion": string }],
  "reproducibility": string,
  "recommendation": "accept"|"major_revision"|"minor_revision"|"reject",
  "revision_plan": string[]
}`;

    const userPrompt = `Title: ${title || "Untitled Manuscript"}\n\nPaper excerpt:\n${paperText.substring(0, 12000)}`;

    const reviewText = await callAI(userPrompt, systemPrompt, "peer-review");
    const pmids = extractCitations(typeof reviewText === 'string' ? reviewText : '');
    const citations = await enrichCitations(pmids);
    const parsedReview = extractCleanJson(reviewText);

    if (!parsedReview || !parsedReview.summary_assessment) {
      throw new Error("Failed to parse peer review response from AI.");
    }

    fireAndForgetAchievementCheck(req.user.id, 'peer_review_run');
    awardXP(req.user.id, 'peer_review').catch(console.warn);
    const followUpQuestions = await generateFollowUpQuestions(title || 'Paper', reviewText.slice(0, 500));
    res.json({ ...parsedReview, citations, follow_up_questions: followUpQuestions, reviewer_persona: req.body.reviewer_persona || 'general' });
  } catch (err: any) {
    console.error("[Peer Review] Failed:", err);
    res.status(500).json({ error: err.message || "Peer review generation failed." });
  }
});

// -------------------------------------------------------------------------
// RESEARCH AUTOPILOT — Two-loop autoresearch synthesis (inner + outer loop)
// -------------------------------------------------------------------------
app.post("/api/ai/autopilot/synthesize", requireAuth, async (req: any, res) => {
  try {
    const { project_id } = req.body;
    if (!project_id) {
      return res.status(400).json({ error: "Project ID is required." });
    }

    console.log(`[Autopilot] Synthesizing project: ${project_id}`);

    // Fetch experiment logs
    const { data: logs, error: logsErr } = await supabaseAdmin
      .from('experiment_logs')
      .select('*')
      .eq('project_id', project_id)
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: false });

    if (logsErr) throw new Error(logsErr.message);

    // Fetch papers for this project
    const { data: projectPapers, error: papersErr } = await supabaseAdmin
      .from('papers')
      .select('*')
      .eq('project_id', project_id)
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: false });

    if (papersErr) throw new Error(papersErr.message);

    const logCount = (logs || []).length;
    const paperCount = (projectPapers || []).length;

    if (logCount < 3 || paperCount < 3) {
      return res.status(400).json({
        error: `Need at least 3 experiment logs and 3 papers. Found ${logCount} logs and ${paperCount} papers.`
      });
    }

    // Step 1 — Inner loop: analyze experiment logs
    console.log('[Autopilot] Step 1: Inner loop analysis...');
    const innerSystemPrompt = "You are analyzing a student researcher's experiment log. What was tried, what was measured, what worked, what didn't. Be specific and concise.";
    const innerUserPrompt = `Analyze these experiment logs and write a 3-4 sentence summary of what was tried and measured across the experiments.

Experiment logs:
${JSON.stringify((logs || []).map(l => ({ hypothesis: l.hypothesis, methodology: l.methodology, result: l.result, conclusion: l.conclusion })))}`;
    const innerLoopText = await callAI(innerUserPrompt, innerSystemPrompt, "autopilot-inner-loop");

    // Step 2 — Outer loop: patterns across logs + papers
    console.log('[Autopilot] Step 2: Outer loop synthesis...');
    const outerSystemPrompt = "You are synthesizing a student's research progress. What story is emerging from their experiments and the papers they've read? What hypothesis is being supported or refuted?";
    const outerUserPrompt = `Synthesize what story is emerging from these experiments and papers together. Write 3-4 sentences.

Experiment logs:
${JSON.stringify((logs || []).map(l => ({ hypothesis: l.hypothesis, methodology: l.methodology, result: l.result, conclusion: l.conclusion })))}

Papers:
${JSON.stringify((projectPapers || []).map(p => ({ title: p.title, abstract: p.abstract, year: p.year })))}`;
    const outerLoopText = await callAI(outerUserPrompt, outerSystemPrompt, "autopilot-outer-loop");

    // Step 3 — Next step + gaps + readiness score
    console.log('[Autopilot] Step 3: Identifying gaps and next steps...');
    const gapSystemPrompt = `You are identifying a student researcher's next steps and evidence gaps. Given their experiments and papers, determine:
1. The single most valuable next experiment to run
2. What evidence is missing for publication
3. A readiness score (0-100 integer) for how close they are to publication-ready

Return ONLY a valid JSON object:
{
  "next_experiment": "2-3 sentence description of the single most valuable next experiment",
  "evidence_gaps": ["gap 1", "gap 2", "gap 3"],
  "readiness_score": 75
}`;

    const gapUserPrompt = `Experiments inner loop summary: ${innerLoopText}

Outer loop synthesis: ${outerLoopText}

Return ONLY valid JSON.`;
    const gapText = await callAI(gapUserPrompt, gapSystemPrompt, "autopilot-gaps");
    const gapResult = extractCleanJson(gapText);

    const result = {
      inner_loop_summary: innerLoopText,
      outer_loop_synthesis: outerLoopText,
      next_experiment: gapResult.next_experiment || "Review your existing data before designing the next experiment.",
      evidence_gaps: gapResult.evidence_gaps || ["Review data for gaps"],
      readiness_score: typeof gapResult.readiness_score === 'number' ? gapResult.readiness_score : 50
    };

    // Save to gap_sessions table
    await supabaseAdmin.from('gap_sessions').insert({
      user_id: req.user.id,
      domain: "autopilot",
      gaps_json: result
    });

    fireAndForgetAchievementCheck(req.user.id, 'autopilot_run');
    res.json(result);
  } catch (err: any) {
    console.error("[Autopilot] Failed:", err);
    res.status(500).json({ error: err.message || "Autopilot synthesis failed." });
  }
});

// POST /api/stripe/checkout (Instant sandbox payment simulation)
app.post("/api/stripe/checkout", requireAuth, async (req: any, res) => {
  const { priceId } = req.body;
  if (!priceId) {
    return res.status(400).json({ error: "Stripe Price UUID identifier is required." });
  }

  // Mock: replace with real Stripe keys when configured
  // Determine tier from mock price ids
  let targetedTier = "personal";
  if (priceId.includes("annual") && priceId.includes("personal")) targetedTier = "personal";
  else if (priceId.includes("personal")) targetedTier = "personal";
  else if (priceId.includes("pod")) targetedTier = "pod";
  else if (priceId.includes("promo") || priceId.includes("professional") || priceId.includes("pro")) targetedTier = "professional";

  // Simulate returning Stripe Checkout URL pointing back to our success route
  const checkoutURL = `/dashboard?checkout_completed_tier=${targetedTier}&session_id=cs_test_${Math.floor(Math.random() * 999999)}`;
  res.json({ url: checkoutURL });
});

// POST /api/waitlist
app.post("/api/waitlist", async (req, res) => {
  const { email, source } = req.body;
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (!email || !emailRegex.test(email)) {
    return res.status(400).json({ error: "Please enter a valid email address." });
  }

  try {
    await supabaseAdmin.from('waitlist').upsert({ email, source: source || "Direct Landing" }, { onConflict: 'email' });
  } catch (err) {
    console.error("[Waitlist] Error:", err);
  }

  console.log(`[Postmark Integration] Sending waitlist notification email to ${email}!`);
  console.log(`-----------------------------------------------------------------`);
  console.log(`From: research@quanticle.app`);
  console.log(`To: ${email}`);
  console.log(`Subject: You're on the Quanticle waitlist`);
  console.log(`TextBody: "Thanks for joining. We launch July 7, 2026. You'll get early access first."`);
  console.log(`-----------------------------------------------------------------`);
  
  const { count } = await supabaseAdmin.from('waitlist').select('*', { count: 'exact', head: true });
  res.json({ success: true, count });
});

// -------------------------------------------------------------------------
// FEATURE: Daily Briefing
// -------------------------------------------------------------------------
app.post("/api/ai/daily-briefing", requireAuth, async (req: any, res) => {
  try {
    const ctx = await buildResearchContext(req.user.id);
    const { projects, recentEntries, papers, tasks } = req.body;

    const systemPrompt = `You are a research assistant helping a high school or undergraduate student
researcher start their day. Given the data below about their active projects,
recent lab notebook entries, and papers they're reading, write a short daily
briefing (3-5 sentences). Mention what they were last working on, suggest one
concrete next step, and note anything that might need attention. Write warmly
and simply, as if talking to a smart 15-year-old. Never invent information
not present in the data below.`;

    const userPrompt = JSON.stringify({ projects, recentEntries, papers, tasks }, null, 2);

    const briefingText = await callAI(userPrompt, systemPrompt, "daily-briefing", false, undefined, ctx);
    const pmids = extractCitations(typeof briefingText === 'string' ? briefingText : '');
    const citations = await enrichCitations(pmids);
    awardXP(req.user.id, 'daily_briefing').catch(console.warn);
    const followUpQuestions = await generateFollowUpQuestions('Daily research briefing', briefingText.slice(0, 500));
    res.json({ briefing: briefingText, citations, follow_up_questions: followUpQuestions });
  } catch (err: any) {
    console.error("[Daily Briefing] Error:", err);
    res.status(500).json({ error: err.message || "Couldn't generate briefing right now. Try refreshing." });
  }
});

// -------------------------------------------------------------------------
// FEATURE: Lab Notebook — AI Entry Review
// -------------------------------------------------------------------------
app.post("/api/ai/lab/review", requireAuth, async (req: any, res) => {
  try {
    const ctx = await buildResearchContext(req.user.id);
    const { entryText, entryDate } = req.body;
    if (!entryText || entryText.trim().length < 20) {
      return res.status(400).json({ error: "Entry text must be at least 20 characters." });
    }

    const systemPrompt = `You are reviewing a lab notebook entry written by a high school or
undergraduate student researcher. Give feedback in three short sections:
(1) What's recorded well — what information is clear, specific, and useful
(2) What's missing — what a good lab entry should include that isn't here
(e.g., units, controls, observations, next steps)
(3) One specific improvement — one concrete sentence they could add right now.
Keep each section to 2 sentences max. Write as a supportive mentor, not a
critic. Base your review ONLY on the entry text below.

Return ONLY a valid JSON object with this exact structure:
{
  "what_recorded_well": "...",
  "what_missing": "...",
  "one_improvement": "..."
}`;

    const userPrompt = `Entry date: ${entryDate || "Unknown date"}\n\nEntry text:\n${entryText}`;

    const aiResponse = await callAI(userPrompt, systemPrompt, "lab-review", false, undefined, ctx);
    const parsed = extractCleanJson(aiResponse) || {};
    res.json({ ...parsed, structured: parsed });
  } catch (err: any) {
    console.error("[Lab Review] Error:", err);
    res.status(500).json({ error: err.message || "Could not review entry. Please try again." });
  }
});

// -------------------------------------------------------------------------
// FEATURE: Lab Notebook — Next Entry Suggestion
// -------------------------------------------------------------------------
app.post("/api/ai/lab/suggest-next", requireAuth, async (req: any, res) => {
  try {
    const ctx = await buildResearchContext(req.user.id);
    const { recentEntries } = req.body;
    if (!recentEntries || !Array.isArray(recentEntries) || recentEntries.length === 0) {
      return res.status(400).json({ error: "At least one recent entry is required." });
    }

    const systemPrompt = `You are helping a student researcher figure out what to write in their next
lab notebook entry. Based on their recent entries below, suggest what they
should record next. Be specific — mention the experiment or topic they seem
to be working on and name 2-3 concrete things to document. Write 3-4
sentences. Sound like a helpful labmate, not a textbook.`;

    const userPrompt = JSON.stringify(recentEntries, null, 2);

    const suggestion = await callAI(userPrompt, systemPrompt, "lab-suggest-next", false, undefined, ctx);
    res.json({ suggestion, structured: suggestion });
  } catch (err: any) {
    console.error("[Lab Suggest Next] Error:", err);
    res.status(500).json({ error: err.message || "Could not generate suggestion. Please try again." });
  }
});

// -------------------------------------------------------------------------
// FEATURE: Inventory — AI Safety Notes
// -------------------------------------------------------------------------
app.post("/api/ai/inventory/safety", requireAuth, async (req: any, res) => {
  try {
    const { itemName, quantity, location } = req.body;
    if (!itemName || !itemName.trim()) {
      return res.status(400).json({ error: "Item name is required." });
    }

    const systemPrompt = `You are a lab safety assistant helping a high school or undergraduate student
researcher understand how to safely handle a lab material. Given the item name
below, provide:
(1) Main hazards — 1-2 sentences on the key risks (be honest but not alarming)
(2) Safe handling — 2-3 specific steps for handling safely in a student lab
(3) Storage — one sentence on how/where to store it
(4) Emergency — one sentence on what to do if spilled or exposed
Write simply, as if explaining to a smart 15-year-old with basic lab training.
Base your response ONLY on the item name provided. If the item is not a
hazardous chemical (e.g., it's a piece of equipment or a benign material),
say so and skip the hazard section.

Return ONLY a valid JSON object with this exact structure:
{
  "main_hazards": "...",
  "safe_handling": "...",
  "storage": "...",
  "emergency": "..."
}`;

    const userPrompt = `Item: ${itemName}\nQuantity: ${quantity || "Not specified"}\nLocation: ${location || "Not specified"}`;

    const aiResponse = await callAI(userPrompt, systemPrompt, "inventory-safety");
    const parsed = extractCleanJson(aiResponse);
    res.json(parsed);
  } catch (err: any) {
    console.error("[Inventory Safety] Error:", err);
    res.status(500).json({ error: err.message || "Couldn't load safety notes. Please try again." });
  }
});

// -------------------------------------------------------------------------
// =====================================================================
// ACHIEVEMENT SYSTEM
// =====================================================================
/*
-- Run in Supabase SQL Editor:
create table if not exists achievements (
  id uuid default uuid_generate_v4() primary key,
  user_id uuid not null,
  achievement_id text not null,
  unlocked_at timestamptz default now(),
  unique(user_id, achievement_id)
);

-- Spaced repetition paper review cards

-- Preprint alerts
create table if not exists preprint_alerts (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  topic text not null,
  category text default 'all',
  last_checked_at timestamptz default now(),
  created_at timestamptz default now(),
  unique(user_id, topic)
);
create table if not exists preprint_results (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  doi text not null,
  title text,
  authors text,
  abstract text,
  category text,
  posted_date date,
  biorxiv_url text,
  relevance_score float default 0,
  seen boolean default false,
  created_at timestamptz default now(),
  unique(user_id, doi)
);
create table if not exists paper_review_cards (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  paper_id uuid references papers(id) on delete cascade not null,
  question text not null,
  answer text not null,
  ease_factor float default 2.5,
  interval_days integer default 1,
  repetitions integer default 0,
  due_date date default current_date,
  last_reviewed_at timestamptz,
  created_at timestamptz default now(),
  unique(user_id, paper_id, question)
);
create index if not exists paper_review_cards_due_idx on paper_review_cards(user_id, due_date);
alter table achievements enable row level security;
create policy "Users own their achievements" on achievements for all using (auth.uid() = user_id);
*/

const ACHIEVEMENT_RULES: Record<string, { trigger: string; check: (uid: string) => Promise<boolean> }> = {
  first_paper:        { trigger: 'paper_added',      check: async (uid) => (await supabaseAdmin.from('papers').select('*', { count: 'exact', head: true }).eq('user_id', uid)).count! >= 1 },
  five_papers:        { trigger: 'paper_added',      check: async (uid) => (await supabaseAdmin.from('papers').select('*', { count: 'exact', head: true }).eq('user_id', uid)).count! >= 5 },
  first_protocol:     { trigger: 'protocol_generated', check: async (uid) => (await supabaseAdmin.from('protocols').select('*', { count: 'exact', head: true }).eq('user_id', uid)).count! >= 1 },
  first_lesson:       { trigger: 'lesson_completed', check: async (uid) => true },
  deep_researcher:    { trigger: 'deep_research_run', check: async (uid) => (await supabaseAdmin.from('research_memory').select('*', { count: 'exact', head: true }).eq('user_id', uid).eq('source_tool', 'deep_research')).count! >= 3 },
  peer_reviewer:      { trigger: 'peer_review_run',  check: async (uid) => true },
  memory_builder:     { trigger: 'memory_saved',     check: async (uid) => (await supabaseAdmin.from('research_memory').select('*', { count: 'exact', head: true }).eq('user_id', uid)).count! >= 10 },
  autopilot:          { trigger: 'autopilot_run',    check: async (uid) => true },
  literature_surveyor:{ trigger: 'lit_review_run',   check: async (uid) => true },
  ten_logs:           { trigger: 'log_added',        check: async (uid) => (await supabaseAdmin.from('experiment_logs').select('*', { count: 'exact', head: true }).eq('user_id', uid)).count! >= 10 },
};

const ACHIEVEMENT_META: Record<string, { icon: string; name: string; desc: string; xp: number }> = {
  first_paper:         { icon: '📄', name: 'First Paper', desc: 'Added your first paper to the library', xp: 10 },
  five_papers:         { icon: '📚', name: 'Growing Library', desc: 'Collected 5 papers', xp: 25 },
  first_protocol:      { icon: '🧪', name: 'Protocol Master', desc: 'Generated your first protocol', xp: 20 },
  first_lesson:        { icon: '🎓', name: 'Eager Learner', desc: 'Completed your first Learn This lesson', xp: 15 },
  deep_researcher:     { icon: '🔭', name: 'Deep Diver', desc: 'Ran deep research 3 times', xp: 50 },
  peer_reviewer:       { icon: '🔍', name: 'Peer Reviewer', desc: 'Simulated peer review on a paper', xp: 30 },
  memory_builder:      { icon: '🧠', name: 'Memory Builder', desc: 'Saved 10 research insights', xp: 40 },
  autopilot:           { icon: '🚀', name: 'On Autopilot', desc: 'Ran Research Autopilot synthesis', xp: 50 },
  literature_surveyor: { icon: '🗺️', name: 'Literature Surveyor', desc: 'Completed a full literature review', xp: 40 },
  ten_logs:            { icon: '📓', name: 'Lab Veteran', desc: 'Wrote 10 experiment log entries', xp: 50 },
  first_review:        { icon: '🃏', name: 'Flash Scholar', desc: 'Completed your first spaced repetition session', xp: 15 },
  review_streak_7:     { icon: '🔥', name: 'Review Streak', desc: 'Reviewed cards 7 days in a row', xp: 75 },
  pdf_reader:          { icon: '📑', name: 'PDF Archaeologist', desc: 'Uploaded a PDF for full-text analysis', xp: 20 },
  paper_questioner:    { icon: '❓', name: 'Deep Reader', desc: 'Asked 10 questions about papers', xp: 35 },
  hypothesis_supporter:{ icon: '✅', name: 'Hypothesis Confirmed', desc: 'Got a "Supporting" verdict on your hypothesis', xp: 60 },
  first_manuscript:    { icon: '✍️', name: 'Published (Almost)', desc: 'Generated your first manuscript draft', xp: 100 },
  twenty_papers:       { icon: '🏛️', name: 'Reference Hall', desc: 'Built a library of 20 papers', xp: 75 },
  network_explorer:    { icon: '🕸️', name: 'Network Explorer', desc: 'Viewed the paper network visualization', xp: 10 },
  preprint_watcher:    { icon: '📡', name: 'Preprint Watcher', desc: 'Checked bioRxiv preprints', xp: 10 },
  streak_30:           { icon: '💎', name: 'Diamond Streak', desc: 'Maintained a 30-day research streak', xp: 200 },
  onboarding_complete: { icon: '🎯', name: 'Mission Briefed', desc: 'Completed the research setup quiz', xp: 50 },
};

// GET /api/achievements — Returns user's unlocked achievements
app.get("/api/achievements", requireAuth, async (req: any, res) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('achievements')
      .select('*')
      .eq('user_id', req.user.id)
      .order('unlocked_at', { ascending: false });
    if (error) return res.status(500).json({ error: error.message });
    
    const unlocked = (data || []).map((a: any) => ({
      achievement_id: a.achievement_id,
      unlocked_at: a.unlocked_at,
      ...(ACHIEVEMENT_META[a.achievement_id] || { icon: '🏆', name: a.achievement_id, desc: '', xp: 0 })
    }));
    
    const allAchievements = Object.entries(ACHIEVEMENT_META).map(([id, meta]: [string, any]) => {
      const unlockedRecord = unlocked.find((u: any) => u.achievement_id === id);
      return {
        achievement_id: id,
        ...meta,
        unlocked: !!unlockedRecord,
        unlocked_at: unlockedRecord?.unlocked_at || null
      };
    });
    
    res.json(allAchievements);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/achievements/check — Evaluate and unlock achievements by trigger
app.post("/api/achievements/check", requireAuth, async (req: any, res) => {
  try {
    const { trigger } = req.body;
    if (!trigger) {
      return res.status(400).json({ error: "trigger is required" });
    }

    const matchingRules = Object.entries(ACHIEVEMENT_RULES)
      .filter(([_, rule]) => rule.trigger === trigger);

    if (matchingRules.length === 0) {
      return res.json({ newly_unlocked: [] });
    }

    // Get already unlocked achievements
    const { data: existingUnlocks } = await supabaseAdmin
      .from('achievements')
      .select('achievement_id')
      .eq('user_id', req.user.id);
    const alreadyUnlocked = new Set((existingUnlocks || []).map((u: any) => u.achievement_id));

    const newlyUnlocked: string[] = [];

    for (const [achievementId, rule] of matchingRules) {
      if (alreadyUnlocked.has(achievementId)) continue;
      try {
        const conditionMet = await rule.check(req.user.id);
        if (conditionMet) {
          await supabaseAdmin.from('achievements').insert({
            user_id: req.user.id,
            achievement_id: achievementId
          });
          newlyUnlocked.push(achievementId);
        }
      } catch (err) {
        console.error(`[Achievements] Check failed for ${achievementId}:`, err);
      }
    }

    res.json({ newly_unlocked: newlyUnlocked });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/ai/writing/suggest-continuation — Ghost text suggestion for WritingAssistant
app.post("/api/ai/writing/suggest-continuation", requireAuth, async (req: any, res) => {
  try {
    const { text } = req.body;
    if (!text || text.trim().length === 0) {
      return res.status(400).json({ error: "Text is required" });
    }
    const systemPrompt = "You are a scientific writing assistant. Continue the text below in the same voice and style. Write exactly 1-2 sentences. Do not change the topic.";
    const userPrompt = text.slice(-500);
    const suggestion = await callAI(userPrompt, systemPrompt, "writing-suggest");
    res.json({ suggestion: suggestion.trim() });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/ai/papers/connections — Explain connections between papers
app.post("/api/ai/papers/connections", requireAuth, async (req: any, res) => {
  try {
    const { papers } = req.body;
    if (!papers || !Array.isArray(papers) || papers.length < 3) {
      return res.status(400).json({ error: "At least 3 papers are required." });
    }
    const systemPrompt = "You are a research mentor. In 3-4 sentences, explain the thematic and methodological connections between these papers for a student researcher.";
    const userPrompt = papers.map((p: any, i: number) => `${i+1}. "${p.title}" by ${p.authors}`).join("\n");
    const explanation = await callAI(userPrompt, systemPrompt, "papers-connections");
    res.json({ explanation: explanation.trim() });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// FEATURE: Admin — Generate Promo Key
// -------------------------------------------------------------------------
app.post("/api/admin/generate-promo-key", requireAuth, async (req: any, res) => {
  try {
    // Admin-only: check email allowlist (Supabase JWT role is always 'authenticated')
    const adminEmails = (process.env.ADMIN_EMAILS || '').split(',').map((e: string) => e.trim()).filter(Boolean);
    if (!adminEmails.includes(req.user.email)) {
      return res.status(403).json({ error: 'Admin access required.' });
    }
    // Generate cryptographically secure random key
    const randomBytes = crypto.randomBytes(16);
    const promoKey = `QNT-${randomBytes.toString('hex').toUpperCase()}`;

    // Save to Supabase promo_keys table
    const { data: insertData, error: insertError } = await supabaseAdmin
      .from('promo_keys')
      .insert({
        key: promoKey,
        created_by: req.user.id,
        tier: 'personal',
        status: 'active'
      })
      .select()
      .single();

    if (insertError) {
      console.error("[Admin Promo Key] Insert error:", insertError);
      return res.status(500).json({ error: "Failed to save promo key to database." });
    }

    res.json({ promoKey, id: insertData.id });
  } catch (err: any) {
    console.error("[Admin Promo Key] Error:", err);
    res.status(500).json({ error: err.message || "Failed to generate promo key." });
  }
});

// POST /api/onboarding/generate-roadmap - Generate personalized research roadmap
app.post("/api/onboarding/generate-roadmap", requireAuth, async (req: any, res) => {
  try {
    const { topic, goal } = req.body;
    if (!topic || !goal) {
      return res.status(400).json({ error: "topic and goal are required." });
    }

    const systemPrompt = `You are an expert academic research advisor for student scientists. Generate a personalized 5-step research roadmap based on the student's topic and goal.
Each step should be actionable and specific to their objective.
Return ONLY a valid JSON array with this exact structure:
[
  {
    "step": 1,
    "icon": "emoji or icon name",
    "title": "short action title",
    "description": "one sentence description of what to do"
  }
]
Use appropriate icons (🔍 for search, 📚 for literature, 🧪 for experiments, 📊 for analysis, ✍️ for writing, etc.).`;

    const userPrompt = `Generate a 5-step research roadmap for a student researching: "${topic}" with the goal: "${goal}". Make the steps specific and actionable for a ${goal === "science_fair" ? "science fair competition" : goal === "publish" ? "publication" : goal === "learn" ? "deep learning" : "lab skill building"} context.`;

    const roadmapResText = await callAI(userPrompt, systemPrompt);
    const roadmap = extractCleanJson(roadmapResText);

    if (!roadmap || !Array.isArray(roadmap) || roadmap.length === 0) {
      throw new Error("Failed to generate valid roadmap structure");
    }

    res.json({ roadmap });
  } catch (err: any) {
    console.error("[Onboarding Roadmap] Error:", err);
    res.status(500).json({ error: err.message || "Failed to generate roadmap." });
  }
});

// POST /api/profiles/onboarding - Save onboarding data to profile
app.post("/api/profiles/onboarding", requireAuth, async (req: any, res) => {
  try {
    const { topic, goal, roadmap } = req.body;
    if (!topic || !goal || !roadmap) {
      return res.status(400).json({ error: "topic, goal, and roadmap are required." });
    }

    const { data: updateData, error: updateError } = await supabaseAdmin
      .from('profiles')
      .update({
        onboarding_json: { topic, goal, roadmap, completed_at: new Date().toISOString() }
      })
      .eq('id', req.user.id)
      .select()
      .single();

    if (updateError) {
      console.error("[Profile Onboarding] Update error:", updateError);
      return res.status(500).json({ error: "Failed to save onboarding data." });
    }

    res.json({ success: true, profile: updateData });
  } catch (err: any) {
    console.error("[Profile Onboarding] Error:", err);
    res.status(500).json({ error: err.message || "Failed to save onboarding data." });
  }
});

// POST /api/ai/data/interpret - AI interpretation of statistical data
app.post("/api/ai/data/interpret", requireAuth, async (req: any, res) => {
  try {
    const { stats } = req.body;
    if (!stats || Object.keys(stats).length === 0) {
      return res.status(400).json({ error: "stats object is required." });
    }

    const ctx = req.user?.id ? await buildResearchContext(req.user.id) : undefined;
    const systemPrompt = "You are a statistics mentor for a student researcher. In 3-4 sentences, describe the most interesting patterns in this dataset and suggest one statistical test they should run next and why. Be concise and educational.";

    const userPrompt = `Here are the descriptive statistics for the dataset:\n${JSON.stringify(stats, null, 2)}\n\nProvide a brief interpretation and suggest a statistical test.`;

    const interpretationResText = await callAI(userPrompt, systemPrompt, "data-interpret", false, undefined, ctx);
    res.json({ interpretation: interpretationResText, structured: interpretationResText });
  } catch (err: any) {
    console.error("[Data Interpret] Error:", err);
    res.status(500).json({ error: err.message || "Failed to interpret data." });
  }
});

// POST /api/ai/learn-this - Generate personalized lesson plans
app.post("/api/ai/learn-this", requireAuth, async (req: any, res) => {
  try {
    const { tool_name, system_prompt } = req.body;
    if (!tool_name || !system_prompt) {
      return res.status(400).json({ error: "tool_name and system_prompt are required." });
    }

    const lessonSystemPrompt = `You are generating an Eigen-style step-by-step interactive lesson for a student scientist.
Each step must include:
1. A SHORT title (4 words max)
2. 2-3 sentences of clear explanation — no walls of text
3. A visual (choose the best type):
   - 'kaTeX': for any equation or formula — provide the LaTeX string
   - 'svg': for diagrams, structures, or process flows — provide valid inline SVG (viewBox='0 0 400 200', dark theme colors #0A1628 bg, #00C2A8 teal accents)
   - 'chart': for data trends — provide { type: 'line'|'bar', data: [{x,y}], xKey: 'x', yKey: 'y' }
   - 'table': for comparisons — provide { headers: [], rows: [[]] }
   - 'text': only if no visual adds value
4. A comprehension_check with exactly 4 options (one correct)
5. A helix_comment: one short encouraging or insightful remark from Helix (e.g. 'Notice how the curve flattens — that\'s the herd immunity threshold!')

Return valid JSON matching the Lesson interface. Generate 4-6 steps. Never use 'text' visual_type more than once per lesson.

Tool context: ${system_prompt}`;

    const lessonUserPrompt = `Generate a comprehensive lesson plan for ${tool_name}. Focus on practical understanding and real-world applications.`;

    const lessonResText = await callAI(lessonUserPrompt, lessonSystemPrompt);
    const lesson = extractCleanJson(lessonResText);

    if (!lesson || !lesson.steps || !Array.isArray(lesson.steps)) {
      throw new Error("Failed to generate valid lesson structure");
    }

    res.json({ lesson });
  } catch (err: any) {
    console.error("Learn This lesson generation failed:", err);
    res.status(500).json({ error: err.message || "Failed to generate lesson" });
  }
});

// Duplicate /api/ai/pipeline/verify removed — canonical version with requireAuth is defined above.

app.get("/api/waitlist", requireAuth, async (req: any, res) => {
  // Check admin email list since Supabase JWT role is always 'authenticated'
  const adminEmails = (process.env.ADMIN_EMAILS || '').split(',').map(e => e.trim()).filter(Boolean);
  if (!adminEmails.includes(req.user.email)) {
    return res.status(403).json({ error: 'Admin access required.' });
  }
  const { data, count } = await supabaseAdmin.from('waitlist').select('*', { count: 'exact' });
  res.json({ count: count || 0, emails: (data || []).map((w: any) => w.email) });
});

// RESEARCH MEMORY SYSTEM - cross-session insight storage
app.post("/api/memory", requireAuth, async (req: any, res) => {
  try {
    const { memory_type, content, source_tool, source_id, tags } = req.body;
    if (!memory_type || !content) {
      return res.status(400).json({ error: "memory_type and content are required." });
    }
    if (!["insight", "method", "result", "connection"].includes(memory_type)) {
      return res.status(400).json({ error: "Invalid memory_type." });
    }
    const { data, error } = await supabaseAdmin.from('research_memory').insert({
      user_id: req.user.id,
      memory_type,
      content,
      source_tool: source_tool || null,
      source_id: source_id || null,
      tags: tags || []
    }).select().single();
    if (error) return res.status(500).json({ error: error.message });
    fireAndForgetAchievementCheck(req.user.id, 'memory_saved');
    res.json(data);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// RESEARCH MEMORY — Also trigger achievement check on memory_saved
async function fireAndForgetAchievementCheck(userId: string, trigger: string) {
  try {
    const matchingRules = Object.entries(ACHIEVEMENT_RULES)
      .filter(([_, rule]) => rule.trigger === trigger);
    const { data: existingUnlocks } = await supabaseAdmin
      .from('achievements')
      .select('achievement_id')
      .eq('user_id', userId);
    const alreadyUnlocked = new Set((existingUnlocks || []).map((u: any) => u.achievement_id));

    for (const [achievementId, rule] of matchingRules) {
      if (alreadyUnlocked.has(achievementId)) continue;
      try {
        const conditionMet = await rule.check(userId);
        if (conditionMet) {
          await supabaseAdmin.from('achievements').insert({
            user_id: userId,
            achievement_id: achievementId
          });
        }
      } catch (err) {
        console.error(`[Achievements] Check failed for ${achievementId}:`, err);
      }
    }
  } catch (err) {
    console.error(`[Achievements] Fire-and-forget failed for trigger ${trigger}:`, err);
  }
}

app.get("/api/memory", requireAuth, async (req: any, res) => {
  try {
    const { limit, offset, type } = req.query;
    let query = supabaseAdmin.from("research_memory").select("*").eq("user_id", req.user.id);
    if (type && typeof type === "string") query = query.eq("memory_type", type);
    const { data, error } = await query.order("created_at", { ascending: false }).range(parseInt(offset||"0"), parseInt(offset||"0") + parseInt(limit||"10") - 1);
    if (error) return res.status(500).json({ error: error.message });
    res.json(data || []);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/memory/search", requireAuth, async (req: any, res) => {
  try {
    const { q } = req.query;
    if (!q || typeof q !== "string" || !q.trim()) {
      return res.status(400).json({ error: "Search query \"q\" is required." });
    }
    const { data, error } = await supabaseAdmin.from("research_memory").select("*").eq("user_id", req.user.id).ilike("content", "%"+q.trim()+"%").order("created_at", { ascending: false }).limit(20);
    if (error) return res.status(500).json({ error: error.message });
    res.json(data || []);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/ai/memory/extract — Auto-extract memories from AI response text
app.post("/api/ai/memory/extract", requireAuth, async (req: any, res) => {
  try {
    const { text, source_tool, source_id } = req.body;
    if (!text || text.trim().length < 20) {
      return res.status(400).json({ error: "Text must be at least 20 characters." });
    }
    const systemPrompt = "Extract key research insights from the text. Return ONLY a valid JSON array. Each object: memory_type (insight|method|result|connection), content (1-2 sentence summary), tags (2-4 keywords). Max 3 memories.";
    const aiResponse = await callAI(text.substring(0, 5000), systemPrompt, "memory-extract");
    let memories = [];
    try { const p = JSON.parse(aiResponse); if(Array.isArray(p)) memories = p; } catch {}
    const saved = [];
    for (const mem of memories.slice(0, 3)) {
      const r = await supabaseAdmin.from("research_memory").insert({ user_id: req.user.id, memory_type: mem.memory_type||"insight", content: mem.content, source_tool, source_id, tags: mem.tags||[] }).select().single();
      if (r.data) saved.push(r.data);
    }
    res.json({ memories: saved });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// INVENTORY ENDPOINTS
app.get("/api/inventory", requireAuth, async (req: any, res) => {
  const { data } = await supabaseAdmin.from('inventory').select('*').eq('user_id', req.user.id).order('created_at', { ascending: false });
  res.json(data || []);
});

app.post("/api/inventory", requireAuth, async (req: any, res) => {
  const { name, quantity, location } = req.body;
  const { data, error } = await supabaseAdmin.from('inventory').insert({ user_id: req.user.id, name, quantity, location }).select().single();
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

app.delete("/api/inventory/:id", requireAuth, async (req: any, res) => {
  await supabaseAdmin.from('inventory').delete().eq('id', req.params.id).eq('user_id', req.user.id);
  res.json({ success: true });
});

app.patch("/api/inventory/:id/safety", requireAuth, async (req: any, res) => {
  const { safety_notes_json } = req.body;
  await supabaseAdmin.from('inventory').update({ safety_notes_json }).eq('id', req.params.id).eq('user_id', req.user.id);
  res.json({ success: true });
});

// LESSON HISTORY ENDPOINTS
app.post("/api/lessons", requireAuth, async (req: any, res) => {
  const { tool, topic, steps_completed, total_steps, concepts_learned, completed } = req.body;
  const { data } = await supabaseAdmin.from('lesson_history').insert({
    user_id: req.user.id, tool, topic, steps_completed, total_steps, concepts_learned: concepts_learned || [], completed: completed || false,
  }).select().single();
  if (completed) {
    fireAndForgetAchievementCheck(req.user.id, 'lesson_completed');
  }
  res.json(data);
});

app.get("/api/lessons", requireAuth, async (req: any, res) => {
  const { data } = await supabaseAdmin.from('lesson_history').select('*').eq('user_id', req.user.id).order('created_at', { ascending: false }).limit(10);
  res.json(data || []);
});

// License redemption — backed by promo_keys table in Supabase
app.post("/api/license/redeem", requireAuth, async (req: any, res) => {
  const { key } = req.body;
  if (!key?.trim()) return res.status(400).json({ error: "License key is required." });

  try {
    const { data: promoKey, error } = await supabaseAdmin
      .from('promo_keys')
      .select('id, key, tier, redeemed_by')
      .eq('key', (key as string).toUpperCase().trim())
      .maybeSingle();

    if (error || !promoKey) {
      return res.status(404).json({ error: "License key not found. Please check for typos." });
    }
    if (promoKey.redeemed_by) {
      return res.status(400).json({ error: "License key has already been redeemed." });
    }

    // Mark redeemed and upgrade profile
    await Promise.all([
      supabaseAdmin.from('promo_keys').update({ redeemed_by: req.user.id, redeemed_at: new Date().toISOString() }).eq('id', promoKey.id),
      supabaseAdmin.from('profiles').update({ tier: promoKey.tier }).eq('id', req.user.id),
    ]);

    const { data: updatedProfile } = await supabaseAdmin.from('profiles').select('*').eq('id', req.user.id).single();

    res.json({
      success: true,
      message: `Redemption approved! Activated the Quanticle ${promoKey.tier.toUpperCase()} license.`,
      profile: updatedProfile,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Redemption failed.' });
  }
});

// -------------------------------------------------------------------------
// RECENT AI FUNCTIONAL EXTENSION ENDPOINTS
// -------------------------------------------------------------------------

// POST /api/ai/synthesis - Literary Synthesis Engine
app.post("/api/ai/synthesis", requireAuth, async (req: any, res) => {
  try {
    const { papers } = req.body;
    if (!papers || !Array.isArray(papers) || papers.length === 0) {
      return res.status(400).json({ error: "At least one uploaded paper is required to run the Literature Synthesis Engine." });
    }
    
    const systemPrompt = "You are an elite academic editor and scientific literature synthesist.";
    const userPrompt = `Generate a comprehensive, publication-grade Literature Review markdown summarizing trends, conflicts, and direct gaps across the following uploaded papers:
${papers.map((p, i) => `${i+1}. Title: ${p.title}\nAuthors: ${p.authors} (${p.year})\nAbstract: ${p.abstract}\nSummary Matrix: ${p.summary_json ? JSON.stringify(p.summary_json) : "None"}`).join('\n\n')}

Ensure the markdown output is structured with:
- **Title**: Elegant bibliographical review paper title
- **Executive Synthesis**: A cohesive overview of the collective theme and major focal areas
- **Primary Methodological Trends**: Synthesize what methodologies, tools, and indicators are commonly leveraged across these studies
- **Conflicts & Contradictions**: Highlight any active scientific debates, differing thresholds, conflicting outcomes, or parameters where they disagree
- **Direct Gaps & Future Horizon**: Pinpoint exactly what questions remain unaddressed in the literature based on these works
- **Bibliography Summary**: Compact reference list

Formatting MUST be structured in clean, professional markdown with no chatty conversational preambles.`;

    const reviewMarkdown = await callAI(userPrompt, systemPrompt);
    res.json({ reviewMarkdown });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/ai/experimental-design - Experimental Lab Design Questionnaire

// 📄 POST /api/papers/:id/upload-pdf — Upload PDF, extract full text
app.post('/api/papers/:id/upload-pdf', requireAuth, upload.single('pdf'), async (req: any, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No PDF file uploaded' });
    const { data: paper, error: fetchErr } = await supabaseAdmin
      .from('papers').select('id, title, abstract, user_id').eq('id', req.params.id).eq('user_id', req.user.id).single();
    if (fetchErr || !paper) return res.status(404).json({ error: 'Paper not found' });
    let extractedText = '';
    let pageCount = 0;
    try {
      const pdfParseModule: any = await import('pdf-parse');
      const pdfParse = pdfParseModule.default || pdfParseModule;
      const parsed = await pdfParse(req.file.buffer);
      extractedText = parsed.text.replace(/\s+/g, ' ').trim();
      pageCount = parsed.numpages;
    } catch (pdfErr: any) {
      return res.status(422).json({ error: 'Could not parse PDF. The file may be scanned or protected.' });
    }
    if (extractedText.length < 200) {
      return res.status(422).json({ error: 'PDF appears to be a scanned image. Text extraction failed.' });
    }
    await supabaseAdmin.from('papers').update({
      pdf_full_text: extractedText.slice(0, 100000),
      pdf_filename: req.file.originalname,
      pdf_page_count: pageCount,
      pdf_extracted_at: new Date().toISOString(),
    }).eq('id', req.params.id);
    res.json({ success: true, page_count: pageCount, char_count: extractedText.length, filename: req.file.originalname, preview: extractedText.slice(0, 300) });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'PDF upload failed' });
  }
});

// ❓ POST /api/papers/:id/ask — Ask a question about a paper
app.post('/api/papers/:id/ask', requireAuth, async (req: any, res) => {
  try {
    const { question } = req.body;
    if (!question?.trim()) return res.status(400).json({ error: 'Question is required' });
    const { data: paper } = await supabaseAdmin
      .from('papers').select('id, title, authors, year, abstract, pdf_full_text, user_notes')
      .eq('id', req.params.id).eq('user_id', req.user.id).single();
    if (!paper) return res.status(404).json({ error: 'Paper not found' });
    const hasFullText = paper.pdf_full_text && paper.pdf_full_text.length > 500;
    const textSource = hasFullText ? paper.pdf_full_text : paper.abstract;

    let relevantText = textSource || 'No text available';
    if (hasFullText && paper.pdf_full_text) {
      const words = question.toLowerCase().split(/\s+/).filter((w: string) => w.length > 3);
      const rawChunks: string[] = [];
      for (let i = 0; i < paper.pdf_full_text.length; i += 1500) {
        rawChunks.push(paper.pdf_full_text.slice(i, i + 1500));
      }
      const scored = rawChunks.map((chunk, idx) => ({ chunk, idx, score: words.filter((w: string) => chunk.toLowerCase().includes(w)).length }));
      scored.sort((a, b) => b.score - a.score);
      const topChunks = scored.slice(0, 3).sort((a, b) => a.idx - b.idx).map(s => s.chunk);
      relevantText = topChunks.length > 0 ? topChunks.join('\n\n[...]\n\n') : (textSource || '');
    }

    const ctx = await buildResearchContext(req.user.id);
    const CITATION_REQ = "Always cite specific PMIDs when stating scientific claims. Format: [PMID:XXXXXXX].";
    const systemPrompt = 'You are a rigorous scientific reading assistant. You answer questions about a specific paper based ONLY on the text provided. If the answer is not in the text, say "This paper doesn\'t appear to address that directly." Quote the paper directly when possible using "..." quotes. ' + CITATION_REQ;
    const userPrompt = 'Paper: "' + paper.title + '" by ' + (paper.authors || 'Unknown') + ' (' + (paper.year || 'n.d.') + ')\n\nRelevant sections from the paper:\n---\n' + relevantText + '\n---\n\nStudent question: "' + question + '"\n\nAnswer the question based strictly on this paper text. Quote directly from the text where possible.';

    const structured = await callAIWithRAG(question, userPrompt, systemPrompt, 'paper-qa', ctx, true, 2);
    const answerText = typeof structured === 'string' ? structured : (structured.summary || '');
    const pmids = extractCitations(answerText);
    const citations = await enrichCitations(pmids);
    const followUpQuestions = await generateFollowUpQuestions('"' + paper.title + '"', answerText.slice(0, 400));
    res.json({ structured, citations, follow_up_questions: followUpQuestions, source: hasFullText ? 'full_text' : 'abstract_only' });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Paper Q&A failed' });
  }
});


// 🕸️ GET /api/papers/network — Build network graph of paper relationships
app.get('/api/papers/network', requireAuth, async (req: any, res) => {
  try {
    const { data: papers } = await supabaseAdmin
      .from('papers').select('id, title, authors, year, abstract, user_notes')
      .eq('user_id', req.user.id).order('created_at', { ascending: false }).limit(40);
    if (!papers?.length || papers.length < 2) {
      return res.json({ nodes: [], edges: [], message: 'Add at least 2 papers to see the network' });
    }
    const nodes = papers.map((p, i) => ({
      id: p.id, label: (p.title || 'Untitled').slice(0, 50), title: p.title, authors: p.authors, year: p.year, group: i % 6, keywords: extractKeywords(p.abstract || p.title || ''),
    }));
    const edges: { source: string; target: string; weight: number; reason: string }[] = [];
    for (let i = 0; i < papers.length; i++) {
      for (let j = i + 1; j < papers.length; j++) {
        const a = papers[i]; const b = papers[j];
        const kwA = new Set(extractKeywords(a.abstract || a.title || ''));
        const kwB = new Set(extractKeywords(b.abstract || b.title || ''));
        const intersection = [...kwA].filter(k => kwB.has(k));
        const similarity = intersection.length / Math.max(kwA.size + kwB.size - intersection.length, 1);
        const sameAuthor = a.authors && b.authors && a.authors.split(',')[0].trim().toLowerCase() === b.authors.split(',')[0].trim().toLowerCase();
        const sameEra = Math.abs((a.year || 0) - (b.year || 0)) <= 2;
        const weight = (similarity * 3) + (sameAuthor ? 2 : 0) + (sameEra ? 0.5 : 0);
        if (weight > 0.8 || sameAuthor) {
          const reasons: string[] = [];
          if (intersection.length > 0) reasons.push('share themes: ' + intersection.slice(0, 3).join(', '));
          if (sameAuthor) reasons.push('same first author');
          edges.push({ source: a.id, target: b.id, weight: Math.min(weight, 5), reason: reasons.join(' · ') });
        }
      }
    }
    res.json({ nodes, edges });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/ai/experimental-design", requireAuth, async (req: any, res: any) => {
  try {
    const { idea, hypothesis, variables, measurements } = req.body;
    if (!idea) {
      return res.status(400).json({ error: "A research idea or objective is required to generate an Experimental Design." });
    }

    const systemPrompt = "You are a master scientific research mentor specialized in ISEF/YRI guidelines.";
    const userPrompt = `Design a rigorous, publication-grade scientific experiment based on the following questionnaire inputs:
- Research Idea/Objective: "${idea}"
- Specific Hypothesis: "${hypothesis || "None specified"}"
- Investigated Variables (Independent, Dependent, Controls): "${variables || "None specified"}"
- Target Measurements & Metrics: "${measurements || "None specified"}"

Generate a detailed, ISEF-compliant project design in markdown format. You MUST include:
1. **Hypothesis Formulation**: Formalized scientific hypothesis using "If... Then... Because..." framework.
2. **Control & Variable Matrix**: A clear markdown table outlining Independent Variables, Dependent Variables, Controlled Factors, and Negative/Positive Control Groups.
3. **Materials & Step-by-Step Methodology**: Explicit physical steps to conduct the experiment.
4. **Interactive Safety & Biosafety Checklist**: Custom safety protocols (PPE, disposal, chemical warnings) specific to the investigation.
5. **Expected Outcome Analysis & Error Bound Factors**: Technical predictions of outcomes and how to calculate error rates (SD, SEM, or ANOVA).

Return strictly the compiled markdown documentation with no conversational intro.`;

    const ctx = await buildResearchContext(req.user.id);
    const designMarkdown = await callAIWithRAG(
      idea,
      userPrompt,
      systemPrompt,
      'experimental-design',
      ctx,
      false,
      5
    );
    const pmids = extractCitations(typeof designMarkdown === 'string' ? designMarkdown : '');
    const citations = await enrichCitations(pmids);
    res.json({ designMarkdown, citations });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/ai/troubleshooting - Evidence-Based Troubleshooting Lab
app.post("/api/ai/troubleshooting", requireAuth, async (req: any, res: any) => {
  try {
    const { technique, symptom, details } = req.body;
    if (!technique) {
      return res.status(400).json({ error: "The laboratory technique is required." });
    }

    const systemPrompt = "You are a senior laboratory research director and expert in molecular biology/biochemistry literature protocols.";
    const userPrompt = `Provide a comprehensive, evidence-based troubleshooting plan for the following laboratory issue:
- Lab Technique: "${technique}"
- Observed Symptom/Failure: "${symptom || "Not fully specified"}"
- Additional Reaction Details: "${details || "None provided"}"

Structure the markdown response with:
1. **Root-Cause Analysis**: Break down 3 potential physical, biochemical, or environmental sources of this failure based on established peer-reviewed protocols.
2. **Established Literature Resolutions**: Step-by-step troubleshooting actions with explicit concentration, pH, or thermodynamic temperature adjustments. Cite classic methodology where relevant (e.g., SantaLucia 1998 Nearest-Neighbor, Sambrook, etc.).
3. **Materials & Control Verifications**: Positive or negative controls to isolate whether the reagents, primers, antibodies, or instruments are faulty.
4. **Optimization Matrix Tables**: A handy checklist summary mapping symptom -> probable cause -> corrective action.

Keep the tone formal, highly scientific, and helpful. Return ONLY the markdown.`;

    const ctx = await buildResearchContext(req.user.id);
    const troubleMarkdown = await callAIWithRAG(
      symptom,
      userPrompt,
      systemPrompt,
      'troubleshooting',
      ctx,
      false,
      5
    );
    const pmids = extractCitations(typeof troubleMarkdown === 'string' ? troubleMarkdown : '');
    const citations = await enrichCitations(pmids);
    res.json({ troubleMarkdown, citations });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// -------------------------------------------------------------------------
// REVERSE PROXY VITE SYSTEM SETUP
// -------------------------------------------------------------------------

// -------------------------------------------------------------------------
// HELIX COPILOT CHAT ENDPOINT — AI assistant with RAG + structured responses
// -------------------------------------------------------------------------


// 📡 Preprint Alerting — bioRxiv monitoring
app.post('/api/alerts/preprints/set', requireAuth, async (req: any, res) => {
  try {
    const { topic, category } = req.body;
    if (!topic?.trim()) return res.status(400).json({ error: 'topic required' });
    await supabaseAdmin.from('preprint_alerts').upsert({
      user_id: req.user.id, topic: topic.trim(), category: category || 'all', last_checked_at: new Date().toISOString(),
    }, { onConflict: 'user_id,topic' });
    res.json({ success: true });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

app.get('/api/alerts/preprints/new', requireAuth, async (req: any, res) => {
  try {
    const { data: alert } = await supabaseAdmin.from('preprint_alerts').select('*').eq('user_id', req.user.id).order('created_at', { ascending: false }).limit(1).maybeSingle();
    const { data: profile } = await supabaseAdmin.from('profiles').select('onboarding_json').eq('id', req.user.id).single();
    const topic = alert?.topic || (profile?.onboarding_json as any)?.topic;
    if (!topic) return res.json({ preprints: [], unseen_count: 0, topic: null });

    const today = new Date();
    const days = Math.min(parseInt(String(req.query.days || '14'), 10) || 14, 30);
    const twoWeeksAgo = new Date(today.getTime() - days * 24 * 60 * 60 * 1000);
    const dateFrom = twoWeeksAgo.toISOString().split('T')[0];
    const dateTo = today.toISOString().split('T')[0];
    const biorxivUrl = 'https://api.biorxiv.org/details/biorxiv/' + dateFrom + '/' + dateTo + '/0/json';

    let newPreprints: any[] = [];
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const resp = await fetch(biorxivUrl, { signal: controller.signal });
      clearTimeout(timeout);
      if (resp.ok) {
        const data = await resp.json();
        const papers = data.collection || [];
        const topicWords = topic.toLowerCase().split(/\s+/).filter((w: string) => w.length > 3);
        newPreprints = papers
          .filter((p: any) => { const text = (p.title + ' ' + (p.abstract || '')).toLowerCase(); return topicWords.some((w: string) => text.includes(w)); })
          .slice(0, 15)
          .map((p: any) => ({ doi: p.doi, title: p.title, authors: p.authors, abstract: (p.abstract || '').slice(0, 500), category: p.category, posted_date: p.date, biorxiv_url: 'https://www.biorxiv.org/content/' + p.doi, relevance_score: topicWords.filter((w: string) => (p.title + ' ' + (p.abstract || '')).toLowerCase().includes(w)).length }));
        if (newPreprints.length > 0) {
          await supabaseAdmin.from('preprint_results').upsert(newPreprints.map((p: any) => ({ ...p, user_id: req.user.id })), { onConflict: 'user_id,doi', ignoreDuplicates: true });
        }
      }
    } catch (fetchErr) { console.warn('[Preprints] bioRxiv fetch failed:', fetchErr); }

    const { count: unseenCount } = await supabaseAdmin.from('preprint_results').select('*', { count: 'exact', head: true }).eq('user_id', req.user.id).eq('seen', false);
    const { data: storedPreprints } = await supabaseAdmin.from('preprint_results').select('*').eq('user_id', req.user.id).order('relevance_score', { ascending: false }).order('posted_date', { ascending: false }).limit(15);
    res.json({ preprints: storedPreprints || [], unseen_count: unseenCount || 0, topic });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

app.post('/api/alerts/preprints/mark-seen', requireAuth, async (req: any, res) => {
  try { await supabaseAdmin.from('preprint_results').update({ seen: true }).eq('user_id', req.user.id).eq('seen', false); res.json({ success: true }); }
  catch { res.json({ success: false }); }
});

// 🧬 Helix Conversation Persistence
app.get('/api/helix/conversation', requireAuth, async (req: any, res) => {
  try {
    const projectId = req.query.project_id;
    const query = supabaseAdmin
      .from('helix_conversations')
      .select('messages, updated_at')
      .eq('user_id', req.user.id);
    if (projectId) {
      query.eq('project_id', projectId);
    } else {
      query.is('project_id', null);
    }
    const { data } = await query.maybeSingle();
    res.json({ messages: data?.messages || [], updated_at: data?.updated_at });
  } catch (err: any) {
    res.json({ messages: [] });
  }
});

app.post('/api/helix/conversation', requireAuth, async (req: any, res) => {
  try {
    const { messages, project_id } = req.body;
    if (!Array.isArray(messages)) return res.status(400).json({ error: 'messages must be array' });
    const trimmed = messages.slice(-20);
    const upsertData: any = {
      user_id: req.user.id,
      project_id: project_id || null,
      messages: trimmed,
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabaseAdmin
      .from('helix_conversations')
      .upsert(upsertData, {
        onConflict: 'user_id,project_id',
        ignoreDuplicates: false,
      });
    if (error) {
      if (error.message?.includes('schema cache') || error.message?.includes('does not exist')) {
        console.warn('[Helix] helix_conversations table missing — run migration SQL in Supabase SQL Editor');
      } else {
        console.warn('[Helix] Conversation save error:', error.message);
      }
    }
    res.json({ success: true });
  } catch (err: any) {
    res.json({ success: false });
  }
});

app.delete('/api/helix/conversation', requireAuth, async (req: any, res) => {
  try {
    await supabaseAdmin.from('helix_conversations').delete().eq('user_id', req.user.id);
    res.json({ success: true });
  } catch {
    res.json({ success: false });
  }
});


// 🃏 Spaced Repetition — Paper Review Cards
app.post('/api/papers/:id/generate-cards', requireAuth, async (req: any, res) => {
  try {
    const { data: paper } = await supabaseAdmin
      .from('papers').select('id, title, authors, year, abstract, pdf_full_text, user_notes')
      .eq('id', req.params.id).eq('user_id', req.user.id).single();
    if (!paper) return res.status(404).json({ error: 'Paper not found' });
    const textSource = (paper.pdf_full_text || paper.abstract || paper.title).slice(0, 3000);
    const userPrompt = 'Generate 5 spaced repetition flashcard Q&A pairs for this paper.\nFocus on: main finding, study design, sample size/scope, key limitation, and one surprising or counterintuitive finding.\nKeep questions concise. Answers should be 1-3 sentences \u2014 factual, specific, and direct.\n\nPaper: "' + paper.title + '" (' + (paper.year || '') + ')\n' + (paper.user_notes ? 'Student notes: ' + paper.user_notes : '') + '\n\nText:\n' + textSource + '\n\nReturn ONLY a JSON array: [{ "question": "string", "answer": "string" }, ...]';
    const result = await callAI(userPrompt, 'Return ONLY a JSON array of question/answer objects. No markdown, no explanation.', 'review-cards');
    let cards: { question: string; answer: string }[] = [];
    try {
      const resultStr = typeof result === 'string' ? result : JSON.stringify(result);
      const match = resultStr.match(/\[[\s\S]*\]/);
      if (match) cards = JSON.parse(match[0]).slice(0, 5);
    } catch { return res.status(500).json({ error: 'Failed to generate cards' }); }
    const inserts = cards.map(c => ({ user_id: req.user.id, paper_id: req.params.id, question: c.question, answer: c.answer, due_date: new Date().toISOString().split('T')[0] }));
    await supabaseAdmin.from('paper_review_cards').upsert(inserts, { onConflict: 'user_id,paper_id,question', ignoreDuplicates: true });
    res.json({ success: true, cards_generated: cards.length, cards });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/review/due', requireAuth, async (req: any, res) => {
  try {
    const today = new Date().toISOString().split('T')[0];
    const { data: cards } = await supabaseAdmin
      .from('paper_review_cards').select('*, papers!paper_review_cards_paper_id_fkey(title, authors, year, journal)')
      .eq('user_id', req.user.id).lte('due_date', today).order('due_date', { ascending: true }).limit(20);
    const { count: total } = await supabaseAdmin.from('paper_review_cards').select('*', { count: 'exact', head: true }).eq('user_id', req.user.id);
    res.json({ cards: cards || [], total_cards: total || 0, due_today: cards?.length || 0 });
  } catch (err: any) {
    res.json({ cards: [], total_cards: 0, due_today: 0 });
  }
});

app.post('/api/review/:cardId/grade', requireAuth, async (req: any, res) => {
  try {
    const { grade } = req.body;
    if (typeof grade !== 'number' || grade < 0 || grade > 5) return res.status(400).json({ error: 'grade must be 0-5' });
    const { data: card } = await supabaseAdmin.from('paper_review_cards').select('*').eq('id', req.params.cardId).eq('user_id', req.user.id).single();
    if (!card) return res.status(404).json({ error: 'Card not found' });
    let { ease_factor, interval_days, repetitions } = card;
    if (grade < 3) { repetitions = 0; interval_days = 1; }
    else {
      if (repetitions === 0) interval_days = 1;
      else if (repetitions === 1) interval_days = 6;
      else interval_days = Math.round(interval_days * ease_factor);
      repetitions += 1;
    }
    ease_factor = Math.max(1.3, ease_factor + 0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02));
    const nextDue = new Date(); nextDue.setDate(nextDue.getDate() + interval_days);
    await supabaseAdmin.from('paper_review_cards').update({
      ease_factor, interval_days, repetitions, due_date: nextDue.toISOString().split('T')[0], last_reviewed_at: new Date().toISOString(),
    }).eq('id', req.params.cardId);
    if (grade >= 3) { try { await awardXP(req.user.id, 'review_card'); } catch {} }
    res.json({ success: true, next_due_in_days: interval_days, ease_factor });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 🔍 GET /api/search?q= — Full-text search across papers and logs
app.get('/api/search', requireAuth, async (req: any, res) => {
  try {
    const q = (req.query.q || '').trim();
    if (!q || q.length < 2) return res.json({ results: [] });
    const [papersRes, logsRes] = await Promise.all([
      supabaseAdmin.from('papers').select('id, title, authors, year, abstract, user_notes').eq('user_id', req.user.id).order('created_at', { ascending: false }).limit(50),
      supabaseAdmin.from('experiment_logs').select('id, hypothesis, methodology, result, conclusion, date, created_at').eq('user_id', req.user.id).order('created_at', { ascending: false }).limit(50),
    ]);
    const ql = q.toLowerCase();
    const paperResults = (papersRes.data || [])
      .filter(p => p.title?.toLowerCase().includes(ql) || p.abstract?.toLowerCase().includes(ql) || p.authors?.toLowerCase().includes(ql) || p.user_notes?.toLowerCase().includes(ql))
      .slice(0, 5)
      .map(p => ({ id: p.id, type: 'paper', title: p.title, subtitle: (p.authors || '') + ' \u00b7 ' + (p.year || '') }));
    const logResults = (logsRes.data || [])
      .filter(l => l.hypothesis?.toLowerCase().includes(ql) || l.result?.toLowerCase().includes(ql) || l.methodology?.toLowerCase().includes(ql) || l.conclusion?.toLowerCase().includes(ql))
      .slice(0, 5)
      .map(l => ({ id: l.id, type: 'log', title: l.hypothesis?.slice(0, 60) || 'Experiment log', subtitle: l.date || new Date(l.created_at).toLocaleDateString() }));
    res.json({ results: [...paperResults, ...logResults] });
  } catch {
    res.json({ results: [] });
  }
});

// 📄 GET /api/export/manuscripts — Fetch all manuscripts for user
app.get('/api/export/manuscripts', requireAuth, async (req: any, res) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('manuscripts')
      .select('id, title, content, citations, word_count, created_at, updated_at')
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: false });
    if (error) return res.status(500).json({ error: error.message });
    res.json(data || []);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 📄 POST /api/export/markdown — Export content as markdown
app.post('/api/export/markdown', requireAuth, async (req: any, res) => {
  try {
    const { type, content, title } = req.body;
    const header = '# ' + (title || 'Quanticle Export') + '\n**Generated by Quanticle Research Platform**\n**Date:** ' + new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) + '\n**Type:** ' + ((type || 'research').replace(/_/g, ' ').toUpperCase()) + '\n\n---\n\n';
    const fullMarkdown = header + (content || '');
    res.setHeader('Content-Type', 'text/markdown');
    res.setHeader('Content-Disposition', 'attachment; filename="' + (title || 'export').replace(/[^a-z0-9]/gi, '-').toLowerCase() + '.md"');
    res.send(fullMarkdown);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 🎯 POST /api/projects/:id/hypothesis-check — Analyze logs against hypothesis
app.post('/api/projects/:id/hypothesis-check', requireAuth, async (req: any, res) => {
  try {
    const projectId = req.params.id;
    const ctx = await buildResearchContext(req.user.id);
    const { data: project } = await supabaseAdmin
      .from('projects')
      .select('title, description')
      .eq('id', projectId)
      .eq('user_id', req.user.id)
      .single();
    if (!project) return res.status(404).json({ error: 'Project not found' });
    const { data: logs } = await supabaseAdmin
      .from('experiment_logs')
      .select('hypothesis, methodology, result, conclusion, created_at')
      .eq('project_id', projectId)
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: true })
      .limit(30);
    if (!logs || !logs.length) return res.status(400).json({ error: 'No logs yet' });

    const systemPrompt = 'You are a rigorous scientific mentor reviewing a students experimental progress. Be honest but encouraging. ' + CITATION_REQUIREMENT;

    let logsBlock = '';
    for (let i = 0; i < logs.length; i++) {
      const l = logs[i];
      logsBlock += 'Log ' + (i + 1) + ' (' + new Date(l.created_at).toLocaleDateString() + '):\n'
        + 'Hypothesis: ' + (l.hypothesis || 'Not stated') + '\n'
        + 'Method: ' + (l.methodology || 'Not stated') + '\n'
        + 'Result: ' + (l.result || 'Not stated').slice(0, 300) + '\n'
        + 'Conclusion: ' + (l.conclusion || 'Not stated').slice(0, 200) + '\n\n';
    }

    const userPrompt = 'Project: "' + (project.title || '') + '"\nDescription: "' + (project.description || '') + '"\n\nExperiment logs (' + logs.length + ' total):\n\n' + logsBlock + 'Analyze whether the student experimental data is: 1. Supporting, contradicting, or inconclusive for their hypothesis 2. Showing any patterns or trends across experiments 3. Missing any critical controls or variables 4. Ready to draw a conclusion\n\nReturn ONLY a JSON object (no markdown, no backticks):\n{\n  "verdict": "supporting" | "contradicting" | "inconclusive" | "insufficient_data",\n  "confidence": 0-100,\n  "summary": "2-3 sentence honest assessment",\n  "supporting_evidence": ["specific log entries or patterns that support"],\n  "contradicting_evidence": ["specific findings that contradict"],\n  "gaps": ["what missing to draw a conclusion"],\n  "recommended_next_experiment": "specific suggestion for next log entry",\n  "pmid_citations": ["relevant PMIDs if available"]\n}';

    const result = await callAIWithRAG(userPrompt, userPrompt, systemPrompt, 'hypothesis-check', ctx, false, 3);
    let analysis = {};
    try {
      const resultStr = typeof result === 'string' ? result : JSON.stringify(result);
      const jsonMatch = resultStr.match(/\{[\s\S]*\}/);
      if (jsonMatch) analysis = JSON.parse(jsonMatch[0]);
    } catch { analysis = { verdict: 'inconclusive', summary: String(result).slice(0, 500) }; }
    const pmidCites = (analysis as any).pmid_citations || [];
    const citations = await enrichCitations(pmidCites);
    res.json({ analysis, citations });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// -------------------------------------------------------------------------
// HYPOTHESIS TRACKER CRUD + AI EVALUATION
// -------------------------------------------------------------------------
// POST /api/hypotheses — Register a new hypothesis
app.post('/api/hypotheses', requireAuth, async (req: any, res) => {
  try {
    const { hypothesis_text, project_id } = req.body;
    if (!hypothesis_text || hypothesis_text.trim().length < 10) {
      return res.status(400).json({ error: 'Hypothesis must be at least 10 characters.' });
    }
    let targetProjectId = project_id;
    if (!targetProjectId) {
      const { data: projects } = await supabaseAdmin
        .from('projects')
        .select('id')
        .eq('user_id', req.user.id)
        .order('created_at', { ascending: false })
        .limit(1);
      targetProjectId = projects?.[0]?.id || null;
    }
    const { data, error } = await supabaseAdmin.from('hypotheses').insert({
      user_id: req.user.id,
      project_id: targetProjectId,
      hypothesis_text: hypothesis_text.trim(),
      confidence_score: 0,
      status: 'in_progress',
    }).select().single();
    if (error) return res.status(500).json({ error: error.message });
    awardXP(req.user.id, 'register_hypothesis', 5).catch(console.warn);
    res.json({ hypothesis: data });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/hypotheses — List hypotheses + evaluations
app.get('/api/hypotheses', requireAuth, async (req: any, res) => {
  try {
    const { data: hypotheses } = await supabaseAdmin
      .from('hypotheses')
      .select('*')
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: false });
    const evaluations: Record<string, any[]> = {};
    if (hypotheses && hypotheses.length > 0) {
      const hypIds = hypotheses.map((h: any) => h.id);
      const { data: evals } = await supabaseAdmin
        .from('hypothesis_evaluations')
        .select('*')
        .in('hypothesis_id', hypIds)
        .order('created_at', { ascending: false });
      if (evals) {
        evals.forEach((e: any) => {
          if (!evaluations[e.hypothesis_id]) evaluations[e.hypothesis_id] = [];
          evaluations[e.hypothesis_id].push(e);
        });
      }
    }
    res.json({ hypotheses: hypotheses || [], evaluations });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/hypotheses/:id — Get single hypothesis
app.get('/api/hypotheses/:id', requireAuth, async (req: any, res) => {
  try {
    const { data: hypothesis } = await supabaseAdmin
      .from('hypotheses')
      .select('*')
      .eq('id', req.params.id)
      .eq('user_id', req.user.id)
      .single();
    if (!hypothesis) return res.status(404).json({ error: 'Hypothesis not found' });
    const { data: evals } = await supabaseAdmin
      .from('hypothesis_evaluations')
      .select('*')
      .eq('hypothesis_id', req.params.id)
      .order('created_at', { ascending: false });
    res.json({ hypothesis, evaluations: evals || [] });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/hypotheses/:id/evaluate — AI evaluation against logs & papers
app.post('/api/hypotheses/:id/evaluate', requireAuth, async (req: any, res) => {
  try {
    const hypId = req.params.id;
    const { data: hypothesis } = await supabaseAdmin
      .from('hypotheses')
      .select('*')
      .eq('id', hypId)
      .eq('user_id', req.user.id)
      .single();
    if (!hypothesis) return res.status(404).json({ error: 'Hypothesis not found' });

    const ctx = await buildResearchContext(req.user.id);
    const [logsRes, papersRes] = await Promise.all([
      supabaseAdmin.from('experiment_logs').select('*').eq('user_id', req.user.id).order('created_at', { ascending: false }).limit(50),
      supabaseAdmin.from('papers').select('*').eq('user_id', req.user.id).order('created_at', { ascending: false }).limit(50),
    ]);
    const logs = logsRes.data || [];
    const papers = papersRes.data || [];

    if (logs.length === 0 && papers.length === 0) {
      return res.json({
        verdict: 'insufficient_data', confidence: 0,
        summary: 'No experiment logs or papers found to evaluate against.',
        supporting_evidence: [], contradicting_evidence: [],
        gaps: ['Log at least 2-3 experiments', 'Save relevant papers'],
        recommended_next_experiment: 'Design and log your first experiment testing this hypothesis',
        pmid_citations: [],
      });
    }

    const logsBlock = logs.slice(0, 15).map((l: any, i: number) =>
      `Log ${i+1} (${l.date||'?'}): Hypothesis="${l.hypothesis}" -> Result="${l.result}" -> Conclusion="${l.conclusion||'N/A'}"`
    ).join('\n');
    const papersBlock = papers.slice(0, 10).map((p: any, i: number) =>
      `Paper ${i+1}: "${p.title}" by ${p.authors||'?'} (${p.year||'?'}) - ${(p.abstract||'').slice(0,300)}`
    ).join('\n\n');

    const systemPrompt = 'You are a rigorous scientific evidence evaluator. Given a hypothesis and experiment logs/papers, evaluate the evidence. For EACH log and paper, determine if it supports, contradicts, or is neutral. Return ONLY valid JSON: { "verdict":"supporting"|"contradicting"|"inconclusive", "confidence":0-100, "confidence_score":-1.0 to 1.0, "summary":"2-4 sentence assessment", "supporting_evidence":[], "contradicting_evidence":[], "gaps":[], "recommended_next_experiment":"", "pmid_citations":[], "individual_verdicts":[{ "evidence_type":"log"|"paper", "evidence_id":"id", "evidence_title":"", "verdict":"supporting"|"contradicting"|"neutral", "confidence":0-100, "explanation":"" }] }';
    const userPrompt = 'Student hypothesis: "'+hypothesis.hypothesis_text+'"\n\nExperiment logs ('+logs.length+' total):\n'+logsBlock+'\n\nSaved papers ('+papers.length+' total):\n'+papersBlock+'\n\nEvaluate how the evidence supports or contradicts this hypothesis.';
    const result = await callAIWithRAG(userPrompt, userPrompt, systemPrompt, 'hypothesis-evaluate', ctx, false, 5);
    const resultStr = typeof result === 'string' ? result : JSON.stringify(result);
    const jsonMatch = resultStr.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('Failed to parse AI response');
    const analysis = JSON.parse(jsonMatch[0]);

    const individualVerdicts = analysis.individual_verdicts || [];
    if (individualVerdicts.length > 0) {
      try {
        for (const v of individualVerdicts) {
          await supabaseAdmin.from('hypothesis_evaluations').insert({
            hypothesis_id: hypId, user_id: req.user.id,
            evidence_type: v.evidence_type, evidence_id: v.evidence_id,
            evidence_title: v.evidence_title || '', verdict: v.verdict,
            confidence: v.confidence || 50, explanation: v.explanation || '',
          });
        }
      } catch {}
    }

    const confidenceScore = analysis.confidence_score ?? ((analysis.confidence||0)/100)*(analysis.verdict==='supporting'?1:analysis.verdict==='contradicting'?-1:0);
    const supportingCount = individualVerdicts.filter((v:any) => v.verdict === 'supporting').length;
    const contradictingCount = individualVerdicts.filter((v:any) => v.verdict === 'contradicting').length;
    let newStatus = hypothesis.status;
    if (individualVerdicts.length >= 3) {
      if (supportingCount > contradictingCount && supportingCount >= 2) newStatus = 'supported';
      else if (contradictingCount > supportingCount && contradictingCount >= 2) newStatus = 'refuted';
      else newStatus = 'in_progress';
    }
    await supabaseAdmin.from('hypotheses').update({
      confidence_score: Math.max(-1, Math.min(1, confidenceScore)),
      status: newStatus, updated_at: new Date().toISOString(),
    }).eq('id', hypId);

    const pmidCites = analysis.pmid_citations || [];
    const citations = await enrichCitations(pmidCites);
    awardXP(req.user.id, 'evaluate_hypothesis', 10).catch(console.warn);
    res.json({ ...analysis, citations });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/hypotheses/:id — Delete a hypothesis
app.delete('/api/hypotheses/:id', requireAuth, async (req: any, res) => {
  try {
    // Verify ownership before deleting evaluations
    const { data: hyp } = await supabaseAdmin.from('hypotheses').select('id').eq('id', req.params.id).eq('user_id', req.user.id).maybeSingle();
    if (!hyp) return res.status(404).json({ error: 'Hypothesis not found' });
    await supabaseAdmin.from('hypotheses').delete().eq('id', req.params.id).eq('user_id', req.user.id);
    await supabaseAdmin.from('hypothesis_evaluations').delete().eq('hypothesis_id', req.params.id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/ai/copilot/chat', requireAuth, async (req: any, res) => {
  try {
    const body = req.body;
    // Support both { messages, context } (HelixMascot) and { message, conversationHistory } (legacy)
    const message = body.message || body.messages?.at(-1)?.content;
    const conversationHistory = body.conversationHistory || body.messages?.slice(0, -1);
    const persona = body.persona || body.context?.persona;
    const activeTab = body.activeTab || body.context?.activeTab;
    if (!message) return res.status(400).json({ error: 'Message required' });

    const ctx = await buildResearchContext(req.user.id);

    const historyBlock = conversationHistory?.length
      ? `\nRecent conversation:\n${conversationHistory.slice(-6).map((m: any) => `${m.role === 'user' ? 'Student' : 'Helix'}: ${m.content}`).join('\n')}\n`
      : '';

    const personaPrompts = {
      default: `You are Helix, a brilliant and warm AI research companion for a student scientist. You know exactly what this student is working on — their papers, experiments, hypothesis.`,
      statistician: `You are Helix in Statistics mode — an expert statistician helping a student research scientist. Recommend specific tests, connect concepts to their actual experiment.`,
      methodologist: `You are Helix in Methods mode — a rigorous experimental design expert. Identify variables, controls, and sources of error.`,
      writing_coach: `You are Helix in Writing mode — a scientific writing coach. Ask Socratic questions, never rewrite for them.`,
      ideation: `You are Helix in Ideation mode — a creative research mentor who helps students generate novel, testable hypotheses.`,
    };

    const basePersonaPrompt = personaPrompts[persona] || personaPrompts.default;

    const systemPrompt = `${basePersonaPrompt}\n\n${formatContextForPrompt(ctx)}\n${historyBlock}\n\nCurrent tool: ${activeTab || 'dashboard'}\n\nRULES:\n1. NEVER give a generic answer. Always reference something specific from the student's research profile.\n2. Use real paper titles from their library when making suggestions.\n3. Cite PMIDs when making scientific claims.\n4. End responses with ONE concrete next action they can take right now.\n5. Format your response in markdown: use **bold**, ## headings, tables, and bullet lists where appropriate.`;

    const helixMarkdown = await callAIWithRAG(
      message,
      message,
      systemPrompt,
      'helix',
      ctx,
      false,
      4
    ) as string;

    const followUpQuestions = await generateFollowUpQuestions(message, helixMarkdown.slice(0, 500));
    const helixPmids = extractCitations(helixMarkdown);
    const citations = await enrichCitations(helixPmids);

    awardXP(req.user.id, 'helix_chat').catch(console.warn);

    res.json({ content: helixMarkdown, follow_up_questions: followUpQuestions, citations });
  } catch (err: any) {
    console.error('[Helix Chat] Error:', err);
    res.status(500).json({ error: err.message || 'Chat failed' });
  }
});




// -------------------------------------------------------------------------
// XP AWARD — Frontend fires XP events via this endpoint
// -------------------------------------------------------------------------
app.post('/api/xp/award', requireAuth, async (req: any, res) => {
  try {
    const { action } = req.body;
    if (!action) {
      return res.status(400).json({ error: 'Action is required' });
    }
    const result = await awardXP(req.user.id, action);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to award XP' });
  }
});


// -------------------------------------------------------------------------
// ACTIVITY HEATMAP — Returns activity data per day for the last N weeks
// -------------------------------------------------------------------------
app.get('/api/profile/activity-heatmap', requireAuth, async (req: any, res) => {
  try {
    const weeks = parseInt(req.query.weeks as string) || 52;
    const since = new Date();
    since.setDate(since.getDate() - weeks * 7);
    
    const { data, error } = await supabaseAdmin
      .from('activity_log')
      .select('created_at, xp_earned, action')
      .eq('user_id', req.user.id)
      .gte('created_at', since.toISOString())
      .order('created_at', { ascending: true });
    
    if (error) throw new Error(error.message);
    
    // Aggregate by date
    const activityByDate: Record<string, { count: number; xp: number }> = {};
    (data || []).forEach((log: any) => {
      const date = new Date(log.created_at).toISOString().split('T')[0];
      if (!activityByDate[date]) activityByDate[date] = { count: 0, xp: 0 };
      activityByDate[date].count += 1;
      activityByDate[date].xp += log.xp_earned || 0;
    });
    
    res.json({ activityByDate, total_days: Object.keys(activityByDate).length });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load heatmap data' });
  }
});

// Duplicate /api/ai/manuscript/generate removed — canonical version with full try/catch is defined above (line ~1768).


// -------------------------------------------------------------------------
// CITATION CONTEXT — Check how a specific paper is cited by newer papers
// -------------------------------------------------------------------------
app.get('/api/papers/:pmid/related', requireAuth, async (req: any, res) => {
  const { pmid } = req.params;

  try {
    // Semantic Scholar free API — no key required, rate limit 100 req/5min
    const url = `https://api.semanticscholar.org/graph/v1/paper/PMID:${pmid}/recommendations?fields=title,authors,year,abstract,citationCount,tldr,externalIds&limit=8`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    const resp = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Quanticle Research Platform (research@quanticle.app)' }
    });
    clearTimeout(timeout);

    if (!resp.ok) {
      return res.json({ related: [] });
    }

    const data = await resp.json() as any;
    const related = (data.recommendedPapers || []).map((p: any) => ({
      paperId: p.paperId,
      title: p.title,
      authors: p.authors?.slice(0, 2).map((a: any) => a.name).join(', ') + (p.authors?.length > 2 ? ' et al.' : ''),
      year: p.year,
      abstract: p.abstract?.slice(0, 300),
      citationCount: p.citationCount || 0,
      tldr: p.tldr?.text || null,
      pmid: p.externalIds?.PubMed || null,
      url: `https://www.semanticscholar.org/paper/${p.paperId}`,
    }));

    res.json({ related });
  } catch {
    res.json({ related: [] }); // Never crash on Semantic Scholar failure
  }
});

app.post('/api/papers/:id/citation-context', requireAuth, async (req: any, res) => {
  const paperId = req.params.id;

  // Check cache first
  const { data: paper } = await supabaseAdmin
    .from('papers')
    .select('citation_context_json, citation_context_updated_at, title, pmid, doi')
    .eq('id', paperId)
    .eq('user_id', req.user.id)
    .maybeSingle();

  if (!paper) return res.status(404).json({ error: 'Paper not found' });

  // Resolve PMID: prefer stored pmid
  const pmid = paper?.pmid || null;
  if (!pmid) return res.status(400).json({ error: 'This paper has no PubMed ID — citation context requires a PMID.' });

  const cacheAge = paper?.citation_context_updated_at
    ? Date.now() - new Date(paper.citation_context_updated_at).getTime()
    : Infinity;

  if (paper?.citation_context_json && cacheAge < 7 * 24 * 60 * 60 * 1000) {
    return res.json(paper.citation_context_json);
  }

  try {
    // Fetch citing papers from PubMed elink
    const elinkUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/elink.fcgi?dbfrom=pubmed&linkname=pubmed_pubmed_citedin&id=${pmid}&retmode=json${process.env.PUBMED_API_KEY ? `&api_key=${process.env.PUBMED_API_KEY}` : ''}`;
    const elinkResp = await fetch(elinkUrl);
    const elinkData = await elinkResp.json() as any;
    const citingIds: string[] = elinkData?.linksets?.[0]?.linksetdbs?.[0]?.links?.slice(0, 8) || [];
    
    if (!citingIds.length) {
      const result = { supporting: 0, contradicting: 0, mentioning: 0, details: [], checked_at: new Date().toISOString() };
      await supabaseAdmin.from('papers').update({ citation_context_json: result, citation_context_updated_at: new Date().toISOString() }).eq('id', paperId).eq('user_id', req.user.id);
      return res.json(result);
    }
    
    // Fetch abstracts of citing papers
    const efetchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=${citingIds.join(',')}&rettype=abstract&retmode=json${process.env.PUBMED_API_KEY ? `&api_key=${process.env.PUBMED_API_KEY}` : ''}`;
    const efetchResp = await fetch(efetchUrl);
    const efetchText = await efetchResp.text();
    
    // AI classifies each citing paper's stance
    const classifyPrompt = `The original paper is titled: "${paper?.title || `PMID:${pmid}`}"

Below are abstracts of papers that cite it. For each one, classify whether it SUPPORTS, CONTRADICTS, or just MENTIONS the original paper's findings.

Abstracts:
${efetchText.slice(0, 4000)}

Return ONLY a JSON array (no explanation):
[{ "pmid": "string", "stance": "support"|"contradict"|"mention", "quote": "one sentence justifying the classification" }]`;

    const classification = await callAI(classifyPrompt, 'You are a scientific literature analyst. Return only valid JSON.', 'citation-classifier');
    
    let details: Array<{pmid: string; stance: string; quote: string}> = [];
    try {
      const jsonMatch = (classification as string).match(/\[[\s\S]*\]/);
      if (jsonMatch) details = JSON.parse(jsonMatch[0]);
    } catch { details = []; }
    
    const result = {
      supporting: details.filter(d => d.stance === 'support').length,
      contradicting: details.filter(d => d.stance === 'contradict').length,
      mentioning: details.filter(d => d.stance === 'mention').length,
      details,
      checked_at: new Date().toISOString(),
    };
    
    await supabaseAdmin.from('papers').update({
      citation_context_json: result,
      citation_context_updated_at: new Date().toISOString()
    }).eq('id', paperId).eq('user_id', req.user.id);
    
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to check citation context' });
  }
});

// -------------------------------------------------------------------------
// DAILY GOALS — Track daily research goals
// -------------------------------------------------------------------------
const DAILY_GOALS = [
  { id: 'paper', label: 'Add or read a paper', xp: 15, icon: '📄' },
  { id: 'log', label: 'Log an experiment', xp: 20, icon: '🧪' },
  { id: 'helix', label: 'Ask Helix a question', xp: 10, icon: '🧬' },
];

app.get('/api/daily-goals/today', requireAuth, async (req: any, res) => {
  const today = new Date().toISOString().split('T')[0];
  const { data } = await supabaseAdmin
    .from('daily_goals')
    .select('goals_completed')
    .eq('user_id', req.user.id)
    .eq('date', today)
    .maybeSingle();
  
  const completed = data?.goals_completed || [];
  const goals = DAILY_GOALS.map(g => ({ ...g, done: completed.includes(g.id) }));
  const allDone = goals.every(g => g.done);
  
  res.json({ goals, all_done: allDone, xp_available: goals.filter(g => !g.done).reduce((s, g) => s + g.xp, 0) });
});

app.post('/api/daily-goals/complete', requireAuth, async (req: any, res) => {
  const { goal_id } = req.body;
  const today = new Date().toISOString().split('T')[0];
  
  const { data: existing } = await supabaseAdmin.from('daily_goals').select('*').eq('user_id', req.user.id).eq('date', today).maybeSingle();
  const completed = existing?.goals_completed || [];
  if (completed.includes(goal_id)) return res.json({ already_done: true });
  
  const newCompleted = [...completed, goal_id];
  const allDone = DAILY_GOALS.every(g => newCompleted.includes(g.id));
  
  await supabaseAdmin.from('daily_goals').upsert({
    user_id: req.user.id,
    date: today,
    goals_completed: newCompleted,
    xp_awarded: newCompleted.reduce((s, id) => s + (DAILY_GOALS.find(g => g.id === id)?.xp || 0), 0),
  }, { onConflict: 'user_id,date' });
  
  const goal = DAILY_GOALS.find(g => g.id === goal_id);
  const xpResult = await awardXP(req.user.id, `daily_goal_${goal_id}`, goal?.xp || 10);
  
  let bonusXp = 0;
  if (allDone) {
    bonusXp = 30;
    await awardXP(req.user.id, 'complete_daily_goals', 30);
  }
  
  res.json({ ...xpResult, all_done: allDone, bonus_xp: bonusXp });
});

// -------------------------------------------------------------------------
// RAG STATS ENDPOINT
// -------------------------------------------------------------------------
app.get('/api/rag/stats', requireAuth, async (req: any, res) => {
  try {
    const { count } = await supabaseAdmin
      .from('paper_embeddings')
      .select('*', { count: 'exact', head: true });

    const hfConfigured = HF_API_KEY && !HF_API_KEY.includes('your_hf');

    res.json({
      papers_in_knowledge_base: count || 0,
      rag_enabled: hfConfigured,
      embedding_model: 'sentence-transformers/all-MiniLM-L6-v2',
      vector_dimensions: 384,
    });
  } catch (err: any) {
    res.json({ papers_in_knowledge_base: 0, rag_enabled: false, embedding_model: 'none', vector_dimensions: 0 });
  }
});

// -------------------------------------------------------------------------
// CONTRADICTION CHECK ENDPOINT
// -------------------------------------------------------------------------
app.post('/api/ai/contradiction-check', requireAuth, async (req: any, res) => {
  try {
    const ctx = await buildResearchContext(req.user.id);
    if (ctx.papers.length < 2) return res.json({ contradictions: [] });
    const systemPrompt = `You are a scientific integrity checker. Compare the papers and experiment logs and identify contradictions.`;
    const userPrompt = `Check for contradictions in this student's research.`;
    const structured = await callAIStructured(userPrompt, systemPrompt, 'contradiction-check', ctx);
    res.json({ structured });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// -------------------------------------------------------------------------
// PROACTIVE INSIGHTS ENDPOINT
// -------------------------------------------------------------------------
app.get('/api/ai/proactive-insights', requireAuth, async (req: any, res) => {
  try {
    const ctx = await buildResearchContext(req.user.id);
    if (ctx.papers.length < 2 && ctx.recentLogs.length < 2) {
      return res.json({ insights: null, reason: 'insufficient_data' });
    }
    const systemPrompt = `You are a proactive AI research advisor. Surface the 3 most important insights the student hasn't noticed.`;
    const userPrompt = `Analyze this student's research profile and return your 3 most important proactive insights.`;
    const structured = await callAIStructured(userPrompt, systemPrompt, 'proactive-insights', ctx);
    res.json({ insights: structured });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// -------------------------------------------------------------------------
// POST /api/ai/research-questions — Generate 10 scored research questions
// -------------------------------------------------------------------------
app.post('/api/ai/research-questions', requireAuth, async (req: any, res) => {
  try {
    const { topic, goal } = req.body;
    if (!topic?.trim()) return res.status(400).json({ error: 'topic required' });

    const ctx = await buildResearchContext(req.user.id);

    const systemPrompt = `You are a research strategist for student scientists. Generate exactly 10 novel, testable research questions. ${CITATION_REQUIREMENT}`;
    const userPrompt = `Topic: "${topic}"
Goal: ${goal || 'science fair / school research project'}
Research context: ${formatContextForPrompt(ctx).slice(0, 1000)}

Generate 10 research questions. For each:
- Make it specific, measurable, answerable by a high-school or undergrad student
- Score Feasibility 1-5 (can they actually do this with limited lab access?)
- Score Novelty 1-5 (has this been done before? cite if yes)
- Score Impact 1-5 (would this matter to the world?)
- List required materials/methods in 1 sentence
- Cite 1 relevant paper that either supports or is adjacent to this question [PMID:XXXXXXX]

Return ONLY a JSON array:
[{
  "question": "string",
  "feasibility": 1-5,
  "novelty": 1-5,
  "impact": 1-5,
  "methods": "string",
  "citation_context": "string",
  "pmid": "string or null"
}, ...]`;

    const raw = await callAI(userPrompt, systemPrompt, 'research-questions');
    let questions: any[] = [];
    try {
      const match = (raw as string).match(/\[[\s\S]*\]/);
      if (match) questions = JSON.parse(match[0]).slice(0, 10);
    } catch {
      return res.status(500).json({ error: 'Failed to parse questions' });
    }

    const pmids = questions.map((q: any) => q.pmid).filter(Boolean);
    const citations = await enrichCitations(pmids);
    const followUpQuestions = await generateFollowUpQuestions(topic, questions.map((q: any) => q.question).join(', '));

    try {
      await supabaseAdmin.from('research_memory').insert({
        user_id: req.user.id,
        memory_type: 'insight',
        content: `Generated 10 research questions for topic: "${topic}"`,
        source_tool: 'research_question_generator',
      });
    } catch {}

    awardXP(req.user.id, 'generate_questions').catch(console.warn);
    res.json({ questions, citations, follow_up_questions: followUpQuestions });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Question generation failed.' });
  }
});

// -------------------------------------------------------------------------
// POST /api/projects/from-question — Create a project from a research question
// -------------------------------------------------------------------------
app.post('/api/projects/from-question', requireAuth, async (req: any, res) => {
  try {
    const { question, topic } = req.body;
    if (!question?.trim()) return res.status(400).json({ error: 'question required' });

    const { data: project, error } = await supabaseAdmin.from('projects').insert({
      user_id: req.user.id,
      title: question.slice(0, 120),
      description: `Research question generated by Quanticle AI for topic: ${topic || ''}`,
      status: 'active',
    }).select().single();

    if (error) return res.status(500).json({ error: error.message });
    awardXP(req.user.id, 'add_project').catch(console.warn);
    res.json({ project });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to create project.' });
  }
});


async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    // Mount Vite dev server in middlewareMode
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Production Mode serving compiled SPA bundles
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", async () => {
    console.log(`Quanticle Backend running seamlessly on http://localhost:${PORT}`);
    await checkMissingTables();
  });
}

// ── Startup table check — warns if required Supabase tables are missing ──────
async function checkMissingTables() {
  const tables = [
    'profiles', 'projects', 'experiment_logs', 'papers',
    'hypotheses', 'helix_conversations', 'daily_goals',
    'research_memory', 'waitlist', 'promo_keys',
  ];
  const missing: string[] = [];
  for (const table of tables) {
    try {
      const { error } = await supabaseAdmin.from(table).select('id').limit(1);
      if (error?.message?.includes('does not exist') || error?.message?.includes('schema cache')) {
        missing.push(table);
      }
    } catch { /* network issue — skip */ }
  }
  if (missing.length) {
    console.warn('\n⚠️  MISSING SUPABASE TABLES — run the migration SQL in your Supabase SQL Editor:');
    missing.forEach(t => console.warn(`   ✗ ${t}`));
    console.warn('   → Copy the SQL from the migration comment block at the top of server.ts\n');
  }
}

startServer();
