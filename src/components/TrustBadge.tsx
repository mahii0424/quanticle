import React from 'react';
import { ShieldCheck, AlertTriangle, HelpCircle, ExternalLink } from 'lucide-react';

type TrustLevel = 'verified' | 'partial' | 'unverified' | 'low';

interface TrustBadgeProps {
  level: TrustLevel;
  verifiedCount?: number;
  totalCount?: number;
  sources?: string[];
  pmids?: string[];
  compact?: boolean;
  tooltip?: string;
}

const LEVEL_CONFIG: Record<TrustLevel, { label: string; color: string; bg: string; border: string; icon: React.ReactNode }> = {
  verified: {
    label: '✓ Verified Against Literature',
    color: 'text-emerald-400',
    bg: 'bg-emerald-950/30',
    border: 'border-emerald-600/30',
    icon: <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />,
  },
  partial: {
    label: '⚠ Partially Verified',
    color: 'text-amber-400',
    bg: 'bg-amber-950/30',
    border: 'border-amber-600/30',
    icon: <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />,
  },
  unverified: {
    label: '? Not Yet Verified',
    color: 'text-gray-400',
    bg: 'bg-gray-900/30',
    border: 'border-gray-700/30',
    icon: <HelpCircle className="w-3.5 h-3.5 text-gray-400" />,
  },
  low: {
    label: '⚠ Low Confidence — Verify with Caution',
    color: 'text-red-400',
    bg: 'bg-red-950/30',
    border: 'border-red-600/30',
    icon: <AlertTriangle className="w-3.5 h-3.5 text-red-400" />,
  },
};

export default function TrustBadge({ level, verifiedCount, totalCount, sources, pmids, compact = false, tooltip }: TrustBadgeProps) {
  const config = LEVEL_CONFIG[level];

  if (compact) {
    return (
      <span className={`inline-flex items-center gap-1 px-2 py-0.5 text-[9px] font-mono font-bold border ${config.bg} ${config.border} ${config.color}`}>
        {config.icon}
        {config.label}
      </span>
    );
  }

  return (
    <div className={`flex items-start gap-3 p-3 border ${config.bg} ${config.border}`}>
      <div className="mt-0.5">
        {config.icon}
      </div>
      <div className="flex-1 min-w-0">
        <p className={`text-[10px] font-mono font-bold uppercase tracking-wider ${config.color}`}>
          {config.label}
        </p>
        {tooltip && (
          <p className="text-[9px] text-gray-500 mt-0.5 leading-relaxed">{tooltip}</p>
        )}
        {verifiedCount !== undefined && totalCount !== undefined && totalCount > 0 && (
          <div className="flex items-center gap-2 mt-1">
            <div className="flex-1 h-1 bg-gray-800 rounded-full overflow-hidden max-w-[120px]">
              <div
                className={`h-full transition-all duration-500 ${
                  level === 'verified' ? 'bg-emerald-500' : level === 'partial' ? 'bg-amber-500' : 'bg-gray-600'
                }`}
                style={{ width: `${(verifiedCount / totalCount) * 100}%` }}
              />
            </div>
            <span className={`text-[9px] font-mono ${config.color}`}>
              {verifiedCount}/{totalCount}
            </span>
          </div>
        )}
        {sources && sources.length > 0 && !compact && (
          <div className="flex flex-wrap gap-1 mt-1.5">
            {sources.map((src, i) => (
              <span key={i} className="text-[8px] px-1.5 py-0.5 bg-gray-900 border border-gray-700 text-gray-400 font-mono">
                {src}
              </span>
            ))}
          </div>
        )}
        {pmids && pmids.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-1">
            {pmids.slice(0, 5).map((pmid, i) => (
              <a
                key={i}
                href={`https://pubmed.ncbi.nlm.nih.gov/${pmid}/`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 text-[8px] px-1 py-0.5 bg-[#00C2A8]/15 text-[#00C2A8] border border-[#00C2A8]/30 font-mono hover:bg-[#00C2A8]/25 transition-colors"
              >
                PMID:{pmid} <ExternalLink className="w-2 h-2" />
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Determine trust level from verified claims array
 */
export function getTrustLevelFromClaims(claims: Array<{ verdict: string }>): TrustLevel {
  if (!claims || claims.length === 0) return 'unverified';
  const supported = claims.filter(c => c.verdict === 'supported').length;
  const partial = claims.filter(c => c.verdict === 'partial').length;
  const unsupported = claims.filter(c => c.verdict === 'unsupported').length;
  const notFound = claims.filter(c => c.verdict === 'not_found').length;

  if (supported === claims.length && claims.length > 0) return 'verified';
  if (supported >= claims.length / 2) return 'partial';
  if (unsupported > supported) return 'low';
  return 'partial';
}
