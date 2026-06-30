'use client';

import { useState } from 'react';
import { Search, ExternalLink, Loader2 } from 'lucide-react';
import PaywallModal from '@/components/PaywallModal';

interface Gap {
  question: string;
  gap_explanation: string;
  pubmed_search_string: string;
}

export default function GapPage() {
  const [domain, setDomain] = useState('');
  const [existing, setExisting] = useState('');
  const [gaps, setGaps] = useState<Gap[]>([]);
  const [loading, setLoading] = useState(false);
  const [showPaywall, setShowPaywall] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setGaps([]);
    try {
      const res = await fetch('/api/ai/gap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain, existing }),
      });
      if (res.status === 403) {
        const data = await res.json();
        if (data.paywall) setShowPaywall(true);
        return;
      }
      const data = await res.json();
      setGaps(data.gaps || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white mb-2">The GAP</h1>
        <p className="text-zinc-400">Discover novel, publishable research questions in your domain.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-6 mb-8">
        <div className="mb-4">
          <label className="block text-sm font-medium text-zinc-300 mb-2">Research Domain</label>
          <input
            type="text"
            required
            value={domain}
            onChange={(e) => setDomain(e.target.value)}
            placeholder="e.g., CRISPR gene therapy for sickle cell disease"
            className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-xl text-white placeholder:text-zinc-600 focus:outline-none focus:border-emerald-500/50"
          />
        </div>
        <div className="mb-4">
          <label className="block text-sm font-medium text-zinc-300 mb-2">Existing Approaches (optional)</label>
          <textarea
            value={existing}
            onChange={(e) => setExisting(e.target.value)}
            placeholder="Describe what has already been done in this area..."
            rows={3}
            className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-xl text-white placeholder:text-zinc-600 focus:outline-none focus:border-emerald-500/50 resize-none"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="px-6 py-3 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-zinc-950 font-semibold rounded-xl transition-colors flex items-center gap-2"
        >
          {loading ? <Loader2 size={18} className="animate-spin" /> : <Search size={18} />}
          {loading ? 'Analyzing gaps...' : 'Find Research Gaps'}
        </button>
      </form>

      {gaps.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-white">Identified Research Gaps</h2>
          {gaps.map((gap, i) => (
            <div key={i} className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-6 hover:border-emerald-500/20 transition-colors">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-xs font-mono text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded">#{i + 1}</span>
                  </div>
                  <h3 className="text-lg font-semibold text-white mb-2">{gap.question}</h3>
                  <p className="text-sm text-zinc-400 mb-3">{gap.gap_explanation}</p>
                  <div className="flex items-center gap-2">
                    <code className="text-xs text-zinc-500 bg-zinc-800 px-2 py-1 rounded font-mono">
                      {gap.pubmed_search_string}
                    </code>
                    <a
                      href={`https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(gap.pubmed_search_string)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-400 hover:text-emerald-300 transition-colors"
                    >
                      <ExternalLink size={14} />
                    </a>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <PaywallModal isOpen={showPaywall} onClose={() => setShowPaywall(false)} />
    </div>
  );
}
