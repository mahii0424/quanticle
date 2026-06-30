# Freebuff Prompt 12 — Supercharge Quanticle

## CONTEXT

Stack: React/Vite frontend + Express TypeScript backend (`server.ts`). Dark theme: `#0a0e27` bg, `#1a1f3a` surfaces, `#00C2A8` teal. Supabase for all storage. All previous sessions complete — RAG, citations, XP, manuscripts, extraction tables, follow-up chips, peer review personas, Semantic Scholar, DataHub AI stats all implemented. TypeScript currently has zero errors.

## GROUND RULES

- `tsc --noEmit` zero errors — non-negotiable
- All AI calls: `callAIWithRAG` + `requireAuth` + `buildResearchContext`
- All AI outputs include citations via `extractCitations` / `enrichCitations`
- All API calls relative URLs — no localhost
- Mobile-responsive

---

## FEATURE 1 — PAPER ANNOTATIONS & STICKY NOTES (PaperManagement.tsx + server.ts)

### What it does
Every paper in the library gets a personal annotation panel — a persistent sticky note the student writes about WHY they saved this paper, what they agree/disagree with, and how it connects to their hypothesis. These annotations are embedded into RAG so when Helix answers questions, it uses the student's own notes as context.

### 1A. Database migration (server.ts — SQL block at top with other migrations)

```sql
-- Add notes column to papers
alter table papers add column if not exists user_notes text;
alter table papers add column if not exists notes_updated_at timestamptz;
```

### 1B. New endpoint (server.ts)

```typescript
// PATCH /api/papers/:id/notes — Save annotation to a paper
app.patch('/api/papers/:id/notes', requireAuth, async (req: any, res) => {
  try {
    const { notes } = req.body;
    if (typeof notes !== 'string') return res.status(400).json({ error: 'notes must be a string' });
    const { data, error } = await supabaseAdmin
      .from('papers')
      .update({ user_notes: notes, notes_updated_at: new Date().toISOString() })
      .eq('id', req.params.id)
      .eq('user_id', req.user.id)
      .select('id, user_notes, notes_updated_at')
      .single();
    if (error) return res.status(500).json({ error: error.message });

    // Re-embed the paper with notes included so RAG picks up the student's perspective
    try {
      const paperData = await supabaseAdmin.from('papers').select('title, abstract, user_notes').eq('id', req.params.id).single();
      if (paperData.data) {
        const textToEmbed = `${paperData.data.title}\n\n${paperData.data.abstract || ''}\n\nStudent's notes: ${notes}`;
        const embeddingResp = await fetch('https://api-inference.huggingface.co/pipeline/feature-extraction/sentence-transformers/all-MiniLM-L6-v2', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${process.env.HUGGINGFACE_API_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ inputs: textToEmbed.slice(0, 512) }),
        });
        if (embeddingResp.ok) {
          const embData = await embeddingResp.json();
          const embedding = Array.isArray(embData[0]) ? embData[0] : embData;
          await supabaseAdmin.from('papers').update({ embedding }).eq('id', req.params.id);
        }
      }
    } catch (embedErr) {
      console.warn('[Notes] Re-embedding failed (non-critical):', embedErr);
    }

    res.json({ success: true, data });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});
```

### 1C. Update `buildResearchContext` to include paper notes

In `buildResearchContext` (find the papers fetch), change:
```typescript
// Current:
supabaseAdmin.from('papers').select('title, authors, year, abstract, summary_json').eq('user_id', userId).order('created_at', { ascending: false }).limit(8),

// Change to:
supabaseAdmin.from('papers').select('title, authors, year, abstract, summary_json, user_notes').eq('user_id', userId).order('created_at', { ascending: false }).limit(8),
```

And in `formatContextForPrompt` (or wherever context is formatted into the prompt), add after the papers section:
```typescript
// Add to paper context block:
const papersWithNotes = ctx.papers?.filter((p: any) => p.user_notes);
if (papersWithNotes?.length > 0) {
  contextBlock += `\nStudent's notes on their papers:\n${papersWithNotes.map((p: any) => `• "${p.title}": ${p.user_notes}`).join('\n')}`;
}
```

### 1D. Annotation UI in PaperManagement.tsx

In the paper detail panel (where `selectedPaperDetails` renders), below the abstract and ABOVE the Related Papers section, add:

```tsx
{/* Personal Annotation */}
<div className="mt-4 pt-4 border-t border-[#2a3050]">
  <div className="flex items-center justify-between mb-2">
    <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
      <StickyNote className="w-3 h-3 text-amber-400" />
      My Notes
    </p>
    {notesSaved && <span className="text-[10px] text-emerald-400 font-mono">✓ Saved</span>}
  </div>
  <textarea
    value={paperNotes}
    onChange={(e) => { setPaperNotes(e.target.value); setNotesSaved(false); }}
    onBlur={handleSaveNotes}
    placeholder="Why did you save this paper? What do you agree/disagree with? How does it connect to your hypothesis?..."
    rows={4}
    className="w-full bg-[#0a0e27] border border-[#2a3050] focus:border-amber-400/50 rounded-lg p-3 text-xs text-gray-200 placeholder-gray-600 resize-none outline-none transition-colors font-mono"
  />
  <p className="text-[10px] text-gray-600 mt-1">Notes are embedded into your AI context — Helix will reference them when answering questions.</p>
</div>
```

State required:
```typescript
const [paperNotes, setPaperNotes] = useState('');
const [notesSaved, setNotesSaved] = useState(false);
const [notesSaving, setNotesSaving] = useState(false);
```

When `selectedPaperDetails` changes, initialize `paperNotes`:
```typescript
useEffect(() => {
  if (selectedPaperDetails) {
    setPaperNotes((selectedPaperDetails as any).user_notes || '');
    setNotesSaved(false);
  }
}, [selectedPaperDetails?.id]);
```

`handleSaveNotes`:
```typescript
const handleSaveNotes = async () => {
  if (!selectedPaperDetails || notesSaving) return;
  setNotesSaving(true);
  try {
    await fetch(`/api/papers/${selectedPaperDetails.id}/notes`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${accessToken}` },
      body: JSON.stringify({ notes: paperNotes }),
    });
    setNotesSaved(true);
    // Update local paper state so notes persist without refetch
    onPapersUpdate(papers.map(p => p.id === selectedPaperDetails.id ? { ...p, user_notes: paperNotes } as any : p));
  } catch (err) {
    console.error('[Notes] Save failed:', err);
  } finally {
    setNotesSaving(false);
  }
};
```

Import `StickyNote` from lucide-react. Add `user_notes?: string` to the `Paper` interface in `types.ts`.

---

## FEATURE 2 — HELIX CONVERSATION MEMORY (server.ts + HelixMascot.tsx)

### What it does
Right now, every Helix session starts fresh. This feature saves the last 20 messages of each conversation to Supabase, keyed by `user_id + project_id`. When the user reopens Helix, their conversation resumes exactly where they left off.

### 2A. Database migration

```sql
create table if not exists helix_conversations (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  project_id uuid references projects(id) on delete cascade,
  messages jsonb not null default '[]',
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique(user_id, project_id)
);
```

Note: `project_id` is nullable — users without a project still get a global conversation saved.

### 2B. New endpoints (server.ts)

```typescript
// GET /api/helix/conversation — load conversation history
app.get('/api/helix/conversation', requireAuth, async (req: any, res) => {
  try {
    const projectId = req.query.project_id as string | undefined;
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
    res.json({ messages: [] }); // Never crash — return empty on error
  }
});

// POST /api/helix/conversation — save conversation history
app.post('/api/helix/conversation', requireAuth, async (req: any, res) => {
  try {
    const { messages, project_id } = req.body;
    if (!Array.isArray(messages)) return res.status(400).json({ error: 'messages must be array' });
    
    // Keep only the last 20 messages to stay within storage limits
    const trimmed = messages.slice(-20);
    
    const upsertData: any = {
      user_id: req.user.id,
      messages: trimmed,
      updated_at: new Date().toISOString(),
    };
    if (project_id) upsertData.project_id = project_id;
    
    const { error } = await supabaseAdmin
      .from('helix_conversations')
      .upsert(upsertData, {
        onConflict: project_id ? 'user_id,project_id' : 'user_id',
        ignoreDuplicates: false,
      });
    
    if (error) console.warn('[Helix] Conversation save error:', error.message);
    res.json({ success: true });
  } catch (err: any) {
    res.json({ success: false }); // Never crash
  }
});

// DELETE /api/helix/conversation — clear history
app.delete('/api/helix/conversation', requireAuth, async (req: any, res) => {
  try {
    await supabaseAdmin.from('helix_conversations').delete().eq('user_id', req.user.id);
    res.json({ success: true });
  } catch {
    res.json({ success: false });
  }
});
```

### 2C. HelixMascot.tsx — load and save conversation

Add props:
```typescript
interface HelixMascotProps {
  // ... existing props ...
  activeProjectId?: string;
}
```

Add to state:
```typescript
const [conversationLoaded, setConversationLoaded] = useState(false);
```

Load conversation when panel opens:
```typescript
useEffect(() => {
  if (!panelOpen || conversationLoaded || !accessToken) return;
  
  const loadConversation = async () => {
    try {
      const url = activeProjectId 
        ? `/api/helix/conversation?project_id=${activeProjectId}`
        : '/api/helix/conversation';
      const result = await fetchWithErrorHandling<{ messages: Message[] }>(url, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      }, accessToken);
      
      if (result.success && result.data.messages?.length > 0) {
        // Restore saved messages but keep the greeting if they have no history
        setMessages(result.data.messages);
      }
    } catch { /* Keep default greeting */ }
    setConversationLoaded(true);
  };
  
  loadConversation();
}, [panelOpen, conversationLoaded, activeProjectId, accessToken]);
```

Save conversation after every AI response (debounced — save after 2 seconds of inactivity):
```typescript
// After setMessages in the AI response handler:
const saveTimer = setTimeout(async () => {
  try {
    const currentMessages = [...messages, { role: 'assistant', content: text, structured, citations: data.citations || [], follow_up_questions: data.follow_up_questions || [] }];
    await fetchWithErrorHandling('/api/helix/conversation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: currentMessages.slice(-20), project_id: activeProjectId || null }),
    }, accessToken);
  } catch { /* silent */ }
}, 2000);
return () => clearTimeout(saveTimer);
```

Wire `clearMessages` slash command to also clear server:
```typescript
case '/clear':
  setMessages([{ role: 'assistant', content: 'Chat history cleared. What are we researching today?' }]);
  setConversationLoaded(false);
  fetchWithErrorHandling('/api/helix/conversation', { method: 'DELETE' }, accessToken).catch(() => {});
  break;
```

Show a "Conversation resumed from [date]" indicator at the top of restored conversations:
```tsx
{conversationLoaded && messages.length > 1 && (
  <div className="text-center py-1">
    <span className="text-[10px] text-gray-600 font-mono bg-[#1a1f3a] px-2 py-0.5 rounded">
      ↑ Previous conversation · /clear to reset
    </span>
  </div>
)}
```

---

## FEATURE 3 — GLOBAL COMMAND PALETTE UPGRADE (CommandPalette.tsx + server.ts)

### What it already has
`CommandPalette` exists and is triggered by `Cmd+K`. It searches projects, papers, logs.

### What to add

**3A. AI Actions in command palette:**

Add a section of quick AI actions that fire immediately when selected:

```typescript
// Static action items always shown when palette opens:
const QUICK_ACTIONS = [
  { id: 'action-helix', type: 'action' as const, title: 'Ask Helix a question', subtitle: 'Open AI research assistant', icon: <Brain />, action: () => { onClose(); window.dispatchEvent(new CustomEvent('helix-prefill', { detail: { question: query || '' } })); } },
  { id: 'action-research', type: 'action' as const, title: 'Run deep research on...', subtitle: 'Start a literature review', icon: <Search />, action: () => { onNavigate('literature_review'); onClose(); } },
  { id: 'action-protocol', type: 'action' as const, title: 'Generate protocol for...', subtitle: 'Create a new lab procedure', icon: <FlaskConical />, action: () => { onNavigate('protocols'); onClose(); } },
  { id: 'action-log', type: 'action' as const, title: 'Add experiment log', subtitle: 'Record today\'s results', icon: <ListPlus />, action: () => { onNavigate('projects'); onClose(); } },
];
```

**3B. Semantic search endpoint (server.ts):**

```typescript
// GET /api/search?q=... — semantic search across papers, logs, protocols
app.get('/api/search', requireAuth, async (req: any, res) => {
  try {
    const q = (req.query.q as string || '').trim();
    if (!q || q.length < 2) return res.json({ results: [] });

    const [papersRes, logsRes] = await Promise.all([
      supabaseAdmin.from('papers').select('id, title, authors, year, abstract, user_notes').eq('user_id', req.user.id).order('created_at', { ascending: false }).limit(50),
      supabaseAdmin.from('experiment_logs').select('id, title, content, created_at').eq('user_id', req.user.id).order('created_at', { ascending: false }).limit(50),
    ]);

    const ql = q.toLowerCase();
    
    const paperResults = (papersRes.data || [])
      .filter(p => 
        p.title?.toLowerCase().includes(ql) || 
        p.abstract?.toLowerCase().includes(ql) || 
        p.authors?.toLowerCase().includes(ql) ||
        p.user_notes?.toLowerCase().includes(ql)
      )
      .slice(0, 5)
      .map(p => ({ id: p.id, type: 'paper', title: p.title, subtitle: `${p.authors || ''} · ${p.year || ''}` }));

    const logResults = (logsRes.data || [])
      .filter(l => l.title?.toLowerCase().includes(ql) || l.content?.toLowerCase().includes(ql))
      .slice(0, 5)
      .map(l => ({ id: l.id, type: 'log', title: l.title || 'Untitled log', subtitle: new Date(l.created_at).toLocaleDateString() }));

    res.json({ results: [...paperResults, ...logResults] });
  } catch (err: any) {
    res.json({ results: [] });
  }
});
```

**3C. CommandPalette.tsx upgrades:**

Replace the current search logic to call `GET /api/search?q=${query}` for live results, merge with QUICK_ACTIONS, and display in sections:

```tsx
// Section headers in results:
// "Quick Actions" — always show QUICK_ACTIONS filtered by query
// "Papers" — paper results
// "Lab Logs" — log results
// "Navigate" — nav items (home, literature, protocols, etc.)
```

Add keyboard navigation: up/down arrows move selection, Enter fires action.

Show keyboard shortcut hints: `⌘K` in the trigger button.

---

## FEATURE 4 — ONBOARDING QUIZ (Onboarding.tsx + server.ts)

This was deferred from Prompt 9. The `Onboarding.tsx` component exists — add the quiz to it.

### What it does
When a new user signs up and has no profile data (`onboarding_step < 4`), show a 4-step Duolingo-style wizard. Each step is a simple choice. Results write to `profiles` table: `scientist_type`, `experience_level`, `research_goals`, `onboarding_step`.

### 4A. Check if user needs onboarding

In `App.tsx`, after profile loads, if `profile.onboarding_step < 4`, show `<Onboarding />` modal overlay instead of the main app. After onboarding completes, set `profile.onboarding_step = 4` and show the app.

Add to App.tsx:
```typescript
const showOnboarding = profile && (profile.onboarding_step === undefined || profile.onboarding_step < 4);
```

In the JSX, above the main content area:
```tsx
{showOnboarding && profile && (
  <div className="fixed inset-0 z-50 bg-[#0a0e27] flex items-center justify-center">
    <Onboarding
      profile={profile}
      onComplete={(updatedProfile) => {
        setProfile(updatedProfile);
      }}
    />
  </div>
)}
```

### 4B. Onboarding.tsx — Complete rewrite with quiz

The component receives `{ profile, onComplete }`. Render a 4-step wizard:

```typescript
interface OnboardingProps {
  profile: Profile;
  onComplete: (updatedProfile: Profile) => void;
}

const STEPS = [
  {
    step: 1,
    question: "What type of scientist are you?",
    emoji: "🔬",
    subtitle: "This helps Helix personalize every response",
    options: [
      { value: 'biology', label: 'Biologist', emoji: '🧬', description: 'Cells, organisms, ecology' },
      { value: 'chemistry', label: 'Chemist', emoji: '⚗️', description: 'Molecules, reactions, synthesis' },
      { value: 'physics', label: 'Physicist', emoji: '⚛️', description: 'Forces, energy, matter' },
      { value: 'environmental', label: 'Environmental Scientist', emoji: '🌍', description: 'Climate, ecology, sustainability' },
      { value: 'cs', label: 'Computational', emoji: '💻', description: 'Algorithms, data science, AI' },
      { value: 'interdisciplinary', label: 'Interdisciplinary', emoji: '🌐', description: 'Multiple fields' },
    ],
  },
  {
    step: 2,
    question: "What's your experience level?",
    emoji: "📚",
    subtitle: "Helix adapts its explanations and vocabulary to your level",
    options: [
      { value: 'middle_school', label: 'Middle School', emoji: '🌱', description: 'Grades 6–8, first science fair' },
      { value: 'high_school', label: 'High School', emoji: '🚀', description: 'Grades 9–12, AP/IB courses' },
      { value: 'undergrad', label: 'Undergraduate', emoji: '🎓', description: 'University level research' },
      { value: 'graduate', label: 'Graduate/Masters', emoji: '🔭', description: 'Advanced research training' },
    ],
  },
  {
    step: 3,
    question: "What's your main research goal?",
    emoji: "🎯",
    subtitle: "We'll surface the most relevant tools first",
    options: [
      { value: 'science_fair', label: 'Science Fair', emoji: '🏆', description: 'ISEF, state competitions' },
      { value: 'publication', label: 'Publish a Paper', emoji: '📄', description: 'Journal or preprint submission' },
      { value: 'lab_internship', label: 'Lab Internship', emoji: '🧪', description: 'Working in a research lab' },
      { value: 'curiosity', label: 'Curiosity & Learning', emoji: '✨', description: 'Self-directed exploration' },
    ],
  },
  {
    step: 4,
    question: "What's your active research topic?",
    emoji: "💡",
    subtitle: "Type anything — Helix will look up papers for you right now",
    freeText: true,
    placeholder: "e.g. CRISPR gene editing in cancer therapy...",
  },
];
```

Render each step with:
- Large centered emoji and question
- Progress bar (step 1/4 → 4/4)
- Option cards as a 2-3 column grid (on step 4: a text input)
- "Skip" link bottom-right
- Animated transitions between steps (slide left)

On step completion, call `PATCH /api/profile` to save:
```typescript
const handleStepComplete = async (value: string) => {
  const fieldMap: Record<number, string> = {
    1: 'scientist_type',
    2: 'experience_level', 
    3: 'research_goals',
    4: 'research_topic',
  };
  
  const updateData = {
    [fieldMap[currentStep]]: value,
    onboarding_step: currentStep,
  };
  
  await fetchWithErrorHandling('/api/profile', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updateData),
  }, accessToken);
  
  if (currentStep < 4) {
    setCurrentStep(s => s + 1);
    setSelections(prev => ({ ...prev, [fieldMap[currentStep]]: value }));
  } else {
    // Final step — mark onboarding complete
    await fetchWithErrorHandling('/api/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ onboarding_step: 4 }),
    }, accessToken);
    
    // Award welcome XP
    await fetchWithErrorHandling('/api/xp/award', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'onboarding_complete' }),
    }, accessToken);
    
    const updatedProfile = { ...profile, ...selections, [fieldMap[currentStep]]: value, onboarding_step: 4 };
    onComplete(updatedProfile as Profile);
  }
};
```

Style: Each option card is `140px × 120px`, dark surface `#1a1f3a`, hover glows teal, selected card has `border-[#00C2A8] bg-[#00C2A8]/10`. Big emoji (2xl), label bold white, description tiny gray below.

Add to `XP_TABLE` in server.ts: `onboarding_complete: 50`

---

## FEATURE 5 — HELIX PERSONA SELECTOR REDESIGN (HelixMascot.tsx)

### Current state
Persona switching exists but is hidden in a dropdown that's hard to find.

### Redesign
Show personas as horizontally scrollable icon chips INSIDE the chat panel, at the very top above the message thread:

```tsx
{/* Persona chips — scrollable horizontal bar */}
<div className="flex items-center gap-1.5 px-3 py-2 border-b border-[#1a1f3a] overflow-x-auto scrollbar-none">
  {[
    { id: 'default', label: 'Helix', emoji: '🧬' },
    { id: 'statistician', label: 'Stats', emoji: '📊' },
    { id: 'methodologist', label: 'Methods', emoji: '🔬' },
    { id: 'writing_coach', label: 'Writing', emoji: '✍️' },
    { id: 'ideation', label: 'Ideas', emoji: '💡' },
  ].map(p => (
    <button
      key={p.id}
      onClick={() => setPersona(p.id as any)}
      className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-mono whitespace-nowrap transition-all border ${
        persona === p.id
          ? 'bg-[#00C2A8] text-black border-[#00C2A8] font-bold'
          : 'bg-[#1a1f3a] text-gray-400 border-[#2a3050] hover:border-[#00C2A8] hover:text-[#00C2A8]'
      }`}
    >
      <span>{p.emoji}</span> {p.label}
    </button>
  ))}
</div>
```

Remove the existing persona dropdown/selector wherever it currently lives and replace with this bar.

---

## FEATURE 6 — PROJECT LOGGER TIMELINE + AI HYPOTHESIS TRACKER (ProjectLogger.tsx + server.ts)

### What it does
The biggest gap in the "lab notebook" feature: students have logs but no visual sense of how their experiment is progressing over time or whether their data is converging on their hypothesis.

### 6A. New endpoint

```typescript
// POST /api/projects/:id/hypothesis-check
// Analyzes all logs for a project against the stated hypothesis and returns a verdict
app.post('/api/projects/:id/hypothesis-check', requireAuth, async (req: any, res) => {
  try {
    const projectId = req.params.id;
    const ctx = await buildResearchContext(req.user.id);
    
    const { data: project } = await supabaseAdmin
      .from('projects')
      .select('name, description, hypothesis')
      .eq('id', projectId)
      .eq('user_id', req.user.id)
      .single();
    
    if (!project) return res.status(404).json({ error: 'Project not found' });
    
    const { data: logs } = await supabaseAdmin
      .from('experiment_logs')
      .select('title, content, created_at, outcome')
      .eq('project_id', projectId)
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: true })
      .limit(30);
    
    if (!logs?.length) return res.status(400).json({ error: 'No logs yet' });
    
    const systemPrompt = `You are a rigorous scientific mentor reviewing a student's experimental progress. Be honest but encouraging. ${CITATION_REQUIREMENT}`;
    const userPrompt = `Project: "${project.name}"
Hypothesis: "${project.hypothesis || 'Not stated'}"
Description: "${project.description || ''}"

Experiment logs (${logs.length} total):
${logs.map((l, i) => `Log ${i + 1} (${new Date(l.created_at).toLocaleDateString()}): ${l.title || 'Untitled'}\n${(l.content || '').slice(0, 300)}`).join('\n\n')}

Analyze whether the student's experimental data is:
1. Supporting, contradicting, or inconclusive for their hypothesis
2. Showing any patterns or trends across experiments
3. Missing any critical controls or variables
4. Ready to draw a conclusion

Return a structured JSON analysis:
{
  "verdict": "supporting" | "contradicting" | "inconclusive" | "insufficient_data",
  "confidence": 0-100,
  "summary": "2-3 sentence honest assessment",
  "supporting_evidence": ["specific log entries or patterns that support"],
  "contradicting_evidence": ["specific findings that contradict"],
  "gaps": ["what's missing to draw a conclusion"],
  "recommended_next_experiment": "specific suggestion for next log entry",
  "pmid_citations": ["relevant PMIDs if available"]
}`;

    const result = await callAIWithRAG(userPrompt, userPrompt, systemPrompt, 'hypothesis-check', ctx, false, 3) as string;
    
    let analysis: any = {};
    try {
      const jsonMatch = result.match(/\{[\s\S]*\}/);
      if (jsonMatch) analysis = JSON.parse(jsonMatch[0]);
    } catch { analysis = { verdict: 'inconclusive', summary: result.slice(0, 500) }; }
    
    const citations = await enrichCitations(analysis.pmid_citations || []);
    res.json({ analysis, citations });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});
```

### 6B. ProjectLogger.tsx — Hypothesis Tracker panel

When a project is selected and has logs, show a "Check Hypothesis" button. Clicking runs the analysis and shows a verdict panel:

```tsx
{/* Hypothesis Tracker — only show when project has ≥3 logs */}
{selectedProject && projectLogs.length >= 3 && (
  <div className="mt-4 p-4 bg-[#0a0e27] border border-[#2a3050] rounded-lg">
    <div className="flex items-center justify-between mb-3">
      <div className="flex items-center gap-2">
        <Target className="w-4 h-4 text-[#00C2A8]" />
        <span className="text-xs font-bold text-white uppercase tracking-wider">Hypothesis Status</span>
      </div>
      <button
        onClick={handleHypothesisCheck}
        disabled={hypothesisLoading}
        className="text-[11px] bg-[#1a1f3a] border border-[#2a3050] hover:border-[#00C2A8] text-gray-300 px-3 py-1 rounded transition-colors disabled:opacity-50"
      >
        {hypothesisLoading ? 'Analyzing...' : 'Analyze'}
      </button>
    </div>
    
    {hypothesisResult && (
      <div className="space-y-3">
        {/* Verdict badge */}
        <div className={`flex items-center gap-2 p-3 rounded-lg border ${
          hypothesisResult.verdict === 'supporting' ? 'bg-emerald-900/20 border-emerald-700/30' :
          hypothesisResult.verdict === 'contradicting' ? 'bg-red-900/20 border-red-700/30' :
          'bg-amber-900/20 border-amber-700/30'
        }`}>
          <span className="text-xl">
            {hypothesisResult.verdict === 'supporting' ? '✅' :
             hypothesisResult.verdict === 'contradicting' ? '❌' : '⚠️'}
          </span>
          <div>
            <p className={`text-xs font-bold uppercase ${
              hypothesisResult.verdict === 'supporting' ? 'text-emerald-400' :
              hypothesisResult.verdict === 'contradicting' ? 'text-red-400' : 'text-amber-400'
            }`}>
              {hypothesisResult.verdict.replace('_', ' ')} · {hypothesisResult.confidence}% confidence
            </p>
            <p className="text-xs text-gray-300 mt-0.5">{hypothesisResult.summary}</p>
          </div>
        </div>
        
        {/* Gaps */}
        {hypothesisResult.gaps?.length > 0 && (
          <div>
            <p className="text-[10px] text-gray-500 font-mono uppercase mb-1">What's missing</p>
            {hypothesisResult.gaps.map((gap: string, i: number) => (
              <p key={i} className="text-xs text-amber-300 flex items-start gap-1.5 mb-1">
                <span className="text-amber-500 mt-0.5">→</span> {gap}
              </p>
            ))}
          </div>
        )}
        
        {/* Next experiment */}
        {hypothesisResult.recommended_next_experiment && (
          <div className="bg-[#1a1f3a] border border-[#00C2A8]/20 rounded p-2.5">
            <p className="text-[10px] text-[#00C2A8] font-mono uppercase mb-1">Recommended next experiment</p>
            <p className="text-xs text-gray-200">{hypothesisResult.recommended_next_experiment}</p>
          </div>
        )}
      </div>
    )}
    
    {!hypothesisResult && !hypothesisLoading && (
      <p className="text-xs text-gray-500">Click Analyze to check if your {projectLogs.length} log entries support your hypothesis.</p>
    )}
  </div>
)}
```

State: `const [hypothesisResult, setHypothesisResult] = useState<any>(null)`, `const [hypothesisLoading, setHypothesisLoading] = useState(false)`.

Reset `hypothesisResult` to null when `selectedProject` changes.

Import `Target` from lucide-react.

---

## FEATURE 7 — EXPORT CENTER (server.ts + new ExportCenter button in App.tsx)

### What it does
One-click export of any content as a formatted markdown file. Students need this for sharing research with teachers and submitting to competitions.

### 7A. Export endpoint (server.ts)

```typescript
// POST /api/export/markdown — compile and return a markdown export
app.post('/api/export/markdown', requireAuth, async (req: any, res) => {
  try {
    const { type, content, title } = req.body;
    // type: 'literature_review' | 'protocol' | 'manuscript' | 'lab_report'
    
    const header = `# ${title || 'Quanticle Export'}
**Generated by Quanticle Research Platform**
**Date:** ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
**Type:** ${(type || 'research').replace('_', ' ').toUpperCase()}

---

`;

    const fullMarkdown = header + (content || '');
    
    res.setHeader('Content-Type', 'text/markdown');
    res.setHeader('Content-Disposition', `attachment; filename="${(title || 'export').replace(/[^a-z0-9]/gi, '-').toLowerCase()}.md"`);
    res.send(fullMarkdown);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});
```

### 7B. Export button component — add inline (not a separate file)

Add a reusable `ExportMarkdownButton` in `AIResponseRenderer.tsx` (exported):

```tsx
export function ExportMarkdownButton({ content, title, type }: { content: string; title: string; type?: string }) {
  const handleExport = async () => {
    const resp = await fetch('/api/export/markdown', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content, title, type }),
    });
    if (resp.ok) {
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${title.replace(/[^a-z0-9]/gi, '-').toLowerCase()}.md`;
      a.click();
      URL.revokeObjectURL(url);
    }
  };
  
  return (
    <button
      onClick={handleExport}
      className="flex items-center gap-1.5 text-[11px] text-gray-400 hover:text-[#00C2A8] transition-colors"
      title="Export as Markdown"
    >
      <Download className="w-3 h-3" />
      Export .md
    </button>
  );
}
```

Wire `ExportMarkdownButton` into:
- `LiteratureReview.tsx` — next to the existing Download button, passing `result.synthesis` as content
- `ManuscriptGenerator.tsx` — next to the Copy button
- `ProtocolGenerator.tsx` — next to the print/copy button

---

## VERIFICATION

- [ ] `tsc --noEmit` zero errors
- [ ] `PATCH /api/papers/:id/notes` saves and re-embeds paper notes
- [ ] Paper detail panel shows textarea for notes; saves on blur; shows "✓ Saved"
- [ ] `user_notes` field on Paper interface in types.ts
- [ ] Notes appear in `buildResearchContext` paper section
- [ ] `GET /api/helix/conversation` returns saved messages
- [ ] `POST /api/helix/conversation` saves last 20 messages
- [ ] Helix conversation persists across page refreshes (test: reload, reopen Helix)
- [ ] "↑ Previous conversation · /clear to reset" banner shows on restored conversations
- [ ] `/clear` deletes server-side history AND clears local messages
- [ ] `GET /api/search?q=` returns matching papers + logs
- [ ] CommandPalette shows Quick Actions at top; searches live as user types
- [ ] New users with `onboarding_step < 4` see the 4-step quiz before the main app
- [ ] Each onboarding step saves to Supabase and advances the step counter
- [ ] Completing onboarding awards 50 XP and shows the main app
- [ ] Persona chips visible inside Helix panel (horizontal bar, no dropdown)
- [ ] `POST /api/projects/:id/hypothesis-check` returns `{ verdict, confidence, summary, gaps, recommended_next_experiment }`
- [ ] Hypothesis tracker shows after ≥3 logs with colored verdict badge
- [ ] Verdict resets when switching projects
- [ ] `POST /api/export/markdown` returns downloadable .md file with header
- [ ] Export button in LiteratureReview, ManuscriptGenerator, ProtocolGenerator
- [ ] `ExportMarkdownButton` exported from AIResponseRenderer.tsx

## REPORT

Every file modified. `tsc --noEmit` clean. Show one sample hypothesis analysis JSON.
