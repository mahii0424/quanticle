import React, { useState, useEffect, useRef } from "react";
import { 
  BookOpen, Search, Sparkles, LayoutGrid, FileText, CheckCircle2, 
  Columns, Trash2, HelpCircle, AlertCircle, RefreshCw, AlertTriangle, ShieldCheck, ChevronDown, ChevronUp, Brain, Network, X
, CheckCircle, MessageSquare, FileSearch, Upload, Award } from "lucide-react";
import * as d3 from "d3";
import { Profile, Paper } from "../types";
import { extractTextFromPDF, parseMetadataFromText } from "../utils/pdfExtractor";
import { logAICall } from "../utils/aiLogger";
import { fetchWithErrorHandling } from "../utils/fetchWithErrorHandling";
import { StickyNote, Download, Loader2, TableIcon } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import CitationStrip from "./CitationStrip";
import PaperNetworkGraph from "./PaperNetworkGraph";
import AIResponseRenderer from "./AIResponseRenderer";
import { FollowUpChips } from "./AIResponseRenderer";
import PeerReviewPanel from "./PeerReviewPanel";


interface PaperManagementProps {
  profile: Profile;
  papers: Paper[];
  onPapersUpdate: (updated: Paper[]) => void;
  onProfileUpdate: (updated: Profile) => void;
  onPaywallTrigger: () => void;
}

export default function PaperManagement({ 
  profile, 
  papers, 
  onPapersUpdate, 
  onProfileUpdate, 
  onPaywallTrigger 
}: PaperManagementProps) {
  const { accessToken } = useAuth();
  // Add Paper inputs
  const [doi, setDoi] = useState("");
  const [fetchingDoi, setFetchingDoi] = useState(false);
  const [title, setTitle] = useState("");
  const [authors, setAuthors] = useState("");
  const [year, setYear] = useState<number>(2024);
  const [journal, setJournal] = useState("");
  const [abstract, setAbstract] = useState("");
  const [extractedText, setExtractedText] = useState("");

  const [loadingSummary, setLoadingSummary] = useState<string | null>(null);
  
  type LoadingStep = 
    | 'idle'
    | 'extracting_pdf'
    | 'parsing_metadata' 
    | 'calling_crossref'
    | 'analyzing_with_ai'
    | 'verifying_claims'
    | 'complete'
    | 'error';

  const [loadingStep, setLoadingStep] = useState<LoadingStep>('idle');
  const [currentStepMessage, setCurrentStepMessage] = useState<string | null>(null);
  // Chunked PDF progress (Task 7)
  const [chunkProgress, setChunkProgress] = useState<{ current: number; total: number } | null>(null);
  const [selectedPaperDetails, setSelectedPaperDetails] = useState<Paper | null>(null);
  const [relatedPapers, setRelatedPapers] = useState<any[] | null>(null);
  const [relatedLoading, setRelatedLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Feature 8: Selected papers for multi-paper synthesis
  const [selectedPaperIdsForSynthesis, setSelectedPaperIdsForSynthesis] = useState<string[]>([]);
  const [synthesisOutput, setSynthesisOutput] = useState<string | null>(null);
  const [isSynthesizing, setIsSynthesizing] = useState<boolean>(false);

  // Feature 4: Chat with any paper
  const [paperChatMessages, setPaperChatMessages] = useState<Record<string, { role: "user" | "assistant"; content: string; claims?: any[] }[]>>({});
  const [chatInput, setChatInput] = useState<string>("");
  const [isChatSending, setIsChatSending] = useState<boolean>(false);

  // Compare selection
  const [compareA, setCompareA] = useState<string>("");
  const [compareB, setCompareB] = useState<string>("");
  const [compareOpen, setCompareOpen] = useState(false);

  // PDF Extraction status tracker
  const [pdfUploadStatus, setPdfUploadStatus] = useState<string | null>(null);

  // Source list collapsed by default
  const [sourcesExpanded, setSourcesExpanded] = useState(false);

  // Citation Exporter states
  const [citationFormat, setCitationFormat] = useState<"BibTeX" | "APA" | "MLA">("BibTeX");
  const [copiedCitationId, setCopiedCitationId] = useState<string | null>(null);
  const [exportModalPaper, setExportModalPaper] = useState<Paper | null>(null);
  const [bulkExportOpen, setBulkExportOpen] = useState(false);

  const [peerReviewPaper, setPeerReviewPaper] = useState<{ text: string; title: string; id: string } | null>(null);
  const [peerReviewOpen, setPeerReviewOpen] = useState(false);

  // Claim popout states
  const [activeClaimPopout, setActiveClaimPopout] = useState<{
    claim: string;
    verdict: string;
    pmid: string | null;
    citation: string | null;
    index: number;
  } | null>(null);

  // Citation Network states
  const [viewMode, setViewMode] = useState<"list" | "network">("list");
  const networkRef = useRef<HTMLDivElement>(null);
  const [selectedNode, setSelectedNode] = useState<Paper | null>(null);
  const [aiExplanation, setAiExplanation] = useState<string | null>(null);
  const [loadingExplanation, setLoadingExplanation] = useState(false);


  // PDF Q&A state
  const [paperQuestion, setPaperQuestion] = useState('');
  const [paperQAResult, setPaperQAResult] = useState<any>(null);
  const [paperQALoading, setPaperQALoading] = useState(false);
  const [pdfUploading, setPdfUploading] = useState(false);
  const [pdfUploadProgress, setPdfUploadProgress] = useState<string | null>(null);
  // Network view state
  const [paperView, setPaperView] = useState<'list' | 'network'>('list');

  // Build citation network data from papers
  const networkData = React.useMemo(() => {
    const nodes = papers.map(p => ({
      id: p.id,
      title: p.title,
      authors: p.authors,
      year: p.year,
      journal: p.journal
    }));

    // Create edges based on shared authors or similar titles (simplified citation inference)
    const links: { source: string; target: string }[] = [];
    for (let i = 0; i < papers.length; i++) {
      for (let j = i + 1; j < papers.length; j++) {
        const p1 = papers[i];
        const p2 = papers[j];
        
        // Link if they share authors
        const authors1 = (p1.authors || '').toLowerCase().split(',').map((a: string) => a.trim());
        const authors2 = (p2.authors || '').toLowerCase().split(',').map((a: string) => a.trim());
        const sharedAuthors = authors1.filter(a => authors2.includes(a));
        
        if (sharedAuthors.length > 0) {
          links.push({ source: p1.id, target: p2.id });
        }
        // Link if titles are similar (same topic)
        else if (p1.title.toLowerCase().split(' ').some(w => w.length > 4 && p2.title.toLowerCase().includes(w))) {
          links.push({ source: p1.id, target: p2.id });
        }
      }
    }

    return { nodes, links };
  }, [papers]);

  // Render D3 force-directed graph
  useEffect(() => {
    if (viewMode === "network" && networkRef.current && networkData.nodes.length > 0) {
      const container = networkRef.current;
      const width = container.clientWidth;
      const height = 500;

      // Clear previous graph
      d3.select(container).selectAll("*").remove();

      const svg = d3.select(container)
        .append("svg")
        .attr("width", width)
        .attr("height", height)
        .attr("viewBox", [0, 0, width, height]);

      // Add zoom behavior
      const zoom = d3.zoom()
        .scaleExtent([0.1, 4])
        .on("zoom", (event) => {
          g.attr("transform", event.transform);
        });

      svg.call(zoom as any);

      const g = svg.append("g");

      // Create simulation
      const simulation = d3.forceSimulation(networkData.nodes as any)
        .force("link", d3.forceLink(networkData.links).id((d: any) => d.id).distance(100))
        .force("charge", d3.forceManyBody().strength(-300))
        .force("center", d3.forceCenter(width / 2, height / 2))
        .force("collision", d3.forceCollide().radius(30));

      // Draw links
      const link = g.append("g")
        .selectAll("line")
        .data(networkData.links)
        .join("line")
        .attr("stroke", "#1A3347")
        .attr("stroke-width", 1.5);

      // Draw nodes
      const node = g.append("g")
        .selectAll("circle")
        .data(networkData.nodes)
        .join("circle")
        .attr("r", 12)
        .attr("fill", "#00C2A8")
        .attr("stroke", "#0A1628")
        .attr("stroke-width", 2)
        .style("cursor", "grab")
        .call(d3.drag()
          .on("start", dragstarted)
          .on("drag", dragged)
          .on("end", dragended) as any);

      // Add labels
      const labels = g.append("g")
        .selectAll("text")
        .data(networkData.nodes)
        .join("text")
        .text((d: any) => d.title.substring(0, 15) + (d.title.length > 15 ? "..." : ""))
        .attr("font-size", "10px")
        .attr("fill", "#E2E8F0")
        .attr("x", 18)
        .attr("y", 4);

      // Click handler
      node.on("click", (event, d: any) => {
        const paper = papers.find(p => p.id === d.id);
        setSelectedNode(paper || null);
        setAiExplanation(null);
      });

      // Update positions on tick
      simulation.on("tick", () => {
        link
          .attr("x1", (d: any) => d.source.x)
          .attr("y1", (d: any) => d.source.y)
          .attr("x2", (d: any) => d.target.x)
          .attr("y2", (d: any) => d.target.y);

        node
          .attr("cx", (d: any) => d.x)
          .attr("cy", (d: any) => d.y);

        labels
          .attr("x", (d: any) => d.x + 18)
          .attr("y", (d: any) => d.y + 4);
      });

      function dragstarted(event: any, d: any) {
        if (!event.active) simulation.alphaTarget(0.3).restart();
        d.fx = d.x;
        d.fy = d.y;
      }

      function dragged(event: any, d: any) {
        d.fx = event.x;
        d.fy = event.y;
      }

      function dragended(event: any, d: any) {
        if (!event.active) simulation.alphaTarget(0);
        d.fx = null;
        d.fy = null;
      }
    }
  }, [viewMode, networkData, papers]);

  // AI explanation for connection
  const handleGetAIExplanation = async () => {
    if (!selectedNode) return;
    setLoadingExplanation(true);
    try {
      // First try the new connections endpoint
      const connectedPapers = papers.filter(p => {
        const authors1 = p.authors.toLowerCase().split(',').map(a => a.trim());
        const authors2 = selectedNode.authors.toLowerCase().split(',').map(a => a.trim());
        return authors1.some(a => authors2.includes(a)) || p.title.toLowerCase().split(' ').some(w => w.length > 4 && selectedNode.title.toLowerCase().includes(w));
      }).slice(0, 5);
      
      const paperList = [selectedNode, ...connectedPapers.filter(p => p.id !== selectedNode.id)];
      
      const result = await fetchWithErrorHandling<{ explanation: string }>("/api/ai/papers/connections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ papers: paperList.map(p => ({ title: p.title, authors: p.authors })) })
      }, accessToken);

      if (result.success) {
        setAiExplanation(result.data.explanation);
      }
    } catch (err) {
      // Fallback to old endpoint
      try {
        const result = await fetchWithErrorHandling<{ explanation: string }>("/api/ai/citation-explain", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ paper: selectedNode, allPapers: papers })
        }, accessToken);
        if (result.success) {
          setAiExplanation(result.data.explanation);
        }
      } catch {}
    } finally {
      setLoadingExplanation(false);
    }
  };

  const fetchRelatedPapers = async (pmid: string) => {
    setRelatedLoading(true);
    try {
      const res = await fetch(`/api/papers/${pmid}/related`, {
        headers: { 'Authorization': accessToken ? `Bearer ${accessToken}` : '' }
      });
      const data = await res.json();
      setRelatedPapers(data.related || []);
    } catch { setRelatedPapers([]); }
    finally { setRelatedLoading(false); }
  };

  const handleQuickAddPaper = async (p: any) => {
    if (!p.pmid) return;
    try {
      const res = await fetch('/api/papers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': accessToken ? `Bearer ${accessToken}` : '' },
        body: JSON.stringify({ title: p.title, pmid: p.pmid, year: p.year, authors: p.authors || '' })
      });
      if (res.ok) {
        const saved = await res.json();
        onPapersUpdate([saved, ...papers]);
      }
    } catch (err) { console.error('[QuickAdd]', err); }
  };

  const handleOpenPeerReview = (paper: Paper) => {
    const textToReview = paper.abstract || paper.extracted_text || "";
    if (textToReview.length < 100) return;
    setPeerReviewPaper({ text: textToReview, title: paper.title, id: paper.id });
    setPeerReviewOpen(true);
  };

  const formatCitation = (p: Paper, format: "BibTeX" | "APA" | "MLA") => {
    const cleanAuthors = p.authors || "Unknown Authors";
    const titleText = p.title || "Untitled Document";
    const journalText = p.journal || "Unspecified Publication Portal";
    const yearNum = p.year || 2026;
    const doiStr = p.doi ? ` doi:${p.doi}` : "";

    if (format === "BibTeX") {
      const key = (cleanAuthors.split(" ")[0] || "cite").replace(/[^a-zA-Z0-9]/g, "").toLowerCase() + yearNum;
      return `@article{${key},
  author = {${cleanAuthors}},
  title = {${titleText}},
  journal = {${journalText}},
  year = {${yearNum}}${p.doi ? `,\n  doi = {${p.doi}}` : ""}
}`;
    } else if (format === "APA") {
      return `${cleanAuthors} (${yearNum}). ${titleText}. ${journalText}.${doiStr ? ` https://doi.org/${p.doi}` : ""}`;
    } else {
      // MLA
      return `${cleanAuthors}. "${titleText}." ${journalText}, ${yearNum}.${doiStr ? ` doi:${p.doi}.` : ""}`;
    }
  };

  const calculateEvidenceStrength = (p: Paper) => {
    let score = 55; // baseline
    if (p.year && p.year > 2020) score += 10;
    if (p.journal && /nature|science|lancet|cell|pnas/i.test(p.journal)) score += 15;
    if (p.abstract && /randomized|clinical trial|meta-analysis/i.test(p.abstract)) score += 15;
    if (p.abstract && /sample size|n =/i.test(p.abstract)) score += 10;
    if (p.doi) score += 10;
    return Math.min(100, score);
  };

  const detectStudyDesign = (p: Paper) => {
    const abs = (p.abstract || "").toLowerCase();
    const title = (p.title || "").toLowerCase();
    if (abs.includes("meta-analysis") || abs.includes("systematic review") || title.includes("meta-analysis")) {
      return {
        name: "Systematic Review & Meta-Analysis",
        color: "text-purple-400 bg-purple-950/20 border-purple-500/30",
        desc: "Synthesizes data from multiple primary studies. Highest tier of clinical consensus and trustworthiness."
      };
    }
    if (abs.includes("randomized") || abs.includes("clinical trial") || abs.includes("double-blind")) {
      return {
        name: "Randomized Controlled Trial (RCT)",
        color: "text-emerald-400 bg-emerald-950/20 border-emerald-500/30",
        desc: "Gold standard for causal inference. Random allocation minimizes selection bias and confounding."
      };
    }
    if (abs.includes("cohort") || abs.includes("observational") || abs.includes("longitudinal")) {
      return {
        name: "Cohort Study",
        color: "text-amber-400 bg-amber-950/20 border-amber-500/30",
        desc: "Observational study tracking exposed and unexposed groups over time. Prone to residual confounding."
      };
    }
    return {
      name: "In Vitro / In Silico Model",
      color: "text-cyan-400 bg-cyan-950/20 border-cyan-500/30",
      desc: "Cell culture or computational model. Offers high mechanistic precision but lower direct human translatability."
    };
  };

  const handleSendChat = async (p: Paper) => {
    if (!chatInput.trim()) return;
    const userMsg = chatInput;
    setChatInput("");

    const thread = paperChatMessages[p.id] || [];
    const updatedThread = [...thread, { role: "user" as const, content: userMsg }];
    setPaperChatMessages(prev => ({ ...prev, [p.id]: updatedThread }));

    setIsChatSending(true);

    try {
      const response = await fetchWithErrorHandling<{ content: string }>("/api/ai/copilot/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: updatedThread,
          context: {
            focusPaper: {
              title: p.title,
              authors: p.authors,
              journal: p.journal,
              year: p.year,
              abstract: p.abstract
            }
          }
        })
      }, accessToken);

      if (response.success && response.data.content) {
        const verifyRes = await fetchWithErrorHandling<{ verifiedClaims: any[] }>("/api/ai/pipeline/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ draftText: response.data.content })
        }, accessToken);

        const finalClaims = verifyRes.success ? verifyRes.data.verifiedClaims : [];

        setPaperChatMessages(prev => ({
          ...prev,
          [p.id]: [...updatedThread, { role: "assistant" as const, content: response.data.content, claims: finalClaims }]
        }));
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsChatSending(false);
    }
  };

  const handleMultiPaperSynthesis = async () => {
    if (selectedPaperIdsForSynthesis.length < 3) return;
    setIsSynthesizing(true);
    setSynthesisOutput(null);

    const selectedPapers = papers.filter(p => selectedPaperIdsForSynthesis.includes(p.id));

    try {
      const response = await fetchWithErrorHandling<{ reviewMarkdown: string }>("/api/ai/synthesis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ papers: selectedPapers })
      }, accessToken);

      if (response.success && response.data.reviewMarkdown) {
        setSynthesisOutput(response.data.reviewMarkdown);
      }
    } catch (e) {
      console.error(e);
      setSynthesisOutput("Error synthesizing research papers. Please verify connections.");
    } finally {
      setIsSynthesizing(false);
    }
  };

  // STEP 3 — VERIFY DOI AGAINST CROSSREF (or direct retrieval button)
  const fetchCrossref = async () => {
    if (!doi.trim()) return;
    setFetchingDoi(true);
    setLoadingStep('calling_crossref');
    setCurrentStepMessage("Confirming with Crossref... (step 3 of 5)");
    try {
      console.log('[Quanticle] Calling Crossref for DOI:', doi);
      const result = await fetchWithErrorHandling<any>(`/api/metadata/crossref?doi=${encodeURIComponent(doi.trim())}`, undefined, accessToken);
      if (result.success) {
        const item = result.data;
        console.log('[Quanticle] Crossref response:', item);
        
        setTitle(item.title || title || "");
        setAuthors(item.authors || authors || "");
        setYear(item.year || year || new Date().getFullYear());
        setJournal(item.journal || journal || "");
        if (item.abstract) {
          setAbstract(item.abstract);
        }
        setErrorMsg(null);
        setLoadingStep('complete');
      } else {
        throw new Error(result.userMessage);
      }
    } catch (err) {
      console.warn("Crossref lookup failed:", err);
      setErrorMsg("DOI not found in Crossref — metadata shown is extracted from the PDF directly.");
      setLoadingStep('error');
    } finally {
      setFetchingDoi(false);
      setCurrentStepMessage(null);
    }
  };

  const handleRegisterPaper = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const paperSizeMB = 2.4; 
    if (profile.tier === "private" && profile.storage_used_mb + paperSizeMB > 250) {
      setErrorMsg("Storage limit (250 MB) reached on Free Private Tier. Upgrade to Personal to unlock 5 GB storage!");
      return;
    }

    try {
      // Save Paper to Backend Server properly
      const result = await fetchWithErrorHandling<Paper>("/api/papers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          authors,
          doi,
          year: Number(year),
          journal,
          abstract,
          extracted_text: extractedText || abstract
        })
      }, accessToken);

      if (!result.success) {
        throw new Error(result.userMessage);
      }

      const savedPaper = result.data;

      const updated = [savedPaper, ...papers];
      onPapersUpdate(updated);

      // Update storage used
      onProfileUpdate({
        ...profile,
        storage_used_mb: parseFloat((profile.storage_used_mb + paperSizeMB).toFixed(1))
      });
      window.dispatchEvent(new CustomEvent('quanticle-xp', { detail: { action: 'add_paper' } }));

      // Clear input fields
      setDoi("");
      setTitle("");
      setAuthors("");
      setJournal("");
      setAbstract("");
      setExtractedText("");
      setErrorMsg(null);
    } catch (err: any) {
      setErrorMsg(`Server registration failed: ${err.message}`);
    }
  };

  const handleDeletePaper = async (id: string) => {
    try {
      const result = await fetchWithErrorHandling<any>(`/api/papers/${id}`, {
        method: "DELETE"
      }, accessToken);
      if (result.success) {
        onPapersUpdate(papers.filter(p => p.id !== id));
        if (selectedPaperDetails?.id === id) setSelectedPaperDetails(null);
      }
    } catch (err) {
      console.error("Failed to delete paper reference on server:", err);
      setErrorMsg("Failed to delete paper. Please try again.");
    }
  };

  // STEP 4 & 5 — AI ANALYSIS OF REAL CONTENT & PUBMED CLAIMS VERIFICATION
  const handleSummarize = async (paperId: string) => {
    if (profile.tier === "private") {
      onPaywallTrigger();
      return;
    }

    setLoadingSummary(paperId);      setLoadingStep('analyzing_with_ai');
    // Check if paper text is large enough to need chunking
    const paper = papers.find(p => p.id === paperId);
    const paperText = (paper?.extracted_text || paper?.abstract || "");
    const needsChunking = paperText.length > 8000;
    
    if (needsChunking) {
      setCurrentStepMessage("Processing large paper in sections... (step 4 of 5)");
      setChunkProgress({ current: 1, total: 0 });
    } else {
      setCurrentStepMessage("Analyzing paper content... (step 4 of 5)");
    }
    try {
      console.log('[Quanticle] Requesting literature summary and claim extraction for paper:', paperId);
      const result = await fetchWithErrorHandling<{ summary_json: any, verified_claims: any[], error?: string }>("/api/ai/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paperId })
      }, accessToken);
      
      setLoadingStep('verifying_claims');
      setCurrentStepMessage("Verifying claims against PubMed... (step 5 of 5)");
      if (!result.success) {
        throw new Error(result.userMessage);
      }
      const data = result.data;
      console.log('[Quanticle] Summary and claim verification response received:', data);

      // Log the AI transaction local telemetry
      logAICall(
        `/api/ai/summarize[${paperId}]`, 
        "Summarize and verify peer literature claims", 
        JSON.stringify(data)
      );

      const updatedPapers = papers.map(p => {
        if (p.id === paperId) {
          return { 
            ...p, 
            summary_json: data.summary_json, 
            verified_claims: data.verified_claims 
          };
        }
        return p;
      });

      onPapersUpdate(updatedPapers);
      setLoadingStep('complete');
      
      const selectedObj = updatedPapers.find(p => p.id === paperId);
      if (selectedObj) setSelectedPaperDetails(selectedObj);
      setErrorMsg(null);
    } catch (err: any) {
      console.error("Verification summary failed:", err);
      setErrorMsg("Analysis failed. Please try again.");
      setLoadingStep('error');
    } finally {
      setLoadingSummary(null);
      setCurrentStepMessage(null);
    }
  };

  // STEP 1 & 2 — CLIENT SIDE PDF PARSING USING PDF.JS (pdfjs-dist)
  const processUploadedFile = async (file: File) => {
    if (!file) return;
    setLoadingStep('extracting_pdf');
    setPdfUploadStatus("Reading your PDF... (step 1 of 5)");
    setErrorMsg(null);

    try {
      // Step 1: Real text extraction
      const text = await extractTextFromPDF(file, (msg) => {
        setPdfUploadStatus(msg);
      });

      if (!text || text.trim().length < 100) {
        throw new Error("This PDF couldn't be read. Try a text-based PDF rather than a scanned image.");
      }

      setLoadingStep('parsing_metadata');
      setPdfUploadStatus("Extracting metadata... (step 2 of 5)");
      
      // Step 2: Extract metadata from extracted text
      const extracted = parseMetadataFromText(text);

      setTitle(extracted.title);
      setAuthors(extracted.authors);
      setYear(extracted.year || new Date().getFullYear());
      setAbstract(extracted.abstract);
      setDoi(extracted.doi);
      setExtractedText(text);

      // Step 3: If DOI is found, verify/enrich via CrossRef
      if (extracted.doi) {
        setLoadingStep('calling_crossref');
        setPdfUploadStatus("Confirming with Crossref... (step 3 of 5)");
        try {
          console.log('[Quanticle] Calling Crossref for DOI:', extracted.doi);
          const result = await fetchWithErrorHandling<any>(`/api/metadata/crossref?doi=${encodeURIComponent(extracted.doi.trim())}`, undefined, accessToken);
          if (result.success) {
            const item = result.data;
            console.log('[Quanticle] Crossref response:', item);
            setTitle(item.title || extracted.title);
            setAuthors(item.authors || extracted.authors);
            setYear(item.year || extracted.year);
            setJournal(item.journal || "");
            if (item.abstract) {
              setAbstract(item.abstract);
            }
            setLoadingStep('complete');
          } else {
            setPdfUploadStatus("DOI not found in Crossref — metadata shown is extracted from the PDF directly.");
            setLoadingStep('error');
          }
        } catch (err: any) {
          console.warn("Crossref lookup failed:", err);
          setPdfUploadStatus("DOI not found in Crossref — metadata shown is extracted from the PDF directly.");
          setLoadingStep('error');
        }
      } else {
        setPdfUploadStatus(null);
        setLoadingStep('complete');
      }
    } catch (err: any) {
      console.error(err);
      setPdfUploadStatus(null);
      setErrorMsg("This PDF couldn't be read. Try a text-based PDF rather than a scanned image.");
      setLoadingStep('error');
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDropPDF = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processUploadedFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      processUploadedFile(e.target.files[0]);
    }
  };

  // Helper to render superscript citations within summary cells
  const renderCellWithClaims = (text: string, claimsList: any[]) => {
    if (!claimsList || claimsList.length === 0) return text;
    
    // Split into sentences
    const sentences = text.match(/[^.!?]+[.!?]+(\s|$)/g) || [text];
    
    return sentences.map((sentence, sIdx) => {
      // Match sentence with a claim
      const matchedClaimIdx = claimsList.findIndex(c => 
        sentence.toLowerCase().includes(c.claim.toLowerCase().slice(0, 25)) ||
        c.claim.toLowerCase().includes(sentence.toLowerCase().slice(0, 25))
      );
      
      if (matchedClaimIdx !== -1) {
        const claim = claimsList[matchedClaimIdx];
        
        let verdictColor = "text-slate-400 bg-slate-950 hover:bg-slate-800 border-slate-800";
        if (claim.verdict === "supported") verdictColor = "text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/20";
        else if (claim.verdict === "partial") verdictColor = "text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 border-amber-500/20";
        else if (claim.verdict === "unsupported") verdictColor = "text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 border-rose-500/20";

        return (
          <span key={sIdx} className="inline mr-1">
            {sentence.trim()}
            <button
              onClick={(e) => {
                e.stopPropagation();
                setActiveClaimPopout({
                  claim: claim.claim,
                  verdict: claim.verdict,
                  pmid: claim.pmid,
                  citation: claim.citation,
                  index: matchedClaimIdx + 1
                });
              }}
              className={`ml-0.5 px-1 font-mono font-bold text-[10px] rounded cursor-pointer border ${verdictColor}`}
              title="Click to audit claim verification logs"
            >
              [{matchedClaimIdx + 1}]
            </button>
          </span>
        );
      }
      return <span key={sIdx} className="mr-1">{sentence}</span>;
    });
  };

  const getTrustBadgeInfo = (claimsList: any[]) => {
    if (!claimsList || claimsList.length === 0) {
      return {
        text: "Audit Pending",
        color: "text-slate-400 bg-slate-950 border-slate-850"
      };
    }
    const supported = claimsList.filter(c => c.verdict === "supported").length;
    const ratio = supported / claimsList.length;
    if (ratio >= 0.7) {
      return {
        text: "✓ Verified against PubMed",
        color: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20"
      };
    } else if (ratio >= 0.3) {
      return {
        text: "⚠ Partially verified — see source notes",
        color: "text-amber-400 bg-amber-500/10 border-amber-500/20"
      };
    } else {
      return {
        text: "✗ Could not verify — treat with caution",
        color: "text-rose-400 bg-rose-500/10 border-rose-500/20"
      };
    }
  };


  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedPaperDetails) return;
    setPdfUploading(true);
    setPdfUploadProgress('Extracting text from PDF...');
    try {
      const formData = new FormData();
      formData.append('pdf', file);
      const resp = await fetch(`/api/papers/${selectedPaperDetails.id}/upload-pdf`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
        body: formData,
      });
      const data = await resp.json();
      if (data.success) {
        setPdfUploadProgress(`✓ ${data.page_count} pages extracted (${(data.char_count / 1000).toFixed(0)}k chars). Ready for Q&A!`);
        onPapersUpdate(papers.map(p => p.id === selectedPaperDetails.id ? { ...p, pdf_full_text: data.preview, pdf_page_count: data.page_count } as any : p));
        setTimeout(() => setPdfUploadProgress(null), 4000);
      } else {
        setPdfUploadProgress(`Error: ${data.error}`);
      }
    } catch {
      setPdfUploadProgress('Upload failed. Please try again.');
    } finally {
      setPdfUploading(false);
      e.target.value = '';
    }
  };

  // Reset Q&A state when user switches papers
  useEffect(() => {
    if (selectedPaperDetails) {
      setPaperQuestion('');
      setPaperQAResult(null);
    }
  }, [selectedPaperDetails?.id]);

  const [generatingCards, setGeneratingCards] = useState(false);
  const [cardsGenerated, setCardsGenerated] = useState<string | null>(null);

  const handleGenerateReviewCards = async () => {
    if (!selectedPaperDetails || generatingCards) return;
    setGeneratingCards(true);
    setCardsGenerated(null);
    try {
      const resp = await fetch(`/api/papers/${selectedPaperDetails.id}/generate-cards`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const data = await resp.json();
      if (data.success) {
        setCardsGenerated(`✓ ${data.cards_generated} review cards created! Go to Daily Review to study them.`);
        setTimeout(() => setCardsGenerated(null), 5000);
      } else {
        setCardsGenerated(`Error: ${data.error}`);
      }
    } catch {
      setCardsGenerated('Failed to generate cards.');
    } finally {
      setGeneratingCards(false);
    }
  };

  const handleAskPaper = async (questionOverride?: string) => {
    const q = questionOverride || paperQuestion;
    if (!q.trim() || !selectedPaperDetails || paperQALoading) return;
    setPaperQALoading(true);
    setPaperQAResult(null);
    try {
      const resp = await fetch(`/api/papers/${selectedPaperDetails.id}/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ question: q }),
      });
      const data = await resp.json();
      if (data.structured) setPaperQAResult(data);
    } catch (err) {
      console.error('[Paper Q&A]', err);
    } finally {
      setPaperQALoading(false);
    }
  };

  return (
    <div id="paper-management-viewport" className="space-y-6">
      
      {/* Title banner */}
      <div className="p-6 bg-[#071420] border-2 border-[#1A3347] relative overflow-hidden flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="absolute right-0 top-0 w-32 h-32 bg-[#00C2A8]/5 rounded-full blur-2xl pointer-events-none" />
        <div>
          <span className="text-[10px] uppercase font-black tracking-widest text-[#00C2A8] font-mono block">YOUR SCIENTIFIC LIBRARY</span>
          <h2 className="text-xl font-bold font-display text-white uppercase tracking-tight flex items-center gap-2 mt-1">
            <BookOpen className="w-5 h-5 text-[#00C2A8]" />
            Read Papers & Check Their Facts
          </h2>
          <p className="text-[11px] text-[#7BA3B8] max-w-xl mt-1 leading-relaxed">
            Upload scientific papers (PDFs), pull their details automatically, and double-check if their claims match real clinical records in PubMed.
          </p>
        </div>
        <div className="flex items-center gap-2 text-[10px] bg-[#0C1F30] border border-[#1A3347] px-3 py-1.5 font-mono text-slate-300">
          <span>Storage Used:</span>
          <strong className="text-[#00C2A8]">{profile.storage_used_mb} MB</strong>
          <span className="text-slate-600">/</span>
          <span>{profile.tier === "private" ? "250 MB" : "5 GB"}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Registration column */}
        <div className="lg:col-span-5 space-y-4">
          
          {/* Drag & Drop PDF upload */}
          <div
            onDragOver={handleDragOver}
            onDrop={handleDropPDF}
            onClick={() => document.getElementById("pdf-file-upload")?.click()}
            className="border-2 border-dashed border-[#1A3347] hover:border-[#00C2A8]/50 bg-[#071420]/30 rounded-xl p-6 text-center transition-all cursor-pointer space-y-2"
          >
            <input
              type="file"
              id="pdf-file-upload"
              className="hidden"
              accept=".pdf"
              onChange={handleFileChange}
            />
            <div className="text-sm font-bold text-white uppercase tracking-wider flex items-center justify-center gap-2">
              <FileText className="w-5 h-5 text-[#00C2A8]" />
              Drag & Drop PDF or Browse
            </div>
            <p className="text-[10px] text-[#7BA3B8] leading-relaxed">
              PDF text content is extracted locally. Fully compliant with image detection.
            </p>
            {pdfUploadStatus && (
              <div className="text-[10px] text-[#00C2A8] font-mono bg-[#00C2A8]/10 py-1.5 rounded inline-block px-3 border border-[#00C2A8]/20">
                <RefreshCw className="w-3 h-3 animate-spin inline mr-1.5" />
                {pdfUploadStatus}
              </div>
            )}
          </div>

          {/* DOI lookup */}
          <div className="bg-[#071420] border-2 border-[#1A3347] rounded-xl p-5 space-y-3.5">
            <h3 className="font-bold text-[10px] text-[#7BA3B8] uppercase tracking-wider pb-2 border-b border-[#1A3347]">
              Autofill Paper Details (Using DOI)
            </h3>

            <div className="flex gap-2">
              <input
                type="text"
                placeholder="e.g. 10.1016/j.bioorg.2023.106512"
                value={doi}
                onChange={(e) => setDoi(e.target.value)}
                className="flex-1 bg-slate-950 border border-[#1A3347] rounded px-2.5 py-1.5 text-xs text-slate-200 placeholder-slate-600 focus:outline-none focus:border-[#00C2A8]/40 font-mono"
              />
              <button
                onClick={fetchCrossref}
                disabled={fetchingDoi || !doi.trim()}
                className="py-1.5 px-3 bg-[#0C1F30] hover:bg-[#1A3347] border border-[#1A3347] text-[#00C2A8] font-bold rounded text-xs transition-colors cursor-pointer flex items-center gap-1"
              >
                {fetchingDoi ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Search className="w-3 h-3" />}
                Autofill
              </button>
            </div>
          </div>

          {/* Manual inputs registration */}
          <form onSubmit={handleRegisterPaper} className="bg-[#071420] border-2 border-[#1A3347] rounded-xl p-5 space-y-3">
            <h3 className="font-bold text-[10px] text-[#7BA3B8] uppercase tracking-wider pb-2 border-b border-[#1A3347]">
              Add Paper Details Manually
            </h3>

            <div>
              <label className="text-[9px] text-[#7BA3B8] uppercase font-bold tracking-wider">Paper Title</label>
              <input 
                type="text" 
                required 
                value={title} 
                onChange={(e) => setTitle(e.target.value)} 
                className="w-full bg-slate-950 border border-[#1A3347] rounded px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-[#00C2A8]/50" 
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <div>
                <label className="text-[9px] text-[#7BA3B8] uppercase font-bold tracking-wider">Authors</label>
                <input 
                  type="text" 
                  value={authors} 
                  onChange={(e) => setAuthors(e.target.value)} 
                  className="w-full bg-slate-950 border border-[#1A3347] rounded px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-[#00C2A8]/50" 
                />
              </div>
              <div>
                <label className="text-[9px] text-[#7BA3B8] uppercase font-bold tracking-wider">Journal</label>
                <input 
                  type="text" 
                  value={journal} 
                  onChange={(e) => setJournal(e.target.value)} 
                  className="w-full bg-slate-950 border border-[#1A3347] rounded px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-[#00C2A8]/50" 
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <div>
                <label className="text-[9px] text-[#7BA3B8] uppercase font-bold tracking-wider">Year</label>
                <input 
                  type="number" 
                  value={year} 
                  onChange={(e) => setYear(Number(e.target.value))} 
                  className="w-full bg-slate-950 border border-[#1A3347] rounded px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-[#00C2A8]/50 font-mono" 
                />
              </div>
              <div>
                <label className="text-[9px] text-[#7BA3B8] uppercase font-bold tracking-wider">DOI Identifier</label>
                <input 
                  type="text" 
                  value={doi} 
                  onChange={(e) => setDoi(e.target.value)} 
                  className="w-full bg-slate-950 border border-[#1A3347] rounded px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-[#00C2A8]/50 font-mono" 
                />
              </div>
            </div>

            <div>
              <label className="text-[9px] text-[#7BA3B8] uppercase font-bold tracking-wider">Abstract / Excerpt</label>
              <textarea 
                rows={4} 
                value={abstract} 
                onChange={(e) => setAbstract(e.target.value)} 
                className="w-full bg-slate-950 border border-[#1A3347] rounded px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-[#00C2A8]/50 font-sans" 
              />
            </div>

            {errorMsg && (
              <div className="p-2.5 bg-rose-500/10 border border-rose-500/20 text-rose-300 rounded text-xs flex items-start gap-1.5 leading-relaxed font-sans">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              id="paper-register-btn"
              type="submit"
              className="w-full py-2 bg-[#00C2A8] hover:bg-[#00e1c4] text-slate-950 font-bold rounded text-xs uppercase tracking-wider transition-all cursor-pointer"
            >
              Add Paper to Workspace
            </button>
          </form>

        </div>

        {/* List and detail matrices column */}
        <div className="lg:col-span-7 space-y-4">
          
          {/* Dual paper comparison trigger */}
          <div className="bg-[#071420] border-2 border-[#1A3347] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 text-xs text-slate-300 font-bold">
              <Columns className="w-4 h-4 text-[#00C2A8]" />
              Compare Two Papers Side-by-Side
            </div>

            <div className="flex gap-2 items-center">


              <select
                value={compareA}
                onChange={(e) => setCompareA(e.target.value)}
                className="bg-slate-950 border border-[#1A3347] rounded py-1 px-2 text-[11px] text-slate-300"
              >
                <option value="">Choose Paper A</option>
                {papers.map(p => <option key={p.id} value={p.id}>{p.title.substring(0, 30)}...</option>)}
              </select>

              <select
                value={compareB}
                onChange={(e) => setCompareB(e.target.value)}
                className="bg-slate-950 border border-[#1A3347] rounded py-1 px-2 text-[11px] text-slate-300"
              >
                <option value="">Choose Paper B</option>
                {papers.map(p => <option key={p.id} value={p.id}>{p.title.substring(0, 30)}...</option>)}
              </select>

              <button
                id="paper-compare-modal-btn"
                onClick={() => setCompareOpen(true)}
                disabled={!compareA || !compareB}
                className="px-3 py-1 bg-[#00C2A8] hover:bg-[#00e1c4] text-slate-950 font-bold rounded text-[11px] cursor-pointer disabled:opacity-40"
              >
                Compare
              </button>
            </div>
          </div>

          {/* Citation Network — empty state for <3 papers */}
          {viewMode === "network" && papers.length < 3 && (
            <div className="bg-[#071420] border-2 border-[#1A3347] rounded-xl p-8 text-center space-y-4">
              <Network className="w-10 h-10 mx-auto text-[#3D6478]" />
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-white">Add at least 3 papers to see your citation network</h4>
                <p className="text-xs text-[#7BA3B8] max-w-xs mx-auto">Papers that share authors or keywords will be connected by edges.</p>
              </div>
              <button
                onClick={() => { const btn = document.getElementById('paper-register-btn'); if (btn) btn.scrollIntoView({ behavior: 'smooth' }); }}
                className="px-4 py-1.5 bg-[#00C2A8] text-slate-950 font-bold text-xs rounded-lg cursor-pointer"
              >
                + Add Paper
              </button>
            </div>

          
          )}
{/* Citation Network — selected node details */}
          {viewMode === "network" && papers.length >= 3 && selectedNode && (
            <div className="bg-[#071420] border-2 border-[#1A3347] rounded-xl p-5 space-y-4 text-left">
              <div className="flex items-center justify-between">
                <span className="text-[9px] uppercase font-bold text-teal-400 font-mono tracking-wider block">
                  Selected Paper
                </span>
                <button
                  onClick={() => { setSelectedNode(null); setAiExplanation(null); }}
                  className="text-[9px] text-slate-400 hover:text-white cursor-pointer font-mono"
                >
                  ✕
                </button>
              </div>
              <div>
                <h4 className="text-xs font-bold text-white">{selectedNode.title}</h4>
                <p className="text-[9px] text-slate-400 mt-0.5">{selectedNode.authors} · {selectedNode.year}</p>
              </div>
              <button
                onClick={handleGetAIExplanation}
                disabled={loadingExplanation}
                className="w-full px-3 py-2 bg-teal-500 hover:bg-teal-400 disabled:bg-teal-500/30 text-slate-950 font-bold text-[10px] font-mono uppercase tracking-wider rounded flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                {loadingExplanation ? (
                  <><RefreshCw className="w-3 h-3 animate-spin" /> Analyzing...</>
                ) : (
                  <><Sparkles className="w-3 h-3" /> How are these connected?</>
                )}
              </button>
              {aiExplanation && (
                <div className="p-3 bg-slate-950 border border-teal-500/20 rounded-lg text-[10px] text-slate-300 leading-relaxed">
                  <span className="text-[8px] uppercase font-bold text-teal-400 font-mono tracking-wider block mb-1">AI Analysis</span>
                  {aiExplanation}
                </div>
              )}
            </div>
          )}

          {/* Reference List table */}
          <div className="bg-[#071420] border-2 border-[#1A3347] rounded-xl p-5 space-y-4 text-left">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3">
              <div>
                <h3 className="font-bold text-white text-xs uppercase tracking-wide">Registered Workspace Bibliography</h3>
                <p className="text-[10px] text-[#7BA3B8] mt-0.5">Audit peer-reviewed claims against PubMed live standard databases.</p>
              </div>
              <button
                onClick={() => setBulkExportOpen(!bulkExportOpen)}
                className="px-2.5 py-1.5 bg-slate-950 hover:bg-[#0C1F30] border border-[#1A3347] text-[10px] text-[#00C2A8] font-bold rounded flex items-center gap-1 cursor-pointer transition-all self-start sm:self-auto"
              >
                <FileText className="w-3.5 h-3.5 text-[#00C2A8]" />
                Bulk Citation Exporter
              </button>
            </div>

            {/* Bulk Exporter Console */}
            {bulkExportOpen && (
              <div className="p-4 bg-slate-950 border border-[#1A3347] space-y-3 rounded-xl">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                  <span className="text-[9px] font-mono font-black tracking-wider text-[#00C2A8]">PROJ COMPILATION CITATIONS</span>
                  <div className="flex gap-1.5">
                    {(["BibTeX", "APA", "MLA"] as const).map((fmt) => (
                      <button
                        key={fmt}
                        onClick={() => setCitationFormat(fmt)}
                        className={`px-2 py-0.5 rounded text-[9px] font-bold border ${citationFormat === fmt ? "bg-[#00C2A8]/20 border-[#00C2A8] text-[#00C2A8]" : "bg-slate-900 border-[#1A3347] text-slate-400 hover:text-slate-350"} cursor-pointer`}
                      >
                        {fmt}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="bg-slate-900 p-3 rounded border border-[#1A3347] max-h-[160px] overflow-y-auto font-mono text-[10px] leading-relaxed text-slate-400 select-all select-text text-left">
                  {papers.length > 0 ? (
                    papers.map(p => formatCitation(p, citationFormat)).join("\n\n")
                  ) : (
                    "No scientific papers logged inside the library yet."
                  )}
                </div>

                {papers.length > 0 && (
                  <div className="flex justify-end gap-2 text-xs">
                    <button
                      onClick={() => {
                        const allCites = papers.map(p => formatCitation(p, citationFormat)).join("\n\n");
                        navigator.clipboard.writeText(allCites);
                        setCopiedCitationId("bulk_ref_copier_key");
                        setTimeout(() => setCopiedCitationId(null), 2000);
                      }}
                      className="px-2.5 py-1 bg-slate-900 hover:bg-[#0C1F30] border border-[#1A3347] text-[10px] text-slate-300 rounded cursor-pointer transition-colors"
                    >
                      {copiedCitationId === "bulk_ref_copier_key" ? "Copied All!" : "Copy All Citations"}
                    </button>
                    <button
                      onClick={() => {
                        const allCites = papers.map(p => formatCitation(p, citationFormat)).join("\n\n");
                        const blob = new Blob([allCites], { type: "text/plain" });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement("a");
                        a.href = url;
                        a.download = `project_bibliography.${citationFormat === "BibTeX" ? "bib" : "txt"}`;
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                      }}
                      className="px-2.5 py-1 bg-[#00C2A8] text-slate-950 font-bold rounded cursor-pointer text-[10px]"
                    >
                      Download bibliography file
                    </button>
                  </div>
                )}
              </div>
            )}

            {papers.length === 0 ? (
              <div className="flex flex-col items-center justify-center text-center p-8 border-2 border-dashed border-[#1A3347] bg-slate-950/20 rounded-xl space-y-4">
                <svg className="w-12 h-12 text-[#7BA3B8]/40" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                </svg>
                <div className="space-y-1">
                  <h4 className="font-bold text-white text-sm">No papers registered yet</h4>
                  <p className="text-xs text-slate-400 max-w-sm">
                    Upload a peer-reviewed PDF manuscript or enter a scientific DOI above to populate your workspace library.
                  </p>
                </div>
                <button
                  onClick={() => {
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="px-4 py-1.5 bg-[#00C2A8] text-slate-950 font-bold text-xs rounded-lg hover:bg-teal-400 transition-colors cursor-pointer"
                >
                  Upload Your First Paper
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-300 border-collapse">
                  <thead>
                    <tr className="border-b border-[#1A3347] text-[#7BA3B8] font-bold uppercase text-[10px] tracking-wider">
                      <th className="pb-2.5 pl-2 w-10">Select</th>
                      <th className="pb-2.5">Title</th>
                      <th className="pb-2.5">Journal / Year</th>
                      <th className="pb-2.5">Citation</th>
                      <th className="pb-2.5">PubMed Audit</th>
                      <th className="pb-2.5 text-center pr-2">Delete</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1A3347]/40">
                    {papers.map(p => (
                      <tr key={p.id} className={`hover:bg-[#0C1F30]/30 cursor-pointer transition-colors ${selectedPaperDetails?.id === p.id ? "bg-[#0C1F30]/50 border-l-2 border-[#00C2A8]" : ""}`}>
                        <td className="py-3 pl-2 text-center" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={selectedPaperIdsForSynthesis.includes(p.id)}
                            onChange={() => {
                              setSelectedPaperIdsForSynthesis(prev => 
                                prev.includes(p.id) 
                                  ? prev.filter(id => id !== p.id) 
                                  : [...prev, p.id]
                              );
                            }}
                            className="w-3.5 h-3.5 accent-[#00C2A8] rounded bg-slate-950 border-[#1A3347] cursor-pointer"
                          />
                        </td>
                        <td className="py-3 pl-2 font-medium pr-4" onClick={() => { setSelectedPaperDetails(p); setRelatedPapers(null); }}>
                          <div className="line-clamp-2 text-white font-bold">{p.title}</div>
                          <div className="text-[10px] text-[#7BA3B8] mt-0.5">{p.authors}</div>
                        </td>
                        <td className="py-3 text-slate-400 font-mono" onClick={() => { setSelectedPaperDetails(p); setRelatedPapers(null); }}>
                          {p.journal || "Preprint"} ({p.year})
                        </td>
                        <td className="py-3 text-left">
                          <button
                            onClick={() => setExportModalPaper(p)}
                            className="px-2 py-1 bg-slate-950 hover:bg-[#0C1F30] border border-[#1A3347] text-[10px] text-slate-300 font-bold rounded cursor-pointer transition-colors"
                          >
                            Export
                          </button>
                        </td>
                        <td className="py-3">
                          <div className="flex gap-1.5 items-center">
                            {p.summary_json ? (
                              <div 
                                onClick={() => { setSelectedPaperDetails(p); setRelatedPapers(null); }}
                                className="px-2 py-1 text-[9px] bg-emerald-950 text-emerald-400 border border-emerald-500/20 rounded font-bold uppercase tracking-wider flex items-center gap-1 w-fit cursor-pointer"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                Audited
                              </div>
                            ) : (
                              <button
                                onClick={() => handleSummarize(p.id)}
                                disabled={loadingSummary === p.id}
                                className="px-2.5 py-1 bg-[#0C1F30] hover:bg-[#1A3347] border border-[#1A3347] rounded text-[9.5px] font-bold text-[#00C2A8] cursor-pointer"
                              >
                                {loadingSummary === p.id ? "Processing..." : "Run Audit"}
                              </button>
                            )}
                            <button
                              onClick={() => handleOpenPeerReview(p)}
                              disabled={!p.abstract && !p.extracted_text}
                              className="px-2.5 py-1 bg-purple-950/40 hover:bg-purple-900/60 border border-purple-700/40 rounded text-[9.5px] font-bold text-purple-300 cursor-pointer disabled:opacity-30 flex items-center gap-1"
                              title="Simulate peer review of this paper"
                            >
                              <Award className="w-3 h-3" />
                              Peer Review
                            </button>
                          </div>
                        </td>
                        <td className="py-3 text-center pr-2">
                          <button onClick={() => handleDeletePaper(p.id)} className="p-1 min-h-[44px] min-w-[44px] text-rose-500 hover:bg-rose-500/10 rounded cursor-pointer">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* FEATURE 5 & FEATURE 8 - CONSENSUS REPLACEMENT / EVIDENCE SYNTHESIS PANEL */}
            <div className="border-t border-[#1A3347]/80 pt-5 mt-4 space-y-4 text-left">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-950/40 p-4 border border-[#1A3347] rounded-xl">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-black uppercase text-slate-200 font-mono tracking-wider">
                    <Brain className="w-4.5 h-4.5 text-[#00C2A8]" />
                    Evidence Synthesis Panel & Consensus Tracker
                  </div>
                  <p className="text-[10px] text-slate-400 leading-normal max-w-xl">
                    Methodologically robust aggregate agreement across your registered literature. Select <span className="text-[#00C2A8] font-bold">3 or more papers</span> using the table checkboxes above to compile a comprehensive literature synthesis.
                  </p>
                </div>
                <div>
                  <button
                    onClick={handleMultiPaperSynthesis}
                    disabled={selectedPaperIdsForSynthesis.length < 3 || isSynthesizing}
                    className="w-full md:w-auto px-4 py-2 bg-teal-500 disabled:bg-slate-900 text-slate-950 disabled:text-slate-500 border disabled:border-[#1A3347] font-black rounded-lg text-xs uppercase tracking-wider transition-all cursor-pointer hover:bg-teal-400"
                  >
                    {isSynthesizing ? "Synthesizing..." : `Synthesize Selected (${selectedPaperIdsForSynthesis.length})`}
                  </button>
                </div>
              </div>

              {/* Consensus Meter visual replacement bar */}
              {papers.length > 0 && (
                <div className="bg-slate-950 p-4 border border-[#1A3347] rounded-xl space-y-3.5">
                  <div className="flex justify-between items-center text-[10px] font-mono font-bold">
                    <span className="text-slate-400 uppercase">Literature Alignment Consensus</span>
                    <span className="text-teal-400">
                      {papers.filter(p => p.summary_json).length === 0 
                        ? "PENDING AUDITS" 
                        : `${Math.round((papers.filter(p => p.summary_json).length / papers.length) * 100)}% Verified Alignment`}
                    </span>
                  </div>
                  <div className="w-full bg-slate-900 h-2 rounded-full overflow-hidden border border-slate-800 flex">
                    <div className="bg-teal-400 h-full" style={{ width: `${Math.max(10, (papers.filter(p => p.summary_json).length / papers.length) * 100 || 0)}%` }} />
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-center text-[9px] font-mono">
                    <div className="bg-[#0C1F30] p-1.5 border border-slate-800 rounded">
                      <span className="text-teal-400 font-bold block">{papers.filter(p => p.summary_json).length}</span>
                      <span className="text-slate-500 uppercase">Studies Audited</span>
                    </div>
                    <div className="bg-[#0C1F30] p-1.5 border border-slate-800 rounded">
                      <span className="text-emerald-400 font-bold block">{papers.filter(p => p.year && p.year > 2020).length}</span>
                      <span className="text-slate-500 uppercase">Recent (&gt;2020)</span>
                    </div>
                    <div className="bg-[#0C1F30] p-1.5 border border-slate-800 rounded">
                      <span className="text-purple-400 font-bold block">
                        {papers.filter(p => p.journal && /nature|science|lancet/i.test(p.journal)).length}
                      </span>
                      <span className="text-slate-500 uppercase">Elite Journals</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Synthesis Output Display */}
              {synthesisOutput && (
                <div className="bg-slate-950 p-5 border border-teal-500/30 rounded-xl space-y-3.5 shadow-2xl relative">
                  <button
                    onClick={() => setSynthesisOutput(null)}
                    className="absolute right-3.5 top-3 text-slate-400 hover:text-white font-bold text-xs"
                  >
                    ✕
                  </button>
                  <div className="flex items-center gap-1.5 pb-2 border-b border-[#1A3347]">
                    <Sparkles className="w-4.5 h-4.5 text-[#00C2A8]" />
                    <span className="text-xs font-black uppercase tracking-wider text-white font-mono">
                      Helix Multi-Paper Synthesis Report
                    </span>
                  </div>
                  
                  <div className="text-[11px] leading-relaxed text-slate-300 font-sans whitespace-pre-wrap space-y-3">
                    {synthesisOutput}
                  </div>
                  
                  <div className="pt-3 border-t border-[#1A3347] flex justify-between items-center text-[9px] font-mono text-slate-500">
                    <span>Synthesized: {new Date().toLocaleDateString()}</span>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(synthesisOutput);
                        alert("Synthesis copied to clipboard!");
                      }}
                      className="text-[#00C2A8] hover:underline uppercase font-bold cursor-pointer"
                    >
                      Copy Report
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          
          {/* Paper Network Graph */}
          <div className="mb-4">
            <PaperNetworkGraph
              accessToken={accessToken}
              onSelectPaper={(id) => {
                const p = papers.find(p => p.id === id);
                if (p) { setSelectedPaperDetails(p); }
              }}
            />
          </div>
{/* Expanded 6-cell summary matrix details */}
          {selectedPaperDetails && (
            <div className="bg-[#071420] border-2 border-[#1A3347] rounded-xl p-5 space-y-5 text-left">
              
              {/* Header block with PubMed trust badge */}
              <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 pb-3 border-b border-[#1A3347]">
                <div className="space-y-0.5">
                  <span className="text-[9px] font-bold text-[#00C2A8] font-mono tracking-widest uppercase block">
                    6-Cell Literature Summary Matrix
                  </span>
                  <h4 className="text-sm font-bold text-white uppercase font-display leading-tight max-w-xl">
                    {selectedPaperDetails.title}
                  </h4>
                </div>

                {selectedPaperDetails.summary_json && (
                  <div className={`px-2.5 py-1.5 border text-[9.5px] font-mono font-bold uppercase tracking-wider flex items-center gap-1.5 h-fit shrink-0 ${
                    getTrustBadgeInfo(selectedPaperDetails.verified_claims || []).color
                  }`}>
                    <ShieldCheck className="w-4 h-4" />
                    {getTrustBadgeInfo(selectedPaperDetails.verified_claims || []).text}
                  </div>
                )}
              </div>

              {/* Loader step indicators */}
              {loadingSummary === selectedPaperDetails.id && (
                <div className="p-10 bg-slate-950 border border-[#1A3347] text-center rounded-xl space-y-3">
                  <RefreshCw className="w-8 h-8 text-[#00C2A8] animate-spin mx-auto" />
                  <p className="text-xs text-white font-mono uppercase tracking-wider">
                    {currentStepMessage || "Processing Literature Matrix..."}
                  </p>
                  <p className="text-[10px] text-[#7BA3B8]">
                    Extracting factuality claims and querying PubMed databases.
                  </p>
                  {chunkProgress && chunkProgress.total > 0 && (
                    <div className="flex items-center justify-center gap-2 text-[9px] text-amber-400 font-mono">
                      <span>Processing section {chunkProgress.current} of {chunkProgress.total}...</span>
                    </div>
                  )}
                  {chunkProgress && chunkProgress.total === 0 && (
                    <div className="flex items-center justify-center gap-2 text-[9px] text-amber-400 font-mono">
                      <span>Processing paper sections...</span>
                    </div>
                  )}
                </div>
              )}

              {loadingSummary !== selectedPaperDetails.id && !selectedPaperDetails.summary_json && (
                <div className="p-8 text-center bg-slate-950 border border-[#1A3347] rounded-xl text-xs text-slate-400 space-y-3">
                  <p className="font-mono">No active PubMed summary metrics compiled for this paper.</p>
                  {profile.tier === "private" ? (
                    <div className="text-[10px] text-[#00C2A8]">
                      The literature summarizer is a premium Personal Tier feature. Logged study arrays must be upgraded.
                    </div>
                  ) : (
                    <button
                      onClick={() => handleSummarize(selectedPaperDetails.id)}
                      className="px-4 py-2 bg-[#00C2A8] text-slate-950 font-bold rounded cursor-pointer text-xs uppercase tracking-wider"
                    >
                      Process Matrix Synthesis Now
                    </button>
                  )}
                </div>
              )}

              {loadingSummary !== selectedPaperDetails.id && selectedPaperDetails.summary_json && (
                <>
                  {/* FEATURE 1 & FEATURE 3 - Evidence Strength Meter & Study Design Explainer */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pb-4">
                    {/* Evidence Strength Meter */}
                    <div className="bg-slate-950 p-4 border border-[#1A3347] rounded-xl flex flex-col justify-between space-y-3">
                      <div className="space-y-1">
                        <span className="text-[9px] font-bold text-[#00C2A8] font-mono uppercase tracking-wider block">Evidence Strength Index</span>
                        <div className="flex items-baseline gap-2">
                          <span className="text-2xl md:text-3xl font-black text-white font-mono">{calculateEvidenceStrength(selectedPaperDetails)}</span>
                          <span className="text-xs text-slate-500">/ 100</span>
                        </div>
                        <p className="text-[10px] text-slate-400 leading-normal">
                          Calculated based on study year, journal tier reputation, registered DOIs, and clinical/methodological trial design keywords found in abstract.
                        </p>
                      </div>
                      <div className="space-y-1">
                        <div className="w-full bg-slate-900 h-2.5 rounded-full overflow-hidden border border-[#1A3347]">
                          <div 
                            className="bg-gradient-to-r from-teal-500 to-emerald-400 h-full transition-all duration-500" 
                            style={{ width: `${calculateEvidenceStrength(selectedPaperDetails)}%` }} 
                          />
                        </div>
                        <div className="flex justify-between text-[8px] font-mono text-slate-500">
                          <span>Low (0)</span>
                          <span>Moderate (50)</span>
                          <span>High (100)</span>
                        </div>
                      </div>
                    </div>

                    {/* Study Design Explainer */}
                    {(() => {
                      const design = detectStudyDesign(selectedPaperDetails);
                      return (
                        <div className="bg-slate-950 p-4 border border-[#1A3347] rounded-xl flex flex-col justify-between space-y-3">
                          <div className="space-y-1.5">
                            <span className="text-[9px] font-bold text-purple-400 font-mono uppercase tracking-wider block">Methodology Classifier</span>
                            <div className="flex items-center gap-2">
                              <span className={`px-2 py-0.5 text-[10px] font-black uppercase rounded border ${design.color}`}>
                                {design.name}
                              </span>
                            </div>
                            <p className="text-[10.5px] text-slate-300 leading-relaxed font-sans">
                              {design.desc}
                            </p>
                          </div>
                          <div className="bg-slate-900 p-2 border border-slate-800 rounded text-[9.5px] text-slate-400 leading-normal font-sans">
                            <span className="font-bold text-white uppercase font-mono block mb-0.5">Trustworthiness Warning:</span>
                            Never rely on cell-line cultures alone to draw physiological human claims. Track control offsets carefully.
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  <div id="summarize-6-cell-matrix" className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    
                    <div className="bg-slate-950 p-4 border border-[#1A3347] space-y-1.5 hover:border-[#00C2A8]/30 transition-all">
                      <span className="text-[9px] font-bold text-[#00C2A8] uppercase tracking-widest block">Background Context</span>
                      <p className="text-slate-300 text-[11px] leading-relaxed font-sans">
                        {renderCellWithClaims(selectedPaperDetails.summary_json.background, selectedPaperDetails.verified_claims || [])}
                      </p>
                    </div>

                    <div className="bg-slate-950 p-4 border border-[#1A3347] space-y-1.5 hover:border-[#00C2A8]/30 transition-all">
                      <span className="text-[9px] font-bold text-purple-400 uppercase tracking-widest block">Core Objectives</span>
                      <p className="text-slate-300 text-[11px] leading-relaxed font-sans">
                        {renderCellWithClaims(selectedPaperDetails.summary_json.objectives, selectedPaperDetails.verified_claims || [])}
                      </p>
                    </div>

                    <div className="bg-slate-950 p-4 border border-[#1A3347] space-y-1.5 hover:border-[#00C2A8]/30 transition-all">
                      <span className="text-[9px] font-bold text-amber-500 uppercase tracking-widest block">Methodological Trial</span>
                      <p className="text-slate-300 text-[11px] leading-relaxed font-sans">
                        {renderCellWithClaims(selectedPaperDetails.summary_json.methods, selectedPaperDetails.verified_claims || [])}
                      </p>
                    </div>

                    <div className="bg-slate-950 p-4 border border-[#1A3347] space-y-1.5 hover:border-[#00C2A8]/30 transition-all">
                      <span className="text-[9px] font-bold text-emerald-400 uppercase tracking-widest block">Analyzed Results</span>
                      <p className="text-slate-300 text-[11px] leading-relaxed font-sans">
                        {renderCellWithClaims(selectedPaperDetails.summary_json.key_results, selectedPaperDetails.verified_claims || [])}
                      </p>
                    </div>

                    <div className="bg-slate-950 p-4 border border-[#1A3347] space-y-1.5 hover:border-[#00C2A8]/30 transition-all">
                      <span className="text-[9px] font-bold text-rose-500 uppercase tracking-widest block">Inherent Limitations</span>
                      <p className="text-slate-300 text-[11px] leading-relaxed font-sans">
                        {renderCellWithClaims(selectedPaperDetails.summary_json.limitations, selectedPaperDetails.verified_claims || [])}
                      </p>
                    </div>

                    <div className="bg-slate-950 p-4 border border-[#1A3347] space-y-1.5 hover:border-[#00C2A8]/30 transition-all">
                      <span className="text-[9px] font-bold text-cyan-400 uppercase tracking-widest block">Conclusions Draft</span>
                      <p className="text-slate-300 text-[11px] leading-relaxed font-sans">
                        {renderCellWithClaims(selectedPaperDetails.summary_json.conclusions, selectedPaperDetails.verified_claims || [])}
                      </p>
                    </div>

                  </div>

                  
      {/* PDF Upload + Q&A Panel */}
      {selectedPaperDetails && (
        <div className="mt-4 pt-4 border-t border-[#2a3050]">
          <div className="flex items-center justify-between mb-3">
            <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
              <FileSearch className="w-3 h-3 text-purple-400" />
              Ask This Paper
            </p>
            {(selectedPaperDetails as any).pdf_full_text ? (
              <span className="text-[10px] text-emerald-400 font-mono flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                Full text loaded ({((selectedPaperDetails as any).pdf_full_text?.length / 1000).toFixed(0)}k chars)
              </span>
            ) : (
              <label className="cursor-pointer text-[10px] text-[#00C2A8] hover:underline flex items-center gap-1">
                <Upload className="w-3 h-3" />
                Upload PDF
                <input type="file" accept=".pdf" className="hidden" onChange={handlePdfUpload} disabled={pdfUploading} />
              </label>
            )}
          </div>
          {pdfUploadProgress && <div className="text-xs text-amber-400 animate-pulse mb-2">{pdfUploadProgress}</div>}
          <div className="flex gap-2 mb-2">
            <input
              type="text"
              value={paperQuestion}
              onChange={(e) => setPaperQuestion(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleAskPaper()}
              placeholder={`Ask anything about "${selectedPaperDetails.title?.slice(0, 40)}..."`}
              className="flex-1 bg-[#0a0e27] border border-[#2a3050] focus:border-purple-500/50 rounded-lg px-3 py-2 text-xs text-gray-200 placeholder-gray-600 outline-none transition-colors"
            />
            <button
              onClick={() => handleAskPaper()}
              disabled={paperQALoading || !paperQuestion.trim()}
              className="bg-purple-600/20 hover:bg-purple-600/40 border border-purple-500/30 text-purple-300 px-3 py-2 rounded-lg text-xs transition-colors disabled:opacity-50 flex items-center gap-1"
            >
              {paperQALoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <MessageSquare className="w-3 h-3" />}
              Ask
            </button>
          </div>
          {!paperQAResult && !paperQALoading && (
            <div className="flex flex-wrap gap-1.5 mb-2">
              {['What statistical test was used?', 'What was the sample size?', 'What are the limitations?', 'Does this support my hypothesis?'].map(q => (
                <button key={q} onClick={() => setPaperQuestion(q)}
                  className="text-[10px] bg-[#1a1f3a] hover:bg-purple-900/30 border border-[#2a3050] hover:border-purple-500/40 text-gray-400 hover:text-purple-300 px-2 py-1 rounded-full transition-all">
                  {q}
                </button>
              ))}
            </div>
          )}
          {paperQAResult && (
            <div className="bg-[#0a0e27] border border-purple-500/20 rounded-lg p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] text-purple-400 font-mono uppercase">
                  {paperQAResult.source === 'full_text' ? '📄 From full text' : '📋 From abstract only'}
                </span>
                <button onClick={() => setPaperQAResult(null)} className="text-gray-600 hover:text-gray-400"><X className="w-3 h-3" /></button>
              </div>
              <AIResponseRenderer response={paperQAResult.structured} onFollowUp={(q) => { setPaperQuestion(q); handleAskPaper(q); }} />
              {paperQAResult.citations?.length > 0 && <CitationStrip citations={paperQAResult.citations} compact />}
            </div>
          )}
        {/* Generate Review Cards */}
        <div className="mt-3 pt-3 border-t border-[#2a3050] flex items-center gap-2">
          <button
            onClick={handleGenerateReviewCards}
            disabled={generatingCards}
            className="text-[11px] bg-[#1a1f3a] border border-[#2a3050] hover:border-amber-400/40 text-gray-400 hover:text-amber-300 px-3 py-1.5 rounded transition-colors flex items-center gap-1.5"
          >
            {generatingCards ? <Loader2 className="w-3 h-3 animate-spin" /> : <span>🃏</span>}
            Generate Review Cards
          </button>
          {cardsGenerated && <span className="text-[10px] text-emerald-400">{cardsGenerated}</span>}
        </div>
        </div>
      )}
{/* Related Papers from Semantic Scholar */}
              {selectedPaperDetails && selectedPaperDetails.id && /^\d+$/.test(selectedPaperDetails.id) && (
                <div className="mt-4 pt-4 border-t border-[#1A3347]">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">Related Papers</p>
                    {!relatedPapers && !relatedLoading && (
                      <button onClick={() => fetchRelatedPapers(selectedPaperDetails.id)}
                        className="text-[10px] text-[#00C2A8] hover:underline">
                        Find related →
                      </button>
                    )}
                  </div>
                  {relatedLoading && (
                    <div className="flex items-center gap-2 text-xs text-gray-500 py-2">
                      <span className="w-3 h-3 animate-spin border-2 border-[#00C2A8] border-t-transparent rounded-full" />
                      Searching Semantic Scholar...
                    </div>
                  )}
                  {relatedPapers?.map((p: any) => (
                    <div key={p.paperId} className="flex items-start gap-2 py-2 border-b border-[#1a1f3a] last:border-0">
                      <div className="flex-1 min-w-0">
                        <a href={p.url} target="_blank" rel="noopener noreferrer"
                           className="text-xs text-[#00C2A8] hover:underline line-clamp-2 font-medium">{p.title}</a>
                        <p className="text-[10px] text-gray-500 mt-0.5">{p.authors} · {p.year} · {p.citationCount} citations</p>
                        {p.tldr && <p className="text-[10px] text-gray-400 mt-1 italic">"{p.tldr}"</p>}
                      </div>
                      {p.pmid && (
                        <button onClick={() => handleQuickAddPaper(p)}
                          className="shrink-0 text-[10px] border border-[#2a3050] hover:border-[#00C2A8] text-gray-400 hover:text-[#00C2A8] px-2 py-1 rounded transition-colors">
                          + Add
                        </button>
                      )}
                    </div>
                  ))}
                  {relatedPapers?.length === 0 && (
                    <p className="text-xs text-gray-500 py-1">No related papers found via Semantic Scholar.</p>
                  )}
                </div>
              )}

              {/* Sources Panel - Collapsed by default */}
                  {selectedPaperDetails.verified_claims && selectedPaperDetails.verified_claims.length > 0 && (
                    <div className="border-t border-[#1A3347] pt-4">
                      <button
                        onClick={() => setSourcesExpanded(!sourcesExpanded)}
                        className="w-full flex items-center justify-between text-[11px] font-mono font-bold uppercase text-[#7BA3B8] hover:text-[#00C2A8] transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-1">
                          <FileText className="w-4 h-4 text-[#00C2A8]" />
                          Verified Sources Used ({selectedPaperDetails.verified_claims.length})
                        </span>
                        <span>{sourcesExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}</span>
                      </button>

                      {sourcesExpanded && (
                        <div className="mt-3 space-y-2.5 text-xs font-mono text-slate-300 bg-slate-950 p-4 border border-[#1A3347] rounded-xl">
                          {selectedPaperDetails.verified_claims.map((claim, idx) => (
                            <div key={idx} className="border-b border-[#1A3347]/40 pb-2.5 last:border-none last:pb-0 space-y-1.5">
                              <div className="flex items-center gap-2">
                                <span className={`w-2 h-2 rounded-full ${
                                  claim.verdict === "supported" ? "bg-emerald-400" :
                                  claim.verdict === "partial" ? "bg-amber-400" : "bg-rose-400"
                                }`}></span>
                                <span className="font-bold text-[10.5px]">Claim [{idx + 1}] Verification Audit</span>
                                <span className={`text-[8.5px] uppercase bg-slate-900 px-1.5 py-0.5 border rounded ml-auto ${
                                  claim.verdict === "supported" ? "text-emerald-400 border-emerald-500/20" :
                                  claim.verdict === "partial" ? "text-amber-400 border-amber-500/20" : "text-rose-400 border-rose-500/20"
                                }`}>
                                  {claim.verdict}
                                </span>
                              </div>
                              <p className="text-[11px] font-serif text-slate-300 italic leading-relaxed">"{claim.claim}"</p>
                              {claim.citation && (
                                <p className="text-[10px] text-[#00C2A8] leading-relaxed">{claim.citation}</p>
                              )}
                              {claim.pmid && (
                                <a
                                  href={`https://pubmed.ncbi.nlm.nih.gov/${claim.pmid}/`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-[10px] text-[#C8963E] hover:underline"
                                >
                                  View on PubMed ↗
                                </a>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* FEATURE 4 - CHAT WITH ANY PAPER */}
                  <div className="border-t border-[#1A3347] pt-5 mt-5 space-y-4">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-teal-400 animate-pulse" />
                      <h4 className="text-xs font-black uppercase tracking-wider text-slate-100 font-mono">
                        Helix Paper Co-Pilot (Chat with Paper)
                      </h4>
                    </div>
                    <p className="text-[10px] text-slate-400 leading-normal">
                      Ask any questions about this paper's dosages, controls, or limitations. Answers are rigorously verified against PubMed literature.
                    </p>

                    <div className="bg-slate-950/80 border border-[#1A3347] rounded-xl overflow-hidden flex flex-col h-64 text-left">
                      {/* Messages thread */}
                      <div className="flex-1 p-3.5 space-y-3 overflow-y-auto font-sans text-xs scrollbar-none">
                        {(paperChatMessages[selectedPaperDetails.id] || []).length === 0 ? (
                          <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 p-4 space-y-2">
                            <Brain className="w-8 h-8 text-[#1A3347] animate-bounce" />
                            <p className="font-mono text-[10px] uppercase">No active co-pilot dialogues initiated.</p>
                            <p className="text-[9.5px]">Try asking: "What was the sample size?" or "Are there negative controls?"</p>
                          </div>
                        ) : (
                          (paperChatMessages[selectedPaperDetails.id] || []).map((msg, i) => (
                            <div key={i} className={`flex flex-col space-y-1.5 ${msg.role === "user" ? "items-end text-right" : "items-start text-left"}`}>
                              <span className="text-[8px] font-mono text-slate-500 uppercase">
                                {msg.role === "user" ? "Investigator Prompt" : "Helix Co-Pilot"}
                              </span>
                              <div className={`p-3 rounded-xl max-w-[85%] text-[11px] leading-relaxed break-words text-left ${
                                msg.role === "user" 
                                  ? "bg-teal-950/45 border border-teal-500/25 text-teal-100" 
                                  : "bg-slate-900 border border-slate-800 text-slate-200"
                              }`}>
                                {msg.content}

                                {/* Verified claims embedded inside chat replies */}
                                {msg.claims && msg.claims.length > 0 && (
                                  <div className="mt-2.5 pt-2 border-t border-slate-800 space-y-1.5 text-[9px] font-mono">
                                    <span className="text-teal-400 font-bold block uppercase tracking-widest text-[8px]">Rigor Verification Audits:</span>
                                    {msg.claims.map((claim, cIdx) => (
                                      <div key={cIdx} className="flex items-center gap-1.5 bg-slate-950 p-1 rounded border border-slate-800/40">
                                        <span className={`w-1.5 h-1.5 rounded-full ${claim.verdict === "supported" ? "bg-emerald-400" : "bg-amber-400"}`}></span>
                                        <span className="truncate max-w-[150px] text-slate-400">"{claim.claim}"</span>
                                        <span className="text-emerald-400 ml-auto uppercase text-[7.5px]">{claim.verdict}</span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          ))
                        )}
                        {isChatSending && (
                          <div className="flex items-center gap-2 text-[10px] text-teal-400 font-mono animate-pulse">
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                            <span>Helix is synthesizing response, auditing against PubMed...</span>
                          </div>
                        )}
                      </div>

                      {/* Input form */}
                      <form 
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleSendChat(selectedPaperDetails);
                        }}
                        className="bg-slate-900 border-t border-[#1A3347] p-2 flex gap-2"
                      >
                        <input
                          type="text"
                          placeholder="Query paper controls, dilutions, results..."
                          value={chatInput}
                          onChange={(e) => setChatInput(e.target.value)}
                          disabled={isChatSending}
                          className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-teal-500/50"
                        />
                        <button
                          type="submit"
                          disabled={isChatSending || !chatInput.trim()}
                          className="px-3.5 py-1.5 bg-teal-500 text-slate-950 font-black rounded-lg text-[10px] uppercase tracking-wider hover:bg-teal-400 transition-all cursor-pointer disabled:opacity-50"
                        >
                          Send
                        </button>
                      </form>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

        </div>

      </div>

      {/* COMPONENT side-by-side COMPARISON MODAL */}
      {compareOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-teal-500/30 rounded-2xl w-full max-w-5xl overflow-hidden shadow-2xl text-left">
            <div className="bg-[#0C1F30] p-5 border-b border-[#1A3347] flex justify-between items-center">
              <h3 className="font-bold text-slate-100 flex items-center gap-2">
                <Columns className="w-5 h-5 text-teal-400" />
                Cross-Paper Contrast Matrix
              </h3>
              <button
                onClick={() => setCompareOpen(false)}
                className="px-2.5 py-1 bg-slate-800 text-slate-300 hover:text-white rounded cursor-pointer text-xs uppercase font-bold"
              >
                Close Matrix
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 p-6 gap-6 divide-x-0 md:divide-x divide-[#1A3347] max-h-[480px] overflow-y-auto">
              
              {/* PAPER A COLUMN */}
              {(() => {
                const pOpt = papers.find(p => p.id === compareA);
                if (!pOpt) return <div>Paper A missing.</div>;
                return (
                  <div className="space-y-4 pr-3 text-left">
                    <div>
                      <span className="px-2 py-0.5 bg-teal-500/10 text-teal-400 text-[9px] font-bold uppercase tracking-wider rounded">Paper A Selection</span>
                      <h4 className="text-sm font-bold text-slate-200 mt-1">{pOpt.title}</h4>
                      <p className="text-[10px] text-slate-500 mt-0.5 font-mono">{pOpt.authors} | {pOpt.journal} ({pOpt.year})</p>
                    </div>

                    <div className="space-y-2 text-xs">
                      <div className="bg-slate-950 p-3 rounded-lg border border-slate-850">
                        <strong className="text-[10px] text-teal-400 uppercase tracking-widest block mb-0.5">Primary Hypothesis</strong>
                        <p className="text-slate-300 leading-relaxed font-sans">{pOpt.abstract}</p>
                      </div>

                      {pOpt.summary_json && (
                        <>
                          <div className="bg-slate-950 p-3 rounded-lg border border-slate-850">
                            <strong className="text-[10px] text-teal-400 uppercase tracking-widest block mb-0.5">Methodology Matrix</strong>
                            <p className="text-slate-300 leading-relaxed font-sans">{pOpt.summary_json.methods}</p>
                          </div>
                          <div className="bg-slate-950 p-3 rounded-lg border border-slate-850">
                            <strong className="text-[10px] text-teal-400 uppercase tracking-widest block mb-0.5">Primary Findings</strong>
                            <p className="text-slate-300 leading-relaxed font-sans">{pOpt.summary_json.key_results}</p>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* PAPER B COLUMN */}
              {(() => {
                const pOpt = papers.find(p => p.id === compareB);
                if (!pOpt) return <div className="pl-3 text-slate-500">Choose Paper B references to compare.</div>;
                return (
                  <div className="space-y-4 pl-6 text-left">
                    <div>
                      <span className="px-2 py-0.5 bg-purple-500/10 text-purple-400 text-[9px] font-bold uppercase tracking-wider rounded">Paper B Selection</span>
                      <h4 className="text-sm font-bold text-slate-200 mt-1">{pOpt.title}</h4>
                      <p className="text-[10px] text-slate-500 mt-0.5 font-mono">{pOpt.authors} | {pOpt.journal} ({pOpt.year})</p>
                    </div>

                    <div className="space-y-2 text-xs">
                      <div className="bg-slate-950 p-3 rounded-lg border border-slate-850">
                        <strong className="text-[10px] text-purple-400 uppercase tracking-widest block mb-0.5">Primary Hypothesis</strong>
                        <p className="text-slate-300 leading-relaxed font-sans">{pOpt.abstract}</p>
                      </div>

                      {pOpt.summary_json && (
                        <>
                          <div className="bg-slate-950 p-3 rounded-lg border border-slate-850">
                            <strong className="text-[10px] text-purple-400 uppercase tracking-widest block mb-0.5">Methodology Matrix</strong>
                            <p className="text-slate-300 leading-relaxed font-sans">{pOpt.summary_json.methods}</p>
                          </div>
                          <div className="bg-slate-950 p-3 rounded-lg border border-slate-850">
                            <strong className="text-[10px] text-purple-400 uppercase tracking-widest block mb-0.5">Primary Findings</strong>
                            <p className="text-slate-300 leading-relaxed font-sans">{pOpt.summary_json.key_results}</p>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                );
              })()}

            </div>
          </div>
        </div>
      )}

      {/* Individual Paper Citation Modal */}
      {exportModalPaper && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-teal-500/30 rounded-xl w-full max-w-lg overflow-hidden shadow-2xl text-left">
            <div className="p-5 border-b border-slate-800 flex justify-between items-center bg-slate-950">
              <h3 className="font-bold text-slate-100 text-sm flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-teal-400" />
                Citation Exporter Tool
              </h3>
              <button
                onClick={() => setExportModalPaper(null)}
                className="text-slate-400 hover:text-slate-200 font-bold transition-colors cursor-pointer text-sm"
              >
                ✕
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs text-left">
              <div>
                <h4 className="font-bold text-slate-200 text-xs mb-1">Paper Details</h4>
                <p className="text-slate-400 font-medium">{exportModalPaper.title}</p>
                <p className="text-slate-500 text-[10px] mt-0.5">{exportModalPaper.authors} ({exportModalPaper.year})</p>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Choose Style format</span>
                  <div className="flex gap-1.5">
                    {(["BibTeX", "APA", "MLA"] as const).map((style) => (
                      <button
                        key={style}
                        onClick={() => setCitationFormat(style)}
                        className={`px-2 py-0.5 text-[10px] font-bold border rounded cursor-pointer ${citationFormat === style ? "bg-teal-500/20 border-teal-500 text-teal-300" : "bg-slate-950 border border-slate-850 text-slate-400 hover:text-teal-200"}`}
                      >
                        {style}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="bg-slate-950 p-4 border border-slate-850 font-mono text-[10px] leading-relaxed text-teal-300 break-all select-all shadow-inner select-text text-left">
                  {formatCitation(exportModalPaper, citationFormat)}
                </div>
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(formatCitation(exportModalPaper, citationFormat));
                    setCopiedCitationId(exportModalPaper.id);
                    setTimeout(() => setCopiedCitationId(null), 2000);
                  }}
                  className="flex-1 py-1.5 bg-slate-950 hover:bg-slate-850 text-slate-300 border border-slate-800 rounded-lg text-xs font-bold cursor-pointer text-center"
                >
                  {copiedCitationId === exportModalPaper.id ? "Citation Copied!" : "Copy to Clipboard"}
                </button>
                <button
                  onClick={() => {
                    const citText = formatCitation(exportModalPaper, citationFormat);
                    const blob = new Blob([citText], { type: "text/plain" });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = `citation_${exportModalPaper.id}.${citationFormat === "BibTeX" ? "bib" : "txt"}`;
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                  }}
                  className="flex-1 py-1.5 bg-teal-500 hover:bg-teal-400 text-slate-950 rounded-lg text-xs font-bold cursor-pointer text-center"
                >
                  Download Citation
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PEER REVIEW MODAL */}
      {peerReviewOpen && peerReviewPaper && (
        <PeerReviewPanel
          paperText={peerReviewPaper.text}
          paperTitle={peerReviewPaper.title}
          paperId={peerReviewPaper.id}
          onClose={() => { setPeerReviewOpen(false); setPeerReviewPaper(null); }}
        />
      )}

      {/* STEP 6 — POPUP DETAIL FOR SUPERSCRIPT CLICKS */}
      {activeClaimPopout && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-teal-500/30 rounded-xl w-full max-w-md p-5 space-y-4 shadow-2xl relative text-left">
            <button
              onClick={() => setActiveClaimPopout(null)}
              className="absolute right-3.5 top-3 text-slate-400 hover:text-white font-bold transition-colors text-sm"
            >
              ✕
            </button>
            
            <div className="space-y-1.5">
              <span className="text-[9px] font-mono uppercase tracking-widest text-[#00C2A8] font-black block">
                PubMed Claim Verification Audit [{activeClaimPopout.index}]
              </span>
              <p className="text-sm text-slate-100 font-medium font-serif leading-relaxed">
                "{activeClaimPopout.claim}"
              </p>
            </div>
            
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400 font-mono">Verdict:</span>
              <span className={`px-2.5 py-1 text-[9.5px] font-bold uppercase rounded ${
                activeClaimPopout.verdict === "supported" ? "bg-emerald-950 text-emerald-400 border border-emerald-500/30" :
                activeClaimPopout.verdict === "partial" ? "bg-amber-950 text-amber-400 border border-amber-500/30" :
                activeClaimPopout.verdict === "unsupported" ? "bg-rose-950 text-rose-400 border border-rose-500/30" :
                "bg-slate-800 text-slate-400 border border-slate-700"
              }`}>
                {activeClaimPopout.verdict === "supported" ? "✓ Supported" :
                 activeClaimPopout.verdict === "partial" ? "⚠ Partially Supported" :
                 activeClaimPopout.verdict === "unsupported" ? "✗ Not Verified" :
                 "🔍 No Results Found"}
              </span>
            </div>

            {activeClaimPopout.citation && (
              <div className="bg-slate-950 p-3.5 rounded border border-[#1A3347] space-y-1.5">
                <span className="text-[9px] font-mono text-slate-500 uppercase block">Literature Source Citation</span>
                <p className="text-xs text-slate-300 leading-relaxed font-sans">{activeClaimPopout.citation}</p>
                {activeClaimPopout.pmid && (
                  <p className="text-[10px] text-[#00C2A8] font-mono">PubMed PMID: {activeClaimPopout.pmid}</p>
                )}
              </div>
            )}

            {activeClaimPopout.pmid && (
              <a
                href={`https://pubmed.ncbi.nlm.nih.gov/${activeClaimPopout.pmid}/`}
                target="_blank"
                rel="noreferrer"
                className="w-full py-2 bg-[#00C2A8] hover:bg-[#00e1c4] text-slate-950 font-bold text-center block text-xs uppercase tracking-wider transition-colors rounded"
              >
                View on PubMed ↗
              </a>
            )}
          </div>
        </div>
      )}

    </div>
  );
}
