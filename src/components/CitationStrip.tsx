import React from 'react';
import { ExternalLink } from 'lucide-react';

interface Citation {
  pmid: string;
  title: string;
  authors: string;
  year: number;
  url: string;
}

interface Props {
  citations: Citation[];
  compact?: boolean;
}

export default function CitationStrip({ citations, compact = false }: Props) {
  if (!citations?.length) return null;

  return (
    <div className={`border-t border-[#2a3050] ${compact ? 'mt-2 pt-2' : 'mt-4 pt-3'}`}>
      <p className="text-[10px] font-mono text-gray-500 uppercase tracking-widest mb-1.5">
        📚 Sources ({citations.length})
      </p>
      <div className="flex flex-col gap-1">
        {citations.map((c) => (
          <a
            key={c.pmid}
            href={c.url}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex items-start gap-2 text-xs text-gray-400 hover:text-[#00C2A8] transition-colors"
          >
            <span className="font-mono bg-[#00C2A8]/15 text-[#00C2A8] text-[10px] px-1.5 py-0.5 rounded shrink-0 mt-0.5">
              PMID:{c.pmid}
            </span>
            <span className="leading-snug group-hover:underline line-clamp-2">
              {c.title}
              {c.authors && <span className="text-gray-500"> · {c.authors}</span>}
              {c.year > 0 && <span className="text-gray-600"> · {c.year}</span>}
            </span>
            <ExternalLink className="w-3 h-3 shrink-0 mt-0.5 opacity-0 group-hover:opacity-100 transition-opacity ml-auto" />
          </a>
        ))}
      </div>
    </div>
  );
}

// Helper: render inline PMID chip links within text content
// Called by AIResponseRenderer for text blocks
export function renderInlineCitationText(text: string): React.ReactNode[] {
  if (!text) return [text];
  
  // Split text on [PMID:XXXXXXX] markers
  const parts = text.split(/(\[PMID:\d+\])/g);
  
  return parts.map((part, i) => {
    const match = part.match(/\[PMID:(\d+)\]/);
    if (match) {
      const pmid = match[1];
      return (
        <a
          key={i}
          href={`https://pubmed.ncbi.nlm.nih.gov/${pmid}/`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-0.5 bg-[#00C2A8]/15 text-[#00C2A8] text-[10px] font-mono px-1 py-0.5 rounded hover:bg-[#00C2A8]/30 transition-colors mx-0.5"
        >
          PMID:{pmid} ↗
        </a>
      );
    }
    return <span key={i}>{part}</span>;
  });
}
