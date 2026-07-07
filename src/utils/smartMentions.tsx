import React from "react";

/**
 * Smart @-linking utility for experiment logs and notes.
 * Auto-detects @mentions of saved papers, protocols, inventory items, or hypotheses
 * and turns them into clickable links.
 */

export interface MentionRegistry {
  papers: Array<{ id: string; title: string }>;
  projects: Array<{ id: string; title: string }>;
  protocols: Array<{ id: string; type: string }>;
  hypotheses: Array<{ id: string; hypothesis_text: string }>;
}

const MENTION_PATTERN = /@([a-zA-Z0-9_\-'.()\s]{2,60})/g;

/**
 * Parse text and return spans with clickable @-mentions.
 * Returns an array of { text, isMention, id?, type? } segments.
 */
export function parseMentions(
  text: string,
  registry: MentionRegistry
): Array<{ text: string; isMention: boolean; id?: string; type?: string }> {
  const segments: Array<{ text: string; isMention: boolean; id?: string; type?: string }> = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = MENTION_PATTERN.exec(text)) !== null) {
    // Text before the mention
    if (match.index > lastIndex) {
      segments.push({ text: text.slice(lastIndex, match.index), isMention: false });
    }

    const mentionText = match[1].trim().toLowerCase();

    // Try to match against registry
    const paperMatch = registry.papers.find(p => p.title.toLowerCase().includes(mentionText));
    if (paperMatch) {
      segments.push({ text: match[0], isMention: true, id: paperMatch.id, type: 'paper' });
      lastIndex = match.index + match[0].length;
      continue;
    }

    const projectMatch = registry.projects.find(p => p.title.toLowerCase().includes(mentionText));
    if (projectMatch) {
      segments.push({ text: match[0], isMention: true, id: projectMatch.id, type: 'project' });
      lastIndex = match.index + match[0].length;
      continue;
    }

    const protocolMatch = registry.protocols.find(p => p.type.toLowerCase().includes(mentionText));
    if (protocolMatch) {
      segments.push({ text: match[0], isMention: true, id: protocolMatch.id, type: 'protocol' });
      lastIndex = match.index + match[0].length;
      continue;
    }

    const hypothesisMatch = registry.hypotheses.find(h => h.hypothesis_text.toLowerCase().includes(mentionText));
    if (hypothesisMatch) {
      segments.push({ text: match[0], isMention: true, id: hypothesisMatch.id, type: 'hypothesis' });
      lastIndex = match.index + match[0].length;
      continue;
    }

    // No match found — treat as plain text
    segments.push({ text: match[0], isMention: false });
    lastIndex = match.index + match[0].length;
  }

  // Remaining text
  if (lastIndex < text.length) {
    segments.push({ text: text.slice(lastIndex), isMention: false });
  }

  return segments;
}

/**
 * Render parsed mentions as React elements.
 */
export function renderMentionedText(
  text: string,
  registry: MentionRegistry,
  onNavigate?: (type: string, id: string) => void
): React.ReactNode[] {
  const segments = parseMentions(text, registry);
  return segments.map((seg, i) => {
    if (seg.isMention && seg.id && seg.type) {
      return (
        <button
          key={i}
          onClick={() => onNavigate?.(seg.type!, seg.id!)}
          className="inline-flex items-center gap-0.5 px-1 py-0.5 bg-[#8b5cf6]/10 text-[#8b5cf6] border border-[#8b5cf6]/20 rounded text-[13px] font-mono font-bold cursor-pointer hover:bg-[#8b5cf6]/20 hover:border-[#8b5cf6]/40 transition-all"
          title={`Navigate to ${seg.type}: ${seg.text.slice(1)}`}
        >
          <span className="text-[12px]">@</span>
          {seg.text.slice(1)}
        </button>
      );
    }
    return <span key={i}>{seg.text}</span>;
  });
}

/**
 * Extract @-mention suggestions from current text input for autocomplete.
 */
export function getMentionSuggestions(
  text: string,
  cursorPos: number,
  registry: MentionRegistry
): Array<{ text: string; type: string; id: string }> {
  const beforeCursor = text.slice(0, cursorPos);
  const atMatch = beforeCursor.match(/@([a-zA-Z0-9_\-'.()\s]{0,30})$/);
  if (!atMatch) return [];

  const partial = atMatch[1].toLowerCase();
  const suggestions: Array<{ text: string; type: string; id: string }> = [];

  registry.papers.forEach(p => {
    if (p.title.toLowerCase().includes(partial)) {
      suggestions.push({ text: p.title, type: 'paper', id: p.id });
    }
  });
  registry.projects.forEach(p => {
    if (p.title.toLowerCase().includes(partial)) {
      suggestions.push({ text: p.title, type: 'project', id: p.id });
    }
  });
  registry.protocols.forEach(p => {
    if (p.type.toLowerCase().includes(partial)) {
      suggestions.push({ text: p.type, type: 'protocol', id: p.id });
    }
  });
  registry.hypotheses.forEach(h => {
    if (h.hypothesis_text.toLowerCase().includes(partial)) {
      suggestions.push({ text: h.hypothesis_text.slice(0, 40), type: 'hypothesis', id: h.id });
    }
  });

  return suggestions.slice(0, 6);
}
