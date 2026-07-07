import { useState } from 'react';
import { FileText, Loader2, AlertCircle, Copy, CheckCheck } from 'lucide-react';
import { apiFetch } from '../lib/apiFetch';
import CitationStrip from './CitationStrip';
import { ExportMarkdownButton } from './AIResponseRenderer';

interface Props {
  accessToken: string | null;
  activeProjectId?: string;
  onSelectTab?: (tab: string) => void;
}

const LOADING_STEPS = [
  'Reading your experiment logs...',
  'Searching relevant literature...',
  'Writing Introduction...',
  'Writing Methods and Results...',
  'Finalizing Discussion...',
];

export default function ManuscriptGenerator({ accessToken, activeProjectId, onSelectTab }: Props) {
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  const [result, setResult] = useState<{ manuscript: string; citations: any[]; word_count: number } | null>(null);
  const [error, setError] = useState<{ message: string; missing?: any } | null>(null);
  const [copied, setCopied] = useState(false);

  
  // Show empty state when no active project
  if (!activeProjectId) {
    return (
      <div className="flex flex-col h-full overflow-y-auto p-4 gap-4">
        <div className="flex flex-col items-center justify-center h-64 gap-3 text-center">
          <FileText className="w-10 h-10 text-gray-500" />
          <p className="text-white font-semibold">No active project yet</p>
          <p className="text-gray-400 text-base max-w-md">
            Create a project and add experiment logs first, then come back to draft your paper.
          </p>
          <button
            onClick={() => onSelectTab?.('projects')}
            className="mt-2 px-4 py-2 bg-[#8b5cf6] hover:bg-[#00a896] text-black font-bold text-base rounded-lg transition-colors"
          >
            Go to Lab Logger →
          </button>
        </div>
      </div>
    );
  }

const generate = async () => {
    if (!activeProjectId) {
      setError({ message: 'No active project. Create a project and add experiment logs first.' });
      return;
    }
    setLoading(true);
    setError(null);
    setResult(null);
    setLoadingStep(0);

    const stepInterval = setInterval(() => {
      setLoadingStep(s => Math.min(s + 1, LOADING_STEPS.length - 1));
    }, 2200);

    try {
      const resp = await apiFetch('/api/ai/manuscript/generate', {
        method: 'POST',
        body: JSON.stringify({ project_id: activeProjectId }),
      }, accessToken);
      const data = await resp.json();
      clearInterval(stepInterval);
      if (!resp.ok) {
        setError({ message: data.message || data.error || 'Generation failed', missing: data.missing });
      } else {
        setResult(data);
      }
    } catch {
      clearInterval(stepInterval);
      setError({ message: 'Network error. Please try again.' });
    } finally {
      setLoading(false);
    }
  };

  const copyMarkdown = () => {
    if (!result) return;
    navigator.clipboard.writeText(result.manuscript);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex flex-col h-full overflow-y-auto p-4 gap-4">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <FileText className="w-5 h-5 text-[#8b5cf6]" /> Draft My Paper
          </h2>
          <p className="text-base text-gray-400 mt-1">
            AI writes your manuscript from your experiment logs and saved papers. Every claim is grounded in real literature.
          </p>
        </div>
        {!loading && (
          <button
            onClick={generate}
            className="shrink-0 bg-[#8b5cf6] hover:bg-[#00a896] text-black font-bold text-base px-4 py-2 rounded-lg transition-colors"
          >
            Generate Draft
          </button>
        )}
      </div>

      {/* Requirements card */}
      {!result && !loading && (
        <div className="bg-[#1a1f3a] border border-[#2a3050] rounded-xl p-4">
          <p className="text-sm font-semibold text-gray-400 tracking-widest mb-3">Requirements</p>
          <div className="flex flex-col gap-2 text-base text-gray-300">
            <div className="flex items-center gap-2">
              <CheckCheck className="w-3.5 h-3.5 text-[#8b5cf6] shrink-0" /> An active project with a hypothesis
            </div>
            <div className="flex items-center gap-2">
              <CheckCheck className="w-3.5 h-3.5 text-[#8b5cf6] shrink-0" /> At least 2 experiment log entries
            </div>
            <div className="flex items-center gap-2">
              <CheckCheck className="w-3.5 h-3.5 text-[#8b5cf6] shrink-0" /> At least 1 saved paper (for citations)
            </div>
          </div>
        </div>
      )}

      {/* Error state */}
      {error && (
        <div className="bg-red-900/30 border border-red-700/50 rounded-xl p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
          <div>
            <p className="text-red-300 text-base font-medium">{error.message}</p>
            {error.missing && (
              <p className="text-red-400/70 text-sm mt-1">
                You have {error.missing.logs_count ?? '?'} logs and {error.missing.papers_count ?? '?'} papers.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Loading stepper */}
      {loading && (
        <div className="bg-[#1a1f3a] border border-[#2a3050] rounded-xl p-6 flex flex-col items-center gap-4">
          <Loader2 className="w-8 h-8 text-[#8b5cf6] animate-spin" />
          <div className="flex flex-col gap-2 w-full max-w-xs">
            {LOADING_STEPS.map((step, i) => (
              <div key={step} className={`flex items-center gap-2 text-base transition-all duration-500 ${i <= loadingStep ? 'text-white' : 'text-gray-600'}`}>
                {i < loadingStep ? <CheckCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> : i === loadingStep ? <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" /> : <span className="w-3.5 h-3.5 flex items-center justify-center shrink-0">○</span>}
                {step}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Result */}
      {result && (
        <div className="flex flex-col gap-4">
          {/* Stats bar */}
          <div className="flex items-center gap-4 text-sm text-gray-400">
            <span className="bg-[#8b5cf6]/10 text-[#8b5cf6] px-2 py-1 rounded font-mono">{result.word_count} words</span>
            <span>{result.citations?.length || 0} citations</span>
            <ExportMarkdownButton content={result.manuscript} title={"Manuscript_" + (activeProjectId || 'draft')} type="manuscript" />
            <button onClick={copyMarkdown} className="flex items-center gap-1 hover:text-white transition-colors">
              {copied ? <><CheckCheck className="w-3.5 h-3.5 text-[#8b5cf6]" /> Copied!</> : <><Copy className="w-3.5 h-3.5" /> Copy Markdown</>}
            </button>
          </div>

          {/* Manuscript content */}
          <div className="bg-[#1a1f3a] border border-[#2a3050] rounded-xl p-5 text-base text-gray-200 leading-relaxed whitespace-pre-wrap font-mono overflow-x-auto"
               style={{ borderLeft: '3px solid #8b5cf6' }}>
            {result.manuscript.split(/(\[STUDENT:[^\]]*\])/g).map((part, i) =>
              part.startsWith('[STUDENT:')
                ? <mark key={i} className="bg-amber-900/50 text-amber-300 px-1 rounded not-italic">{part}</mark>
                : <span key={i}>{part}</span>
            )}
          </div>

          <CitationStrip citations={result.citations} />

          <p className="text-sm text-gray-500 italic">
            Sections marked <span className="text-amber-400">[STUDENT: ...]</span> need your input. Copy into WritingAssistant to refine it.
          </p>
        </div>
      )}
    </div>
  );
}
