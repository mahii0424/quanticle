'use client';

import { useState, useMemo, useCallback } from 'react';
import {
  Loader2, ArrowRight, Copy, Check, Plus, Trash2, ChevronDown, ChevronRight,
  FlaskConical, LayoutGrid, Database, ShieldCheck, BookOpen
} from 'lucide-react';
import type { PICOData } from '@/types/database';

type Tab = 'pico' | 'screening' | 'extraction' | 'quality';

interface ScreeningPaper {
  id: string;
  title: string;
  authors: string;
  year: number;
  status: 'identified' | 'screening' | 'included' | 'excluded';
}

interface ExtractionRow {
  id: string;
  studyId: string;
  year: string;
  country: string;
  sampleTreatment: string;
  sampleControl: string;
  population: string;
  intervention: string;
  outcomeType: 'continuous' | 'binary';
  meanTreatment: string;
  sdTreatment: string;
  meanControl: string;
  sdControl: string;
  eventsTreatment: string;
  totalTreatment: string;
  eventsControl: string;
  totalControl: string;
  robRandomization: string;
  robDeviations: string;
  robMissing: string;
  robMeasurement: string;
  robSelection: string;
}

type RiskLevel = 'low' | 'some-concerns' | 'high' | 'no-info' | '';

interface QualityDomain {
  key: string;
  label: string;
  questions: string[];
  rating: RiskLevel;
  questionRatings: Record<string, RiskLevel>;
}

interface QualityAssessment {
  tool: string;
  domains: QualityDomain[];
}

const RISK_COLORS: Record<string, { bg: string; text: string; border: string; fill: string }> = {
  low: { bg: 'bg-emerald-500/10', text: 'text-emerald-400', border: 'border-emerald-500/30', fill: '#10b981' },
  'some-concerns': { bg: 'bg-amber-500/10', text: 'text-amber-400', border: 'border-amber-500/30', fill: '#f59e0b' },
  high: { bg: 'bg-rose-500/10', text: 'text-rose-400', border: 'border-rose-500/30', fill: '#f43f5e' },
  'no-info': { bg: 'bg-zinc-500/10', text: 'text-zinc-400', border: 'border-zinc-500/30', fill: '#71717a' },
};

const RISK_LABELS: Record<string, string> = {
  low: 'Low risk',
  'some-concerns': 'Some concerns',
  high: 'High risk',
  'no-info': 'No info',
};

const ROB2_DOMAINS: { key: string; label: string; questions: string[] }[] = [
  {
    key: 'randomization',
    label: 'Bias arising from the randomization process',
    questions: [
      'Was the allocation sequence random?',
      'Was the allocation sequence concealed until participants were enrolled and assigned to interventions?',
      'Did baseline differences between groups suggest a problem in the randomization process?',
    ],
  },
  {
    key: 'deviations',
    label: 'Bias due to deviations from intended interventions',
    questions: [
      'Were participants aware of their assigned intervention?',
      'Were carers and people delivering the interventions aware of participants\' assigned intervention?',
      'Were there differences between groups in interventions other than the intended intervention?',
      'Were these deviations likely to affect the outcome?',
      'Were these deviations balanced across groups?',
      'Were appropriate methods used to control for the effects of deviations?',
    ],
  },
  {
    key: 'missing',
    label: 'Bias due to missing outcome data',
    questions: [
      'Were data for this outcome available for all, or nearly all, participants randomized?',
      'Is there evidence that results were biased due to missing outcome data?',
      'Were missing outcome data likely to depend on its true value?',
      'Is it likely that missing outcome data depended on its true value?',
    ],
  },
  {
    key: 'measurement',
    label: 'Bias in measurement of the outcome',
    questions: [
      'Was the method of measuring the outcome inappropriate?',
      'Could measurement or determination of the outcome have differed between groups?',
      'Were outcome assessors aware of the intervention received by study participants?',
      'Could knowledge of the intervention have affected assessment of the outcome?',
      'Were appropriate methods used to control for effects of awareness?',
    ],
  },
  {
    key: 'selection',
    label: 'Bias in selection of the reported result',
    questions: [
      'Were the data that produced this result analysed in accordance with a pre-specified analysis plan?',
      'Is the analysis selected from multiple eligible outcome measurements?',
      'Is the analysis selected from multiple eligible analyses of the data?',
    ],
  },
];

const NOS_ITEMS: { key: string; label: string; category: string }[] = [
  { key: 'representativeness', label: 'Representativeness of the exposed cohort', category: 'Selection' },
  { key: 'selection-non-exposed', label: 'Selection of the non-exposed cohort', category: 'Selection' },
  { key: 'ascertainment', label: 'Ascertainment of exposure', category: 'Selection' },
  { key: 'outcome-absent', label: 'Demonstration that outcome of interest was not present at start', category: 'Selection' },
  { key: 'comparability', label: 'Comparability of cohorts (comparability on basis of design/analysis)', category: 'Comparability' },
  { key: 'outcome-assessment', label: 'Assessment of outcome', category: 'Outcome' },
  { key: 'followup-length', label: 'Was follow-up long enough for outcomes to occur?', category: 'Outcome' },
  { key: 'followup-adequacy', label: 'Adequacy of follow-up of cohorts (loss to follow-up <20%)', category: 'Outcome' },
];

const ROBINS_I_DOMAINS: { key: string; label: string }[] = [
  { key: 'confounding', label: 'Bias due to confounding' },
  { key: 'participant-selection', label: 'Bias due to selection of participants into the study' },
  { key: 'classification', label: 'Bias in classification of interventions' },
  { key: 'deviations-noni', label: 'Bias due to deviations from intended interventions' },
  { key: 'missing-noni', label: 'Bias due to missing data' },
  { key: 'measurement-noni', label: 'Bias in measurement of outcomes' },
  { key: 'reporting-noni', label: 'Bias in selection of the reported result' },
];

function emptyExtraction(): ExtractionRow {
  return {
    id: Date.now().toString() + Math.random().toString(36).slice(2),
    studyId: '', year: '', country: '', sampleTreatment: '', sampleControl: '',
    population: '', intervention: '',
    outcomeType: 'continuous',
    meanTreatment: '', sdTreatment: '', meanControl: '', sdControl: '',
    eventsTreatment: '', totalTreatment: '', eventsControl: '', totalControl: '',
    robRandomization: '', robDeviations: '', robMissing: '', robMeasurement: '', robSelection: '',
  };
}

function initQuality(tool: string): QualityAssessment {
  if (tool === 'RoB 2') {
    return {
      tool,
      domains: ROB2_DOMAINS.map(d => ({
        key: d.key,
        label: d.label,
        questions: d.questions,
        rating: '' as RiskLevel,
        questionRatings: Object.fromEntries(d.questions.map(q => [q, '' as RiskLevel])),
      })),
    };
  }
  if (tool === 'NOS') {
    return {
      tool,
      domains: NOS_ITEMS.map(item => ({
        key: item.key,
        label: item.label,
        questions: [item.label],
        rating: '' as RiskLevel,
        questionRatings: { [item.label]: '' as RiskLevel },
      })),
    };
  }
  return {
    tool,
    domains: ROBINS_I_DOMAINS.map(d => ({
      key: d.key,
      label: d.label,
      questions: [d.label],
      rating: '' as RiskLevel,
      questionRatings: { [d.label]: '' as RiskLevel },
    })),
  };
}

function getOverallRisk(domains: QualityDomain[]): RiskLevel {
  const ratings = domains.map(d => d.rating);
  if (ratings.some(r => r === 'high')) return 'high';
  if (ratings.some(r => r === 'some-concerns')) return 'some-concerns';
  if (ratings.every(r => r === 'low')) return 'low';
  if (ratings.some(r => r === 'no-info')) return 'no-info';
  return '';
}

export default function SystematicPage() {
  const [activeTab, setActiveTab] = useState<Tab>('pico');
  const [question, setQuestion] = useState('');
  const [pico, setPico] = useState<PICOData | null>(null);
  const [searchStrings, setSearchStrings] = useState<{ pubmed: string; scopus: string; pubmedCount: string; scopusCount: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [papers, setPapers] = useState<ScreeningPaper[]>([
    { id: '1', title: 'Cognitive Behavioral Therapy for Adolescent Anxiety', authors: 'Smith et al.', year: 2024, status: 'identified' },
    { id: '2', title: 'Pharmacological Treatment of Generalized Anxiety in Youth', authors: 'Jones et al.', year: 2023, status: 'identified' },
    { id: '3', title: 'Meta-Analysis of CBT vs Medication for Pediatric Anxiety', authors: 'Chen et al.', year: 2024, status: 'screening' },
    { id: '4', title: 'Systematic Review of Anxiety Interventions in Adolescents', authors: 'Park et al.', year: 2023, status: 'screening' },
  ]);
  const [extractions, setExtractions] = useState<ExtractionRow[]>([]);
  const [expandedRow, setExpandedRow] = useState<string | null>(null);
  const [qualityTool, setQualityTool] = useState('RoB 2');
  const [qualityStudy, setQualityStudy] = useState('');
  const [assessments, setAssessments] = useState<QualityAssessment[]>([]);
  const [currentAssessment, setCurrentAssessment] = useState<QualityAssessment>(initQuality('RoB 2'));
  const [expandedDomain, setExpandedDomain] = useState<string | null>(null);

  const handlePicoGenerate = async () => {
    if (!question) return;
    setLoading(true);
    try {
      const res = await fetch('/api/ai/pico', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question }),
      });
      const data = await res.json();
      setPico(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSearchStrings = async () => {
    if (!pico) return;
    setLoading(true);
    try {
      const res = await fetch('/api/ai/search-string', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pico_json: pico }),
      });
      const data = await res.json();
      setSearchStrings({
        pubmed: data.pubmed_string,
        scopus: data.scopus_string,
        pubmedCount: data.pubmed_count,
        scopusCount: data.scopus_count,
      });
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const movePaper = useCallback((paperId: string, newStatus: ScreeningPaper['status']) => {
    setPapers(ps => ps.map(p => p.id === paperId ? { ...p, status: newStatus } : p));
  }, []);

  const addExtraction = () => setExtractions(prev => [...prev, emptyExtraction()]);
  const removeExtraction = (id: string) => setExtractions(prev => prev.filter(e => e.id !== id));
  const updateExtraction = (id: string, field: keyof ExtractionRow, value: string) => {
    setExtractions(prev => prev.map(e => e.id === id ? { ...e, [field]: value } : e));
  };

  const updateDomainRating = (domainKey: string, rating: RiskLevel) => {
    setCurrentAssessment(prev => ({
      ...prev,
      domains: prev.domains.map(d =>
        d.key === domainKey ? { ...d, rating } : d
      ),
    }));
  };

  const updateQuestionRating = (domainKey: string, question: string, rating: RiskLevel) => {
    setCurrentAssessment(prev => ({
      ...prev,
      domains: prev.domains.map(d => {
        if (d.key !== domainKey) return d;
        const newQR = { ...d.questionRatings, [question]: rating };
        const ratings = Object.values(newQR).filter(Boolean);
        let domainRating: RiskLevel = '';
        if (ratings.some(r => r === 'high')) domainRating = 'high';
        else if (ratings.some(r => r === 'some-concerns')) domainRating = 'some-concerns';
        else if (ratings.every(r => r === 'low' && ratings.length > 0)) domainRating = 'low';
        else if (ratings.some(r => r === 'no-info')) domainRating = 'no-info';
        return { ...d, questionRatings: newQR, rating: domainRating };
      }),
    }));
  };

  const saveAssessment = () => {
    if (!qualityStudy) return;
    const existing = assessments.findIndex(a => a.tool === currentAssessment.tool && a.domains[0]?.key === currentAssessment.domains[0]?.key);
    if (existing >= 0) {
      setAssessments(prev => prev.map((a, i) => i === existing ? currentAssessment : a));
    } else {
      setAssessments(prev => [...prev, currentAssessment]);
    }
  };

  const switchQualityTool = (tool: string) => {
    setQualityTool(tool);
    setCurrentAssessment(initQuality(tool));
    setExpandedDomain(null);
  };

  const prismaCounts = useMemo(() => ({
    identified: papers.filter(p => p.status === 'identified' || p.status === 'screening' || p.status === 'included' || p.status === 'excluded').length + 1247,
    duplicates: 342,
    afterDuplicates: 905,
    screenedTitle: papers.filter(p => p.status === 'identified').length,
    excludedTitle: 754,
    soughtReports: papers.filter(p => p.status === 'screening').length,
    notRetrieved: 48,
    assessed: papers.filter(p => p.status === 'screening' || p.status === 'included').length,
    excludedFull: 23,
    withReason: [
      'Wrong population (n=8)',
      'Wrong intervention (n=6)',
      'Wrong outcome (n=5)',
      'Wrong study design (n=4)',
    ],
    included: papers.filter(p => p.status === 'included').length,
  }), [papers]);

  const columns: { key: ScreeningPaper['status']; label: string; accent: string }[] = [
    { key: 'identified', label: 'Identified', accent: 'cyan' },
    { key: 'screening', label: 'Screening', accent: 'amber' },
    { key: 'included', label: 'Included', accent: 'emerald' },
    { key: 'excluded', label: 'Excluded', accent: 'rose' },
  ];

  const tabs: { key: Tab; label: string; icon: React.ReactNode }[] = [
    { key: 'pico', label: 'PICO Builder', icon: <BookOpen size={15} /> },
    { key: 'screening', label: 'Screening', icon: <LayoutGrid size={15} /> },
    { key: 'extraction', label: 'Data Extraction', icon: <Database size={15} /> },
    { key: 'quality', label: 'Quality Assessment', icon: <ShieldCheck size={15} /> },
  ];

  const copyToClipboard = (text: string) => navigator.clipboard.writeText(text);

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="mb-2">
        <h1 className="text-3xl font-bold text-white tracking-tight">Systematic Review Assistant</h1>
        <p className="text-zinc-400 mt-1 text-sm">Build research questions, screen literature, extract data, and assess quality.</p>
      </div>

      <nav className="flex gap-1.5 bg-zinc-900/60 border border-zinc-800/80 rounded-xl p-1 w-fit backdrop-blur-sm">
        {tabs.map(tab => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 flex items-center gap-2 ${
              activeTab === tab.key
                ? 'bg-emerald-500/10 text-emerald-400 shadow-sm shadow-emerald-500/5 border border-emerald-500/20'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50 border border-transparent'
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </nav>

      {/* PICO Builder */}
      {activeTab === 'pico' && (
        <div className="space-y-5">
          <Card title="Research Question" subtitle="Enter your clinical research question to generate a structured PICO breakdown.">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="e.g., Does cognitive behavioral therapy reduce anxiety in adolescents compared to medication?"
              className="w-full px-4 py-3 bg-zinc-800/80 border border-zinc-700/60 rounded-xl text-white placeholder:text-zinc-600 focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/20 transition-all text-sm"
            />
            <div className="mt-3">
              <button
                onClick={handlePicoGenerate}
                disabled={loading}
                className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-zinc-950 font-semibold rounded-xl transition-all duration-200 flex items-center gap-2 text-sm shadow-sm shadow-emerald-500/20"
              >
                {loading ? <Loader2 size={15} className="animate-spin" /> : <FlaskConical size={15} />}
                Generate PICO
              </button>
            </div>
          </Card>

          {pico && (
            <Card title="PICO Breakdown" subtitle="Structured components extracted from your research question.">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
                {([
                  { key: 'population' as const, icon: 'P', color: 'emerald' },
                  { key: 'intervention' as const, icon: 'I', color: 'cyan' },
                  { key: 'comparison' as const, icon: 'C', color: 'violet' },
                  { key: 'outcome' as const, icon: 'O', color: 'amber' },
                ]).map(({ key, icon, color }) => (
                  <div key={key} className="bg-zinc-800/40 border border-zinc-700/40 rounded-xl p-4 group hover:border-zinc-600/60 transition-colors">
                    <div className="flex items-center gap-2 mb-2">
                      <span className={`w-6 h-6 rounded-md flex items-center justify-center text-xs font-bold ${
                        color === 'emerald' ? 'bg-emerald-500/15 text-emerald-400' :
                        color === 'cyan' ? 'bg-cyan-500/15 text-cyan-400' :
                        color === 'violet' ? 'bg-violet-500/15 text-violet-400' :
                        'bg-amber-500/15 text-amber-400'
                      }`}>{icon}</span>
                      <span className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">{key}</span>
                    </div>
                    <p className="text-sm text-white leading-relaxed">{pico[key]}</p>
                  </div>
                ))}
              </div>
              <button
                onClick={handleSearchStrings}
                disabled={loading}
                className="px-5 py-2.5 bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-zinc-950 font-semibold rounded-xl transition-all duration-200 flex items-center gap-2 text-sm shadow-sm shadow-cyan-500/20"
              >
                {loading ? <Loader2 size={15} className="animate-spin" /> : <ArrowRight size={15} />}
                Generate Search Strings
              </button>
            </Card>
          )}

          {searchStrings && (
            <Card title="Database Search Strings" subtitle="Ready-to-use search strings for major databases.">
              <div className="space-y-4">
                {[
                  { label: 'PubMed', count: searchStrings.pubmedCount, text: searchStrings.pubmed },
                  { label: 'Scopus', count: searchStrings.scopusCount, text: searchStrings.scopus },
                ].map(db => (
                  <SearchStringBlock key={db.label} label={db.label} count={db.count} text={db.text} onCopy={copyToClipboard} />
                ))}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Screening */}
      {activeTab === 'screening' && (
        <div className="space-y-6">
          <Card title="PRISMA Flow Diagram" subtitle="Visual overview of study selection across all phases.">
            <PRISMAFlowDiagram counts={prismaCounts} />
          </Card>

          <Card title="Study Screening Board" subtitle="Drag studies between columns to update their screening status.">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              {columns.map(col => {
                const colPapers = papers.filter(p => p.status === col.key);
                const accentMap: Record<string, string> = {
                  cyan: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20',
                  amber: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
                  emerald: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
                  rose: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
                };
                return (
                  <div key={col.key} className="bg-zinc-800/30 border border-zinc-700/40 rounded-xl p-4">
                    <div className="flex items-center justify-between mb-3">
                      <span className={`text-xs font-semibold px-2.5 py-1 rounded-lg border ${accentMap[col.accent]}`}>
                        {col.label}
                      </span>
                      <span className="text-xs text-zinc-500 font-mono">{colPapers.length}</span>
                    </div>
                    <div className="space-y-2.5 min-h-[80px]">
                      {colPapers.map(paper => (
                        <div key={paper.id} className="bg-zinc-900/60 border border-zinc-700/40 rounded-lg p-3 hover:border-zinc-600/60 transition-colors">
                          <p className="text-sm text-white font-medium mb-1 line-clamp-2 leading-snug">{paper.title}</p>
                          <p className="text-xs text-zinc-500 mb-2">{paper.authors} ({paper.year})</p>
                          <div className="flex flex-wrap gap-1">
                            {columns.filter(c => c.key !== col.key).map(c => (
                              <button
                                key={c.key}
                                onClick={() => movePaper(paper.id, c.key)}
                                className="text-[10px] px-2 py-0.5 bg-zinc-700/60 hover:bg-zinc-600/60 text-zinc-300 rounded-md transition-colors border border-zinc-600/30"
                              >
                                {c.label.slice(0, 4)}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      )}

      {/* Data Extraction */}
      {activeTab === 'extraction' && (
        <div className="space-y-5">
          <Card
            title="Data Extraction Templates"
            subtitle="Extract study characteristics, outcomes, and risk of bias data from included studies."
            action={
              <button onClick={addExtraction} className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold rounded-xl text-sm transition-all flex items-center gap-2 shadow-sm shadow-emerald-500/20">
                <Plus size={14} /> Add Study
              </button>
            }
          >
            {extractions.length === 0 ? (
              <div className="text-center py-12 text-zinc-500">
                <Database size={32} className="mx-auto mb-3 opacity-40" />
                <p className="text-sm">No studies added yet. Click &quot;Add Study&quot; to begin data extraction.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {extractions.map(row => (
                  <div key={row.id} className="bg-zinc-800/40 border border-zinc-700/40 rounded-xl overflow-hidden">
                    <div
                      className="flex items-center justify-between px-4 py-3 cursor-pointer hover:bg-zinc-800/60 transition-colors"
                      onClick={() => setExpandedRow(expandedRow === row.id ? null : row.id)}
                    >
                      <div className="flex items-center gap-3">
                        {expandedRow === row.id ? <ChevronDown size={14} className="text-zinc-400" /> : <ChevronRight size={14} className="text-zinc-400" />}
                        <span className="text-sm font-medium text-white">{row.studyId || 'Untitled Study'}</span>
                        {row.year && <span className="text-xs text-zinc-500">({row.year})</span>}
                        {row.country && <span className="text-xs text-zinc-600 bg-zinc-700/50 px-2 py-0.5 rounded">{row.country}</span>}
                      </div>
                      <button
                        onClick={(e) => { e.stopPropagation(); removeExtraction(row.id); }}
                        className="text-zinc-600 hover:text-rose-400 transition-colors"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>

                    {expandedRow === row.id && (
                      <div className="px-4 pb-4 space-y-4 border-t border-zinc-700/30 pt-4">
                        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                          <Field label="Study ID" value={row.studyId} onChange={v => updateExtraction(row.id, 'studyId', v)} placeholder="e.g., Smith2024" />
                          <Field label="Year" value={row.year} onChange={v => updateExtraction(row.id, 'year', v)} placeholder="2024" />
                          <Field label="Country" value={row.country} onChange={v => updateExtraction(row.id, 'country', v)} placeholder="USA" />
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <Field label="Sample Size (Treatment)" value={row.sampleTreatment} onChange={v => updateExtraction(row.id, 'sampleTreatment', v)} placeholder="n=" />
                          <Field label="Sample Size (Control)" value={row.sampleControl} onChange={v => updateExtraction(row.id, 'sampleControl', v)} placeholder="n=" />
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-zinc-400 mb-1.5">Population Characteristics</label>
                          <textarea
                            value={row.population}
                            onChange={e => updateExtraction(row.id, 'population', e.target.value)}
                            placeholder="Age, sex, diagnosis criteria, inclusion/exclusion..."
                            rows={2}
                            className="w-full px-3 py-2 bg-zinc-900/60 border border-zinc-700/40 rounded-lg text-white text-sm placeholder:text-zinc-600 focus:outline-none focus:border-emerald-500/40 resize-none transition-colors"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-zinc-400 mb-1.5">Intervention Details</label>
                          <textarea
                            value={row.intervention}
                            onChange={e => updateExtraction(row.id, 'intervention', e.target.value)}
                            placeholder="Type, dose, duration, frequency..."
                            rows={2}
                            className="w-full px-3 py-2 bg-zinc-900/60 border border-zinc-700/40 rounded-lg text-white text-sm placeholder:text-zinc-600 focus:outline-none focus:border-emerald-500/40 resize-none transition-colors"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-zinc-400 mb-2">Outcome Type</label>
                          <div className="flex gap-2">
                            {(['continuous', 'binary'] as const).map(t => (
                              <button
                                key={t}
                                onClick={() => updateExtraction(row.id, 'outcomeType', t)}
                                className={`px-4 py-1.5 rounded-lg text-xs font-medium transition-all border ${
                                  row.outcomeType === t
                                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                                    : 'bg-zinc-800/60 text-zinc-400 border-zinc-700/40 hover:text-zinc-300'
                                }`}
                              >
                                {t === 'continuous' ? 'Continuous (Mean/SD)' : 'Binary (Events/Total)'}
                              </button>
                            ))}
                          </div>
                        </div>

                        {row.outcomeType === 'continuous' ? (
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                            <Field label="Mean (Treatment)" value={row.meanTreatment} onChange={v => updateExtraction(row.id, 'meanTreatment', v)} placeholder="0.00" />
                            <Field label="SD (Treatment)" value={row.sdTreatment} onChange={v => updateExtraction(row.id, 'sdTreatment', v)} placeholder="0.00" />
                            <Field label="Mean (Control)" value={row.meanControl} onChange={v => updateExtraction(row.id, 'meanControl', v)} placeholder="0.00" />
                            <Field label="SD (Control)" value={row.sdControl} onChange={v => updateExtraction(row.id, 'sdControl', v)} placeholder="0.00" />
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                            <Field label="Events (Treatment)" value={row.eventsTreatment} onChange={v => updateExtraction(row.id, 'eventsTreatment', v)} placeholder="0" />
                            <Field label="Total (Treatment)" value={row.totalTreatment} onChange={v => updateExtraction(row.id, 'totalTreatment', v)} placeholder="0" />
                            <Field label="Events (Control)" value={row.eventsControl} onChange={v => updateExtraction(row.id, 'eventsControl', v)} placeholder="0" />
                            <Field label="Total (Control)" value={row.totalControl} onChange={v => updateExtraction(row.id, 'totalControl', v)} placeholder="0" />
                          </div>
                        )}

                        <div className="border-t border-zinc-700/30 pt-4">
                          <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-3">Risk of Bias (Quick Assessment)</p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                            {[
                              { key: 'robRandomization' as const, label: 'Randomization' },
                              { key: 'robDeviations' as const, label: 'Deviations' },
                              { key: 'robMissing' as const, label: 'Missing Data' },
                              { key: 'robMeasurement' as const, label: 'Measurement' },
                              { key: 'robSelection' as const, label: 'Selection' },
                            ].map(d => (
                              <div key={d.key}>
                                <label className="block text-[11px] text-zinc-500 mb-1">{d.label}</label>
                                <RiskSelect
                                  value={row[d.key] as RiskLevel}
                                  onChange={v => updateExtraction(row.id, d.key, v)}
                                />
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Quality Assessment */}
      {activeTab === 'quality' && (
        <div className="space-y-5">
          <Card title="Quality Assessment" subtitle={`Assess risk of bias using ${qualityTool}. Rate each domain and signaling question.`}>
            <div className="flex flex-wrap gap-2 mb-5">
              {['RoB 2', 'NOS', 'ROBINS-I'].map(tool => (
                <button
                  key={tool}
                  onClick={() => switchQualityTool(tool)}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-all border ${
                    qualityTool === tool
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                      : 'bg-zinc-800/40 text-zinc-400 border-zinc-700/40 hover:text-zinc-300 hover:border-zinc-600/60'
                  }`}
                >
                  {tool}
                </button>
              ))}
            </div>

            <div className="flex items-end gap-3 mb-5">
              <div className="flex-1">
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">Study Name</label>
                <input
                  type="text"
                  value={qualityStudy}
                  onChange={e => setQualityStudy(e.target.value)}
                  placeholder="Enter study name or identifier"
                  className="w-full px-3 py-2.5 bg-zinc-800/80 border border-zinc-700/60 rounded-xl text-white text-sm placeholder:text-zinc-600 focus:outline-none focus:border-emerald-500/40 transition-colors"
                />
              </div>
              <button
                onClick={saveAssessment}
                disabled={!qualityStudy}
                className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-zinc-950 font-semibold rounded-xl text-sm transition-all shadow-sm shadow-emerald-500/20"
              >
                Save Assessment
              </button>
            </div>

            <div className="space-y-3">
              {currentAssessment.domains.map((domain) => {
                const isExpanded = expandedDomain === domain.key;
                const riskStyle = domain.rating ? RISK_COLORS[domain.rating] : null;
                return (
                  <div
                    key={domain.key}
                    className={`border rounded-xl overflow-hidden transition-colors ${
                      riskStyle ? `${riskStyle.border} bg-zinc-800/30` : 'border-zinc-700/40 bg-zinc-800/20'
                    }`}
                  >
                    <div
                      className="flex items-center justify-between px-4 py-3 cursor-pointer hover:bg-zinc-800/40 transition-colors"
                      onClick={() => setExpandedDomain(isExpanded ? null : domain.key)}
                    >
                      <div className="flex items-center gap-3">
                        {isExpanded ? <ChevronDown size={14} className="text-zinc-400" /> : <ChevronRight size={14} className="text-zinc-400" />}
                        <span className="text-sm font-medium text-white">{domain.label}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {domain.rating && (
                          <span className={`text-xs font-medium px-2.5 py-1 rounded-lg border ${riskStyle!.bg} ${riskStyle!.text}`}>
                            {RISK_LABELS[domain.rating]}
                          </span>
                        )}
                        <div className="flex gap-1">
                          {(['low', 'some-concerns', 'high', 'no-info'] as RiskLevel[]).map(r => (
                            <button
                              key={r}
                              onClick={(e) => { e.stopPropagation(); updateDomainRating(domain.key, r); }}
                              className={`w-3 h-3 rounded-full transition-all border ${
                                domain.rating === r
                                  ? `${RISK_COLORS[r].border} ${RISK_COLORS[r].bg}`
                                  : 'border-zinc-600/40 bg-zinc-700/30 hover:border-zinc-500'
                              }`}
                              title={RISK_LABELS[r]}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    {isExpanded && domain.questions.length > 0 && (
                      <div className="px-4 pb-4 space-y-2.5 border-t border-zinc-700/20 pt-3">
                        {domain.questions.map(q => {
                          const qRating = domain.questionRatings[q] || '';
                          return (
                            <div key={q} className="flex items-start gap-3 py-1.5">
                              <span className="text-xs text-zinc-400 flex-1 pt-1 leading-relaxed">{q}</span>
                              <div className="flex gap-1 shrink-0">
                                {(['low', 'some-concerns', 'high', 'no-info'] as RiskLevel[]).map(r => (
                                  <button
                                    key={r}
                                    onClick={() => updateQuestionRating(domain.key, q, r)}
                                    className={`text-[10px] px-2 py-1 rounded-md font-medium transition-all border ${
                                      qRating === r
                                        ? `${RISK_COLORS[r].bg} ${RISK_COLORS[r].text} ${RISK_COLORS[r].border}`
                                        : 'bg-zinc-800/40 text-zinc-500 border-zinc-700/30 hover:text-zinc-400'
                                    }`}
                                  >
                                    {RISK_LABELS[r]}
                                  </button>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Traffic Light */}
            <div className="mt-6 pt-5 border-t border-zinc-700/30">
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-sm font-semibold text-white">Traffic Light Summary</h4>
                {(() => {
                  const overall = getOverallRisk(currentAssessment.domains);
                  if (!overall) return null;
                  const style = RISK_COLORS[overall];
                  return (
                    <span className={`text-sm font-semibold px-3 py-1.5 rounded-lg border ${style.bg} ${style.text} ${style.border}`}>
                      Overall: {RISK_LABELS[overall]}
                    </span>
                  );
                })()}
              </div>
              <div className="flex gap-1.5">
                {currentAssessment.domains.map(d => {
                  const fill = d.rating ? RISK_COLORS[d.rating]?.fill || '#3f3f46' : '#3f3f46';
                  return (
                    <div key={d.key} className="flex-1 flex flex-col items-center gap-1.5">
                      <div
                        className="w-full h-10 rounded-lg transition-colors"
                        style={{ backgroundColor: fill, opacity: d.rating ? 0.25 : 0.08 }}
                      />
                      <div
                        className="w-4 h-4 rounded-full border-2 transition-colors"
                        style={{ borderColor: fill, backgroundColor: d.rating ? fill : 'transparent' }}
                      />
                      <span className="text-[9px] text-zinc-500 text-center leading-tight max-w-[80px] truncate">
                        {d.label.split(' ').slice(0, 3).join(' ')}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </Card>

          {assessments.length > 0 && (
            <Card title="Saved Assessments" subtitle="Previously saved quality assessments for this review.">
              <div className="space-y-2.5">
                {assessments.map((a, i) => {
                  const overall = getOverallRisk(a.domains);
                  const style = overall ? RISK_COLORS[overall] : null;
                  return (
                    <div key={i} className="flex items-center justify-between bg-zinc-800/30 border border-zinc-700/30 rounded-lg px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-medium text-zinc-400 bg-zinc-700/40 px-2 py-0.5 rounded">{a.tool}</span>
                      </div>
                      {style && (
                        <span className={`text-xs font-medium px-2.5 py-1 rounded-lg border ${style.bg} ${style.text} ${style.border}`}>
                          {RISK_LABELS[overall]}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}

function Card({ title, subtitle, children, action }: { title: string; subtitle?: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="bg-zinc-900/50 border border-zinc-800/80 rounded-2xl p-6 backdrop-blur-sm">
      {(title || action) && (
        <div className="flex items-start justify-between mb-4">
          <div>
            <h3 className="text-lg font-semibold text-white">{title}</h3>
            {subtitle && <p className="text-xs text-zinc-500 mt-0.5">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </div>
  );
}

function Field({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div>
      <label className="block text-xs font-medium text-zinc-400 mb-1.5">{label}</label>
      <input
        type="text"
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full px-3 py-2 bg-zinc-900/60 border border-zinc-700/40 rounded-lg text-white text-sm placeholder:text-zinc-600 focus:outline-none focus:border-emerald-500/40 transition-colors"
      />
    </div>
  );
}

function RiskSelect({ value, onChange }: { value: RiskLevel; onChange: (v: RiskLevel) => void }) {
  return (
    <div className="flex gap-1">
      {(['low', 'some-concerns', 'high'] as RiskLevel[]).map(r => (
        <button
          key={r}
          onClick={() => onChange(value === r ? '' : r)}
          className={`flex-1 text-[10px] py-1.5 rounded-md font-medium transition-all border ${
            value === r
              ? `${RISK_COLORS[r].bg} ${RISK_COLORS[r].text} ${RISK_COLORS[r].border}`
              : 'bg-zinc-800/40 text-zinc-500 border-zinc-700/30 hover:text-zinc-400'
          }`}
        >
          {r === 'low' ? 'Low' : r === 'some-concerns' ? '?' : 'High'}
        </button>
      ))}
    </div>
  );
}

function SearchStringBlock({ label, count, text, onCopy }: { label: string; count: string | number; text: string; onCopy: (s: string) => void }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    onCopy(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="bg-zinc-800/30 border border-zinc-700/30 rounded-xl overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-zinc-700/20">
        <div className="flex items-center gap-3">
          <span className="text-sm font-medium text-white">{label}</span>
          <span className="text-xs text-emerald-400 font-mono">{count} results</span>
        </div>
        <button
          onClick={handleCopy}
          className="flex items-center gap-1.5 text-xs text-zinc-400 hover:text-emerald-400 transition-colors px-2 py-1 rounded-md hover:bg-zinc-700/30"
        >
          {copied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <div className="px-4 py-3">
        <code className="block text-xs text-zinc-400 font-mono break-all leading-relaxed">{text}</code>
      </div>
    </div>
  );
}

function PRISMAFlowDiagram({ counts }: { counts: { identified: number; duplicates: number; afterDuplicates: number; screenedTitle: number; excludedTitle: number; soughtReports: number; notRetrieved: number; assessed: number; excludedFull: number; withReason: string[]; included: number } }) {
  const W = 800;
  const H = 520;
  const boxW = 200;
  const boxH = 54;
  const sideBoxW = 170;
  const sideBoxH = 44;
  const cx = W / 2;

  const stages = [
    { y: 30, label: 'Identification', n: counts.identified, sub: `Records identified through\ndatabase searching` },
    { y: 110, label: '', n: counts.afterDuplicates, sub: `Records after duplicates removed\n(n=${counts.duplicates} duplicates)` },
    { y: 210, label: 'Screening', n: counts.soughtReports, sub: 'Records screened by\ntitle and abstract' },
    { y: 310, label: 'Eligibility', n: counts.assessed, sub: 'Full-text articles assessed\nfor eligibility' },
    { y: 430, label: 'Included', n: counts.included, sub: 'Studies included in\nqualitative synthesis' },
  ];

  const exclusions: { y: number; label?: string; x: number; lines?: string[]; subLabel?: string }[] = [
    { y: 210, label: `Excluded (n=${counts.excludedTitle})`, x: cx + 220 },
    { y: 310, x: cx + 220, lines: counts.withReason },
    { y: 430, label: `Excluded (n=${counts.excludedFull})`, x: cx + 220, subLabel: 'with reasons' },
  ];

  return (
    <div className="flex justify-center overflow-x-auto">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="max-w-full">
        <defs>
          <marker id="arrow" markerWidth="8" markerHeight="6" refX="8" refY="3" orient="auto">
            <path d="M0,0 L8,3 L0,6" fill="#52525b" />
          </marker>
          <marker id="arrow-h" markerWidth="8" markerHeight="6" refX="8" refY="3" orient="auto">
            <path d="M0,0 L8,3 L0,6" fill="#52525b" />
          </marker>
        </defs>

        {/* Stage labels */}
        <text x={40} y={stages[0].y + 27} fill="#06b6d4" fontSize={10} fontWeight={600}>Identification</text>
        <text x={40} y={stages[2].y + 27} fill="#f59e0b" fontSize={10} fontWeight={600}>Screening</text>
        <text x={40} y={stages[3].y + 27} fill="#8b5cf6" fontSize={10} fontWeight={600}>Eligibility</text>
        <text x={40} y={stages[4].y + 27} fill="#10b981" fontSize={10} fontWeight={600}>Included</text>

        {/* Main boxes */}
        {stages.map((s, i) => {
          const isLast = i === stages.length - 1;
          const strokeColor = isLast ? '#10b981' : '#3f3f46';
          const fill = isLast ? 'rgba(16,185,129,0.06)' : 'rgba(24,24,27,0.8)';
          return (
            <g key={i}>
              <rect
                x={cx - boxW / 2}
                y={s.y}
                width={boxW}
                height={boxH}
                rx={10}
                fill={fill}
                stroke={strokeColor}
                strokeWidth={isLast ? 2 : 1}
              />
              <text x={cx} y={s.y + 20} fill="#e4e4e7" fontSize={13} fontWeight={600} textAnchor="middle">
                n = {s.n}
              </text>
              {s.sub && s.sub.split('\n').map((line, li) => (
                <text key={li} x={cx} y={s.y + 36 + li * 12} fill="#71717a" fontSize={9} textAnchor="middle">
                  {line}
                </text>
              ))}
              {!isLast && i < stages.length - 1 && (
                <line
                  x1={cx}
                  y1={s.y + boxH}
                  x2={cx}
                  y2={stages[i + 1].y}
                  stroke="#52525b"
                  strokeWidth={1}
                  markerEnd="url(#arrow)"
                />
              )}
            </g>
          );
        })}

        {/* Arrow from identification to screening */}
        <line x1={cx} y1={stages[1].y + boxH} x2={cx} y2={stages[2].y} stroke="#52525b" strokeWidth={1} markerEnd="url(#arrow)" />

        {/* Duplicates box (left side) */}
        <rect x={cx - boxW / 2 - 220} y={stages[1].y + 5} width={sideBoxW} height={sideBoxH} rx={8} fill="rgba(24,24,27,0.6)" stroke="#3f3f46" strokeWidth={1} />
        <text x={cx - boxW / 2 - 220 + sideBoxW / 2} y={stages[1].y + 25} fill="#a1a1aa" fontSize={11} textAnchor="middle">
          Duplicates removed
        </text>
        <text x={cx - boxW / 2 - 220 + sideBoxW / 2} y={stages[1].y + 39} fill="#71717a" fontSize={10} textAnchor="middle">
          (n = {counts.duplicates})
        </text>
        <line
          x1={cx - boxW / 2 - 220 + sideBoxW}
          y1={stages[1].y + 5 + sideBoxH / 2}
          x2={cx - boxW / 2}
          y2={stages[1].y + boxH / 2}
          stroke="#52525b"
          strokeWidth={1}
          strokeDasharray="4 3"
          markerEnd="url(#arrow-h)"
        />

        {/* Exclusion boxes */}
        {exclusions.map((ex, i) => {
          const exX = cx + boxW / 2 + 20;
          const exY = ex.y;
          const lines = ex.lines;
          const hasLines = !!lines;
          const h = hasLines ? Math.max(54, lines!.length * 13 + 16) : sideBoxH;

          return (
            <g key={i}>
              <rect x={exX} y={exY + (boxH - h) / 2} width={sideBoxW + 30} height={h} rx={8} fill="rgba(24,24,27,0.6)" stroke="#3f3f46" strokeWidth={1} />
              {hasLines ? (
                <>
                  <text x={exX + (sideBoxW + 30) / 2} y={exY + (boxH - h) / 2 + 16} fill="#a1a1aa" fontSize={10} textAnchor="middle" fontWeight={500}>
                    Excluded (n={lines!.reduce((acc, l) => acc + parseInt(l.match(/\d+/)?.[0] || '0'), 0)}) with reasons:
                  </text>
                  {lines!.map((line, li) => (
                    <text key={li} x={exX + 12} y={exY + (boxH - h) / 2 + 30 + li * 13} fill="#71717a" fontSize={9}>
                      {line}
                    </text>
                  ))}
                </>
              ) : (
                <>
                  <text x={exX + (sideBoxW + 30) / 2} y={exY + boxH / 2 - 4} fill="#a1a1aa" fontSize={11} textAnchor="middle">
                    {ex.label}
                  </text>
                  {ex.subLabel && (
                    <text x={exX + (sideBoxW + 30) / 2} y={exY + boxH / 2 + 10} fill="#71717a" fontSize={9} textAnchor="middle">
                      {ex.subLabel}
                    </text>
                  )}
                </>
              )}
              <line
                x1={cx + boxW / 2}
                y1={exY + boxH / 2}
                x2={exX}
                y2={exY + boxH / 2}
                stroke="#52525b"
                strokeWidth={1}
                markerEnd="url(#arrow-h)"
              />
            </g>
          );
        })}

        {/* Records not retrieved (left side at eligibility) */}
        <rect x={cx - boxW / 2 - 220} y={stages[3].y + 5} width={sideBoxW} height={sideBoxH} rx={8} fill="rgba(24,24,27,0.6)" stroke="#3f3f46" strokeWidth={1} />
        <text x={cx - boxW / 2 - 220 + sideBoxW / 2} y={stages[3].y + 25} fill="#a1a1aa" fontSize={11} textAnchor="middle">
          Not retrieved
        </text>
        <text x={cx - boxW / 2 - 220 + sideBoxW / 2} y={stages[3].y + 39} fill="#71717a" fontSize={10} textAnchor="middle">
          (n = {counts.notRetrieved})
        </text>
        <line
          x1={cx - boxW / 2 - 220 + sideBoxW}
          y1={stages[3].y + 5 + sideBoxH / 2}
          x2={cx - boxW / 2}
          y2={stages[3].y + boxH / 2}
          stroke="#52525b"
          strokeWidth={1}
          strokeDasharray="4 3"
          markerEnd="url(#arrow-h)"
        />
      </svg>
    </div>
  );
}
