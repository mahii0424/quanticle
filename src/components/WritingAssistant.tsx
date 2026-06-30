import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { FileText, Sparkles, AlertCircle, RefreshCw, Eye, Edit3, Download, CheckSquare, Search, BookOpen, AlertTriangle, HelpCircle, Check, ArrowRight, Bold, Italic, Heading1, Heading2, Heading3, List, ListOrdered, Quote, Highlighter, Clock } from "lucide-react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Highlight from "@tiptap/extension-highlight";
import CharacterCount from "@tiptap/extension-character-count";
import { fetchWithErrorHandling } from "../utils/fetchWithErrorHandling";
import { useAuth } from "../contexts/AuthContext";

interface VerifiedClaim {
  claim: string;
  verdict: "supported" | "unsupported" | "partial" | "not_found";
  pmid: string | null;
  citation: string | null;
  supporting_sentence?: string | null;
}

interface IntegrityResult {
  aiGeneratedSections: { text: string; reason: string; suggestion: string }[];
  voiceSuggestions: string[];
  citationFlags: { text: string; query: string }[];
}

interface WritingAssistantProps {
  profile: any;
  projects: any[];
  papers: any[];
  onPaywallTrigger: () => void;
}

export default function WritingAssistant({ profile, projects, papers, onPaywallTrigger }: WritingAssistantProps) {
  const { accessToken } = useAuth();
  const [selectedSection, setSelectedSection] = useState<string>("Abstract");
  const [draftContent, setDraftContent] = useState<string>("");
  const [isDrafting, setIsDrafting] = useState<boolean>(false);
  const [verifiedClaims, setVerifiedClaims] = useState<VerifiedClaim[]>([]);
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  
  // TipTap Editor
  const editor = useEditor({
    extensions: [
      StarterKit,
      Highlight,
      CharacterCount.configure({ limit: 10000 }),
    ],
    content: draftContent,
    onUpdate: ({ editor }) => {
      const html = editor.getHTML();
      // Extract plain text for stats
      const text = editor.getText();
      handleSaveDraft(text);
      setDraftContent(text);
    },
    editorProps: {
      attributes: {
        class: "prose prose-invert max-w-none focus:outline-none min-h-[300px] p-4 text-xs text-slate-200 leading-relaxed font-serif select-text",
      },
    },
  });

  // Word count and readability stats
  const stats = useMemo(() => {
    if (!draftContent) return { words: 0, chars: 0, sentences: 0, avgSentenceLength: 0, fleschKincaid: 0, readingTime: 0 };
    const words = draftContent.trim() ? draftContent.trim().split(/\s+/).length : 0;
    const chars = draftContent.length;
    const sentences = draftContent.split(/[.!?]+/).filter(s => s.trim().length > 0).length || 1;
    const avgSentenceLength = words / sentences;
    // Flesch-Kincaid Grade Level: 0.39 * (words/sentences) + 11.8 * (syllables/words) - 15.59
    // Approximate syllables by counting vowel groups
    const syllableCount = draftContent.toLowerCase().split(/[^aeiou]+/).filter(s => s.length > 0).length || 1;
    const fleschKincaid = 0.39 * (words / sentences) + 11.8 * (syllableCount / words) - 15.59;
    const readingTime = Math.ceil(words / 200); // 200 wpm
    return { words, chars, sentences, avgSentenceLength: Math.round(avgSentenceLength * 10) / 10, fleschKincaid: Math.max(0, Math.round(fleschKincaid * 10) / 10), readingTime };
  }, [draftContent]);

  // Ghost text suggestion
  const [ghostText, setGhostText] = useState<string>("");
  const [showGhostText, setShowGhostText] = useState(false);
  const typingTimerRef = useRef<NodeJS.Timeout | null>(null);

  const fetchGhostSuggestion = useCallback(async (text: string) => {
    if (!text.trim() || text.length < 10) return;
    try {
      const result = await fetchWithErrorHandling<{ suggestion: string }>("/api/ai/writing/suggest-continuation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: text.slice(-500) })
      }, accessToken);
      if (result.success && result.data.suggestion) {
        setGhostText(result.data.suggestion);
        setShowGhostText(true);
      }
    } catch {}
  }, [accessToken]);

  // Auto-save
  const autoSaveTimerRef = useRef<NodeJS.Timeout | null>(null);
  const doAutoSave = useCallback(async (text: string) => {
    if (!text.trim() || !accessToken) return;
    try {
      await fetchWithErrorHandling("/api/protocols", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "writing_session",
          inputs: { content: text, selectedSection },
          output_markdown: text
        })
      }, accessToken);
    } catch {}
  }, [accessToken, selectedSection]);

  // Ghost text timer: after 2 seconds of no typing
  useEffect(() => {
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    if (!draftContent.trim()) { setShowGhostText(false); return; }
    typingTimerRef.current = setTimeout(() => {
      fetchGhostSuggestion(draftContent);
    }, 2000);
    return () => { if (typingTimerRef.current) clearTimeout(typingTimerRef.current); };
  }, [draftContent, fetchGhostSuggestion]);

  // Auto-save timer: every 30 seconds
  useEffect(() => {
    if (autoSaveTimerRef.current) clearInterval(autoSaveTimerRef.current);
    if (!draftContent.trim()) return;
    autoSaveTimerRef.current = setInterval(() => {
      doAutoSave(draftContent);
    }, 30000);
    return () => { if (autoSaveTimerRef.current) clearInterval(autoSaveTimerRef.current); };
  }, [draftContent, doAutoSave]);

  // Accept ghost text with Tab key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Tab" && showGhostText && ghostText) {
        e.preventDefault();
        const newContent = draftContent + " " + ghostText;
        setDraftContent(newContent);
        handleSaveDraft(newContent);
        setShowGhostText(false);
        setGhostText("");
        if (editor) {
          editor.commands.setContent(newContent);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showGhostText, ghostText, draftContent, editor]);

  // Update editor content when draftContent changes externally
  useEffect(() => {
    if (editor && draftContent !== editor.getText()) {
      editor.commands.setContent(draftContent);
    }
  }, [selectedSection]);

  // Custom deep link citation modal/drawer state
  const [selectedClaimForDeepLink, setSelectedClaimForDeepLink] = useState<VerifiedClaim | null>(null);

  // Improve paragraph states
  const [selectedTextToImprove, setSelectedTextToImprove] = useState<string>("");
  const [isImproving, setIsImproving] = useState<boolean>(false);
  const [improvedResult, setImprovedResult] = useState<{ original: string; improved: string } | null>(null);
  const [improveError, setImproveError] = useState<string | null>(null);

  // Integrity Check states
  const [integrityResults, setIntegrityResults] = useState<IntegrityResult | null>(null);
  const [isCheckingIntegrity, setIsCheckingIntegrity] = useState<boolean>(false);
  const [integrityStatus, setIntegrityStatus] = useState<string | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  // Standard paper sections
  const sections = ["Abstract", "Introduction", "Literature Review", "Methods", "Results", "Discussion", "Conclusion"];

  // Load active draft if saved
  useEffect(() => {
    const saved = localStorage.getItem(`quanticle_draft_${selectedSection}`);
    if (saved) {
      setDraftContent(saved);
    } else {
      setDraftContent("");
    }
    setVerifiedClaims([]);
    setImprovedResult(null);
    setIntegrityResults(null);
  }, [selectedSection]);

  const handleSaveDraft = (text: string) => {
    setDraftContent(text);
    localStorage.setItem(`quanticle_draft_${selectedSection}`, text);
  };

  const handleGenerateSection = async () => {
    setIsDrafting(true);
    setIntegrityResults(null);
    setImprovedResult(null);

    // Get project context
    const currentProject = projects[0] || { title: "", description: "" };
    const paperContext = papers.map(p => `Title: ${p.title}. Abstract: ${p.abstract}`).join("\n\n");

    const systemPrompt = `You are an elite academic research writing mentor. Write the "${selectedSection}" section of a formal scientific research paper.
Project Topic: "${currentProject.title}"
Project Description: "${currentProject.description}"
Literature references context:
\n${paperContext.substring(0, 4000)}

Follow this reading level constraint: "${profile.reading_level || 'high_school'}".
- High School: Simple, highly direct, clear sentences, explaining basic terms, maximum 3 brief paragraphs.
- Undergraduate: Precise academic terminology, standard research style, explaining specialized protocols.
- Graduate: Sophisticated scientific prose, dense citations syntax structure, assuming complete method comprehension.

Provide rigorous, factual, and fully realized text. Avoid vague placeholders or bracketed lists. Write continuously. Return the draft.`;

    const userPrompt = `Draft the exact "${selectedSection}" section content now.`;

    try {
      const response = await fetchWithErrorHandling<{ report: string }>("/api/ai/deep-research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tool: "writing_assistant", inputs: { systemPrompt, section: selectedSection }, question: userPrompt })
      }, accessToken);

      if (response.success && response.data.report) {
        handleSaveDraft(response.data.report);
        // Automatically trigger verification on generated draft
        await handleVerifyClaims(response.data.report);
      }
    } catch (e) {
      console.error(e);
      setDraftContent("Error generating draft content. Please verify your internet connection and AI API configurations.");
    } finally {
      setIsDrafting(false);
    }
  };

  const handleVerifyClaims = async (textToVerify: string) => {
    if (!textToVerify.trim()) return;
    setIsVerifying(true);
    setVerifyError(null);
    try {
      const result = await fetchWithErrorHandling<{ verifiedClaims: VerifiedClaim[] }>("/api/ai/pipeline/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ draftText: textToVerify })
      }, accessToken);
      if (result.success) {
        setVerifiedClaims(result.data.verifiedClaims || []);
      }
    } catch (err) {
      console.error("PubMed claim verification error:", err);
      setVerifyError("Claim verification failed. Please try again.");
    } finally {
      setIsVerifying(false);
    }
  };

  const handleImproveParagraph = async () => {
    if (!selectedTextToImprove.trim()) return;
    setIsImproving(true);
    setImprovedResult(null);
    setImproveError(null);

    const systemPrompt = `You are an expert academic text polisher. Rewrite the provided paragraph to optimize structural flow, rigorous syntax, and eliminate repetitive hedging phrases. Maintain the scientific accuracy of all claims. Follow the specified reading level constraint: "${profile.reading_level}".
Return ONLY the polished rewritten text. Do not provide commentary or introduction.`;

    try {
      const response = await fetchWithErrorHandling<{ report: string }>("/api/ai/deep-research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tool: "writing_assistant", inputs: { systemPrompt, action: "improve_paragraph" }, question: selectedTextToImprove })
      }, accessToken);

      if (response.success && response.data.report) {
        setImprovedResult({
          original: selectedTextToImprove,
          improved: response.data.report
        });
      }
    } catch (e) {
      console.error(e);
      setImproveError("Failed to improve paragraph. Please try again.");
    } finally {
      setIsImproving(false);
    }
  };

  const applyImprovedDiff = () => {
    if (!improvedResult) return;
    const updated = draftContent.replace(improvedResult.original, improvedResult.improved);
    handleSaveDraft(updated);
    setImprovedResult(null);
    setSelectedTextToImprove("");
    // Re-verify new claims
    handleVerifyClaims(updated);
  };

  const handleAcademicIntegrityCheck = async () => {
    if (!draftContent.trim()) return;
    setIsCheckingIntegrity(true);
    setIntegrityStatus(null);
    setIntegrityResults(null);

    const systemPrompt = `You are a strict academic integrity compliance auditor. Analyze the scientific draft text for:
1. Sentences with clear patterns typical of AI writing (unnatural hedging, repetitive transitions, excessive passive voice).
2. Suggestions on how to rewrite them in the researcher's authentic human voice.
3. Substantive factual claims lacking proper peer-reviewed citations.

Return ONLY a valid JSON object in this exact schema. Do not output markdown code blocks.
{
  "aiGeneratedSections": [
    { "text": "flagged sentence", "reason": "why it reads as AI-generated", "suggestion": "better human-authored phrasing" }
  ],
  "voiceSuggestions": [
    "overall writing voice suggestion 1"
  ],
  "citationFlags": [
    { "text": "factual claim lacking citation", "query": "optimal PubMed search string to find supporting papers" }
  ]
}`;

    try {
      const response = await fetchWithErrorHandling<{ report: string }>("/api/ai/deep-research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tool: "writing_assistant", inputs: { systemPrompt, action: "integrity_check" }, question: draftContent })
      }, accessToken);

      if (response.success && response.data.report) {
        let text = response.data.report.trim();
        if (text.startsWith("```")) {
          const match = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
          if (match) text = match[1].trim();
        }
        const parsed = JSON.parse(text);
        setIntegrityResults(parsed);
      }
    } catch (e) {
      console.error(e);
      setIntegrityStatus("Could not complete the integrity check. Please try again.");
    } finally {
      setIsCheckingIntegrity(false);
    }
  };

  const handleExport = (format: "txt" | "md" | "latex" | "doc") => {
    const title = projects[0]?.title || "Research Manuscript Draft";
    let content = draftContent;
    let filename = `manuscript_${selectedSection.toLowerCase()}`;

    if (format === "latex") {
      filename += ".tex";
      content = `\\documentclass{article}\n\\usepackage{amsmath}\n\\begin{document}\n\\title{${title}}\n\\section{${selectedSection}}\n${content}\n\\end{document}`;
    } else if (format === "md") {
      filename += ".md";
      content = `# ${title}\n## ${selectedSection}\n\n${content}`;
    } else if (format === "doc" || format === "txt") {
      filename += format === "doc" ? ".doc" : ".txt";
    }

    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const annotateSuperscripts = (text: string) => {
    if (verifiedClaims.length === 0) return text;
    // Highlight claim positions matching first few words
    return text;
  };

  return (
    <div className="space-y-6 text-left">
      {/* Drawer overlay for deep link citation details */}
      {selectedClaimForDeepLink && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#071420] border border-[#1A3347] max-w-xl w-full p-6 rounded-xl space-y-4 shadow-2xl relative">
            <span className="text-[9px] font-black text-teal-400 font-mono tracking-widest uppercase block">
              Deep-Link Citation Verified Abstract Support
            </span>

            <div className="space-y-3 font-sans text-xs">
              <div>
                <span className="text-[10px] text-slate-500 uppercase font-bold font-mono">My Written Claim</span>
                <p className="text-white font-serif italic bg-slate-950 p-3 border border-slate-800 rounded mt-1">
                  "{selectedClaimForDeepLink.claim}"
                </p>
              </div>

              <div>
                <span className="text-[10px] text-teal-400 uppercase font-bold font-mono">Exact Supporting Sentence From Abstract</span>
                <p className="text-teal-300 font-serif bg-teal-500/5 p-3 border border-teal-500/20 rounded mt-1">
                  "{selectedClaimForDeepLink.supporting_sentence || "No supporting sentence found in the verified abstract."}"
                </p>
              </div>

              <div>
                <span className="text-[10px] text-slate-500 uppercase font-bold font-mono">Full Peer Citation</span>
                <p className="text-slate-300 font-mono text-[11px] leading-relaxed mt-1">
                  {selectedClaimForDeepLink.citation || "N/A"}
                </p>
                {selectedClaimForDeepLink.pmid && (
                  <p className="text-[10px] text-[#C8963E] mt-1 font-mono">PMID: {selectedClaimForDeepLink.pmid}</p>
                )}
              </div>
            </div>

            <div className="flex gap-2 justify-end pt-2">
              {selectedClaimForDeepLink.pmid && (
                <a
                  href={`https://pubmed.ncbi.nlm.nih.gov/${selectedClaimForDeepLink.pmid}/`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 bg-[#0C1F30] border border-[#1A3347] hover:border-teal-500 text-teal-400 font-bold font-mono text-[10px] uppercase rounded transition-colors"
                >
                  View full paper on PubMed ↗
                </a>
              )}
              <button
                onClick={() => setSelectedClaimForDeepLink(null)}
                className="px-3.5 py-1.5 bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold rounded text-[10px] uppercase font-mono cursor-pointer transition-colors"
              >
                Close verification
              </button>
            </div>
          </div>
        </div>
      )}        {/* Paper Citation Tray — click to insert formatted citation */}
        {papers && papers.length > 0 && (
          <div className="bg-[#0C1F30] border border-[#1A3347] border-l-4 border-l-teal-500 p-3 flex items-center flex-wrap gap-2 text-xs">
            <BookOpen className="w-3.5 h-3.5 text-teal-400 shrink-0" />
            <span className="text-[#7BA3B8] text-[10px] font-mono uppercase tracking-wider font-bold mr-1">Your Papers:</span>
            {papers.slice(0, 5).map((p: any) => (
              <button
                key={p.id}
                onClick={() => {
                  const citation = `${p.authors || "Author et al."} (${p.year || "n.d."}), "${p.title}"`;
                  if (editor) {
                    editor.chain().focus().insertContent(citation).run();
                  } else {
                    setDraftContent(prev => prev + ` ${citation}`);
                  }
                }}
                className="px-2 py-0.5 bg-slate-950 border border-slate-800 hover:border-teal-500/40 text-slate-300 hover:text-teal-400 text-[9px] font-mono truncate max-w-[150px] transition-all cursor-pointer"
                title="Click to insert citation"
              >
                📄 {p.title?.substring(0, 30)}...
              </button>
            ))}
          </div>
        )}

        {/* Main Header Row */}
      <div className="p-6 bg-slate-900/50 border border-slate-800 rounded-xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <FileText className="w-5 h-5 text-teal-400" />
            Write with AI
          </h2>
          <p className="text-slate-400 text-sm mt-1">
            Draft robust manuscript chapters with continuous peer-reviewed PubMed verification and integrity audits.
          </p>
        </div>

        <div className="flex gap-2">
          {sections.map(sec => (
            <button
              key={sec}
              onClick={() => setSelectedSection(sec)}
              className={`px-3 py-1.5 text-[10px] font-mono font-bold uppercase border transition-all cursor-pointer ${
                selectedSection === sec
                  ? "bg-teal-500/10 border-teal-500 text-teal-400"
                  : "border-slate-800 text-slate-400 hover:text-white"
              }`}
            >
              {sec}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-fade-in">
        {/* Left Column - Active Draft Workspace */}
        <div className="lg:col-span-8 space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <span className="text-[9px] uppercase font-bold text-teal-400 font-mono tracking-wider block">
                Active Chapter Workspace: <span className="text-white">{selectedSection}</span>
              </span>

              <div className="flex gap-2">
                <button
                  onClick={handleGenerateSection}
                  disabled={isDrafting}
                  className="px-3 py-1 bg-teal-500 hover:bg-teal-400 disabled:bg-teal-500/30 text-slate-950 font-bold text-[10px] font-mono uppercase tracking-wider rounded cursor-pointer flex items-center gap-1 transition-colors"
                >
                  {isDrafting ? <RefreshCw className="w-3 animate-spin" /> : <Sparkles className="w-3" />}
                  Draft with AI
                </button>

                <button
                  onClick={handleAcademicIntegrityCheck}
                  disabled={isCheckingIntegrity || !draftContent}
                  className="px-3 py-1 bg-[#0C1F30] border border-[#1A3347] hover:border-amber-500/50 text-amber-400 font-bold text-[10px] font-mono uppercase tracking-wider rounded cursor-pointer transition-colors"
                >
                  {isCheckingIntegrity ? "Auditing..." : "Integrity check"}
                </button>
              </div>
            </div>

            {/* TipTap Editor */}
            <div className="relative">
              {/* Toolbar */}
              <div className="flex flex-wrap gap-1 p-2 bg-slate-950 border border-slate-800 rounded-t-lg border-b-0">
                <button onClick={() => editor?.chain().focus().toggleBold().run()} className={`p-1.5 min-h-[44px] min-w-[44px] rounded text-[10px] cursor-pointer ${editor?.isActive('bold') ? 'bg-teal-500/20 text-teal-400' : 'text-slate-400 hover:text-white hover:bg-slate-800'}`} title="Bold"><Bold className="w-3.5 h-3.5" /></button>
                <button onClick={() => editor?.chain().focus().toggleItalic().run()} className={`p-1.5 min-h-[44px] min-w-[44px] rounded text-[10px] cursor-pointer ${editor?.isActive('italic') ? 'bg-teal-500/20 text-teal-400' : 'text-slate-400 hover:text-white hover:bg-slate-800'}`} title="Italic"><Italic className="w-3.5 h-3.5" /></button>
                <span className="w-px h-5 bg-slate-700 self-center" />
                <button onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()} className={`p-1.5 min-h-[44px] min-w-[44px] rounded text-[10px] cursor-pointer ${editor?.isActive('heading', { level: 1 }) ? 'bg-teal-500/20 text-teal-400' : 'text-slate-400 hover:text-white hover:bg-slate-800'}`} title="Heading 1"><Heading1 className="w-3.5 h-3.5" /></button>
                <button onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()} className={`p-1.5 min-h-[44px] min-w-[44px] rounded text-[10px] cursor-pointer ${editor?.isActive('heading', { level: 2 }) ? 'bg-teal-500/20 text-teal-400' : 'text-slate-400 hover:text-white hover:bg-slate-800'}`} title="Heading 2"><Heading2 className="w-3.5 h-3.5" /></button>
                <button onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()} className={`p-1.5 min-h-[44px] min-w-[44px] rounded text-[10px] cursor-pointer ${editor?.isActive('heading', { level: 3 }) ? 'bg-teal-500/20 text-teal-400' : 'text-slate-400 hover:text-white hover:bg-slate-800'}`} title="Heading 3"><Heading3 className="w-3.5 h-3.5" /></button>
                <span className="w-px h-5 bg-slate-700 self-center" />
                <button onClick={() => editor?.chain().focus().toggleBulletList().run()} className={`p-1.5 min-h-[44px] min-w-[44px] rounded text-[10px] cursor-pointer ${editor?.isActive('bulletList') ? 'bg-teal-500/20 text-teal-400' : 'text-slate-400 hover:text-white hover:bg-slate-800'}`} title="Bullet List"><List className="w-3.5 h-3.5" /></button>
                <button onClick={() => editor?.chain().focus().toggleOrderedList().run()} className={`p-1.5 min-h-[44px] min-w-[44px] rounded text-[10px] cursor-pointer ${editor?.isActive('orderedList') ? 'bg-teal-500/20 text-teal-400' : 'text-slate-400 hover:text-white hover:bg-slate-800'}`} title="Numbered List"><ListOrdered className="w-3.5 h-3.5" /></button>
                <button onClick={() => editor?.chain().focus().toggleBlockquote().run()} className={`p-1.5 min-h-[44px] min-w-[44px] rounded text-[10px] cursor-pointer ${editor?.isActive('blockquote') ? 'bg-teal-500/20 text-teal-400' : 'text-slate-400 hover:text-white hover:bg-slate-800'}`} title="Block Quote"><Quote className="w-3.5 h-3.5" /></button>
                <button onClick={() => editor?.chain().focus().toggleHighlight().run()} className={`p-1.5 min-h-[44px] min-w-[44px] rounded text-[10px] cursor-pointer ${editor?.isActive('highlight') ? 'bg-teal-500/20 text-teal-400' : 'text-slate-400 hover:text-white hover:bg-slate-800'}`} title="Highlight"><Highlighter className="w-3.5 h-3.5" /></button>
                <span className="w-px h-5 bg-slate-700 self-center" />
                <span className="text-[8px] text-slate-500 font-mono self-center">
                  {stats.words} words | {stats.chars} chars
                </span>
              </div>
              <EditorContent editor={editor} />
              {/* Ghost text overlay */}
              {showGhostText && ghostText && (
                <div className="absolute bottom-4 left-4 right-4 pointer-events-none text-xs text-slate-600 italic font-serif leading-relaxed">
                  {ghostText}
                  <span className="text-teal-500 text-[9px] ml-2 font-mono not-italic">[Tab to accept]</span>
                </div>
              )}
            </div>

            {/* Selection tools panel */}
            <div className="flex flex-wrap justify-between items-center gap-3 pt-2 border-t border-slate-800/60">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-slate-500 uppercase font-bold font-mono">Format Export:</span>
                {["txt", "md", "latex", "doc"].map(fmt => (
                  <button
                    key={fmt}
                    onClick={() => handleExport(fmt as any)}
                    className="px-2 py-0.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded text-[10px] text-slate-400 uppercase font-mono tracking-wider cursor-pointer"
                  >
                    .{fmt}
                  </button>
                ))}
              </div>

              {selectedTextToImprove && (
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-teal-400 font-mono">Selection registered</span>
                  <button
                    onClick={handleImproveParagraph}
                    disabled={isImproving}
                    className="px-3 py-1 bg-teal-500/10 hover:bg-teal-500/20 border border-teal-500/30 text-teal-400 rounded text-[10px] font-mono font-bold uppercase cursor-pointer"
                  >
                    {isImproving ? "Rewriting..." : "Improve selection"}
                  </button>
                </div>
              )}
            </div>

            {/* Quick Helper instructions for paragraph selection */}
            <p className="text-[10px] text-slate-500 leading-normal">
              💡 <span className="font-bold">Pro Tip:</span> Paste or select any sentence in your editor, then set selection in input below to polish phrasing and auto-verify references.
            </p>
            
            <div className="space-y-1">
              <input
                type="text"
                placeholder="Paste paragraph to polish..."
                value={selectedTextToImprove}
                onChange={(e) => setSelectedTextToImprove(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-xs text-slate-300 focus:outline-none"
              />
            </div>
          </div>

          {/* Diff view card */}
          {improvedResult && (
            <div className="bg-slate-900 border border-teal-500/30 rounded-xl p-5 space-y-3.5">
              <span className="text-[9px] uppercase font-bold text-teal-400 font-mono tracking-wider block">Polished Suggestion Diff</span>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs leading-relaxed font-serif">
                <div className="bg-rose-950/10 p-3.5 border border-rose-500/15 rounded">
                  <span className="text-[9px] uppercase font-bold text-rose-400 block font-mono mb-2">Original phrasing</span>
                  <p className="text-rose-200/80 italic">{improvedResult.original}</p>
                </div>
                <div className="bg-emerald-950/10 p-3.5 border border-emerald-500/15 rounded">
                  <span className="text-[9px] uppercase font-bold text-emerald-400 block font-mono mb-2">Polished human voice</span>
                  <p className="text-emerald-200">{improvedResult.improved}</p>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  onClick={() => setImprovedResult(null)}
                  className="px-3 py-1.5 bg-slate-850 hover:bg-slate-800 text-slate-300 rounded text-[10px] font-mono font-bold uppercase cursor-pointer"
                >
                  Discard
                </button>
                <button
                  onClick={applyImprovedDiff}
                  className="px-3.5 py-1.5 bg-teal-500 hover:bg-teal-400 text-slate-950 rounded text-[10px] font-mono font-bold uppercase cursor-pointer"
                >
                  Apply Polished Text
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right Column - Claims & Integrity Panel */}
        <div className="lg:col-span-4 space-y-4">
          {/* Word Count & Readability Stats */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
            <span className="text-[9px] uppercase font-bold text-teal-400 font-mono tracking-wider block border-b border-slate-800 pb-1.5">
              Document Statistics
            </span>
            <div className="space-y-1.5 text-[10px] font-mono">
              <div className="flex justify-between"><span className="text-slate-500">Words</span><span className="text-white font-bold">{stats.words}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Characters</span><span className="text-white font-bold">{stats.chars}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Sentences</span><span className="text-white font-bold">{stats.sentences}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Avg Sentence Length</span><span className="text-white font-bold">{stats.avgSentenceLength} words</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Flesch-Kincaid Grade</span><span className="text-white font-bold">{stats.fleschKincaid}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Reading Time</span><span className="text-white font-bold">{stats.readingTime} min</span></div>
            </div>
            {showGhostText && ghostText && (
              <div className="p-2 bg-slate-950 border border-teal-500/20 rounded text-[9px] text-slate-400 italic leading-relaxed">
                <span className="text-teal-400 font-bold block text-[8px] uppercase mb-0.5">Suggestion Ready</span>
                "{ghostText.substring(0, 60)}..."
                <span className="block text-[8px] text-teal-500 mt-1">Press Tab to accept</span>
              </div>
            )}
          </div>

          {/* Factual Claims Audits panel */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
            <span className="text-[9px] uppercase font-bold text-teal-400 font-mono tracking-wider block border-b border-slate-800 pb-1.5">
              Continuous PubMed Claims Audit
            </span>

            {isVerifying && (
              <div className="py-8 text-center text-slate-500 text-xs space-y-2 font-mono">
                <RefreshCw className="w-5 h-5 animate-spin mx-auto text-teal-500" />
                <div>Scrutinizing factual claims against PubMed...</div>
              </div>
            )}

            {!isVerifying && verifiedClaims.length > 0 && (
              <div className="space-y-2.5 max-h-[350px] overflow-y-auto pr-1">
                {verifiedClaims.map((claim, idx) => (
                  <div
                    key={idx}
                    onClick={() => setSelectedClaimForDeepLink(claim)}
                    className="p-3 bg-slate-950 rounded-lg border border-slate-850 hover:border-teal-500/25 transition-all cursor-pointer space-y-1.5 text-left"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className={`w-1.5 h-1.5 rounded-full ${
                        claim.verdict === "supported" ? "bg-emerald-400" :
                        claim.verdict === "partial" ? "bg-amber-400" : "bg-rose-400"
                      }`} />
                      <span className="text-[9px] font-mono font-bold text-slate-500 uppercase">Claim [{idx + 1}]</span>
                      <span className={`text-[8px] font-mono font-black uppercase px-1 ml-auto border rounded ${
                        claim.verdict === "supported" ? "text-emerald-400 border-emerald-500/20" :
                        claim.verdict === "partial" ? "text-amber-400 border-amber-500/20" : "text-rose-400 border-rose-500/20"
                      }`}>
                        {claim.verdict}
                      </span>
                    </div>
                    <p className="text-[11px] font-serif text-slate-300 leading-normal italic line-clamp-2">"{claim.claim}"</p>
                    <div className="flex items-center justify-between text-[9px] font-mono text-teal-400 pt-0.5">
                      <span>Inspect verification support</span>
                      <ArrowRight className="w-3 h-3" />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {!isVerifying && verifiedClaims.length === 0 && (
              <p className="text-[11.5px] text-slate-500 italic font-mono text-center py-6">
                No active PubMed verification claims generated yet.
              </p>
            )}
          </div>

          {/* Academic Integrity Results Panel (Honest Framing) */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="border-b border-slate-800 pb-1.5">
              <span className="text-[9px] uppercase font-bold text-amber-500 font-mono tracking-wider block">
                Academic Integrity Guidance Check
              </span>
              <p className="text-[9.5px] text-slate-500 leading-normal mt-1">
                ⚠️ <span className="font-bold">Honest Framing Notice:</span> This utility assists researchers to formulate texts in their unique voice and cross-examine references. It is not an official institutional plagiarism/detector service.
              </p>
            </div>

            {isCheckingIntegrity && (
              <div className="py-12 text-center text-slate-500 text-xs space-y-3 font-mono">
                <RefreshCw className="w-6 h-6 animate-spin mx-auto text-amber-500" />
                <div className="max-w-xs mx-auto leading-normal">{integrityStatus}</div>
              </div>
            )}

            {!isCheckingIntegrity && integrityResults && (
              <div className="space-y-4 max-h-[420px] overflow-y-auto text-xs">
                {/* 1. Flagged AI-Style sentences */}
                {integrityResults.aiGeneratedSections.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-[9px] uppercase font-bold text-amber-500 font-mono">Flagged Formulations</span>
                    <div className="space-y-2">
                      {integrityResults.aiGeneratedSections.map((sec, i) => (
                        <div key={i} className="bg-slate-950 p-2.5 rounded border border-slate-850 space-y-1.5 text-left leading-normal">
                          <p className="text-rose-300 font-serif italic">"{sec.text}"</p>
                          <div className="text-[10px] text-slate-400">
                            <span className="font-bold text-slate-500">Reason:</span> {sec.reason}
                          </div>
                          <div className="text-[10px] text-emerald-400">
                            <span className="font-bold text-slate-500">Suggested:</span> "{sec.suggestion}"
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 2. Voice suggestions */}
                {integrityResults.voiceSuggestions.length > 0 && (
                  <div className="space-y-1">
                    <span className="text-[9px] uppercase font-bold text-teal-400 font-mono">Academic Voice Tuning</span>
                    <ul className="list-disc list-inside space-y-1 text-[11px] text-slate-300 leading-relaxed font-sans pl-1">
                      {integrityResults.voiceSuggestions.map((s, idx) => (
                        <li key={idx}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* 3. Citation checks */}
                {integrityResults.citationFlags.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <span className="text-[9px] uppercase font-bold text-blue-400 font-mono">Uncited Claims Flagged</span>
                    <div className="space-y-1.5">
                      {integrityResults.citationFlags.map((flag, i) => (
                        <div key={i} className="bg-slate-950 p-2.5 rounded border border-slate-850 space-y-1 text-left">
                          <p className="text-slate-300 font-serif leading-normal">"{flag.text}"</p>
                          <div className="text-[10px] text-teal-400 font-mono">
                            <span className="text-slate-500">Search PubMed:</span> "{flag.query}"
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {!isCheckingIntegrity && !integrityResults && (
              <p className="text-[11.5px] text-slate-500 italic font-mono text-center py-6">
                Click 'Integrity check' above to audit phrasing style and uncited assertions.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
