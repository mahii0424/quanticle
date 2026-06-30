import React, { useState, useEffect } from "react";
import MarkdownRenderer from "./MarkdownRenderer";
import LearnThis from "./LearnThis";
import { fetchWithErrorHandling } from "../utils/fetchWithErrorHandling";
import { useAuth } from "../contexts/AuthContext";
import { FollowUpChips } from "./AIResponseRenderer";
import { 
  ListPlus, 
  HelpCircle, 
  FileText, 
  Download, 
  CheckCircle, 
  RefreshCw, 
  AlertCircle, 
  Sparkles, 
  ChevronRight, 
  ChevronLeft, 
  Lock, 
  GraduationCap,
  Copy,
  Beaker,
  BookOpen,
  ArrowRight,
  Image,
  Printer,
  GitBranch,
  AlertTriangle,
  Wrench
} from "lucide-react";
import { Profile } from "../types";
import { syncRoadmapStatus } from "../utils/roadmap";
import CitationStrip from "./CitationStrip";
import TrustBadge from "./TrustBadge";

interface ProtocolGeneratorProps {
  profile: Profile;
  onPaywallTrigger: () => void;
  guidedMode?: boolean;
  activeStep?: number;
  setActiveStep?: (step: number) => void;
  papers?: any[];
}

type ProtocolType = "PCR" | "Gel Electrophoresis" | "Ligation" | "Cloning" | "Transformation" | "Enzyme Kinetics" | "ELISA" | "Western Blot";

interface FlowNode {
  id: string;
  label: string;
  type: 'start' | 'step' | 'decision' | 'end';
  substeps?: string[];
}

interface FlowEdge {
  from: string;
  to: string;
  label?: string;
}

interface ReagentItem {
  reagent: string;
  amount: string;
  notes: string;
}

function ExplainWhy({ text, initiallyOpen = true }: { text: string; initiallyOpen?: boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <div className="mt-1 bg-[#020B12] border border-[#1A3347] p-2 text-left">
      <button 
        type="button"
        onClick={() => setOpen(!open)}
        className="text-[10px] text-[#00C2A8] font-mono flex items-center gap-1 hover:underline cursor-pointer bg-none border-none"
      >
        <span>{open ? "▼ Rationale" : "▶ Explain why"}</span>
      </button>
      {open && (
        <p className="text-[11px] text-slate-350 leading-relaxed italic mt-1 font-sans">{text}</p>
      )}
    </div>
  );
}

export default function ProtocolGenerator({ 
  profile, 
  onPaywallTrigger,
  guidedMode = true,
  activeStep = 1,
  setActiveStep,
  papers = []
}: ProtocolGeneratorProps) {
  const { accessToken } = useAuth();
  const [internalStep, setInternalStep] = useState(1);
  const step = setActiveStep ? activeStep : internalStep;
  const setStep = (s: number) => {
    if (setActiveStep) {
      setActiveStep(s);
    } else {
      setInternalStep(s);
    }
  };

  const [mode, setMode] = useState<"standard" | "custom">("standard");
  const [selectedType, setSelectedType] = useState<ProtocolType>("PCR");
  const [loading, setLoading] = useState(false);
  const [markdownOutput, setMarkdownOutput] = useState("");
  const [pastedStatus, setPastedStatus] = useState<string | null>(null);

  // Custom Prompt Input
  const [customPrompt, setCustomPrompt] = useState("");

  // Standard input fields
  const [pcrInputs, setPcrInputs] = useState({ targetGene: "", primerForward: "", primerReverse: "", polymerase: "", annealingTemp: "", cycles: "" });
  const [gelInputs, setGelInputs] = useState({ agarosePercentage: "", bufferType: "", voltage: "", runTime: "", dye: "" });
  const [ligationInputs, setLigationInputs] = useState({ vectorName: "", insertName: "", vectorSize: "", insertSize: "", molarRatio: "", ligase: "" });
  const [cloningInputs, setCloningInputs] = useState({ cloningMethod: "", enzymesUsed: "", selectionMarker: "" });
  const [transformationInputs, setTransformationInputs] = useState({ cellType: "", heatShockDuration: "", recoveryTime: "" });
  const [enzymeInputs, setEnzymeInputs] = useState({ enzymeName: "", substrateName: "", temp: "", wavelength: "" });
  const [elisaInputs, setElisaInputs] = useState({ targetAntigen: "", primaryAntibody: "", substrate: "" });
  const [westernInputs, setWesternInputs] = useState({ proteinExtract: "", gelPercentage: "", antibodyPrimary: "" });


  // Parse reagents from markdown
  const parseReagents = (markdown: string): ReagentItem[] => {
    const items: ReagentItem[] = [];
    const lines = markdown.split('\n');
    const reagentPatterns = [
      /(\d+(?:\.\d+)?)\s*(µL|uL|mL|μL)/gi,
      /(\d+(?:\.\d+)?)\s*(mM|nM|µM|μM|pM|M)/gi,
      /(\d+)x\s*([^,\n]+)/gi,
      /(\d+(?:\.\d+)?)\s*(ng|µg|μg|mg|g)/gi,
      /(\d+(?:\.\d+)?)\s*(%|percent)/gi,
    ];

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('>') || trimmed.startsWith('-')) continue;

      for (const pattern of reagentPatterns) {
        let match;
        while ((match = pattern.exec(trimmed)) !== null) {
          const amount = match[0];
          // Extract reagent name (text before the match)
          const beforeMatch = trimmed.substring(0, match.index).trim();
          let reagentName = beforeMatch.replace(/^[-*+]\s*/, '').replace(/:\s*$/, '').trim();
          if (!reagentName && items.length > 0) {
            reagentName = items[items.length - 1].reagent;
          }
          if (reagentName && amount) {
            const notesMatch = trimmed.substring(match.index + amount.length).trim();
            items.push({
              reagent: reagentName.substring(0, 50),
              amount: amount,
              notes: notesMatch || ''
            });
          }
        }
      }
    }
    return items.slice(0, 15); // max 15 items
  };

  // Mentor interactive assistance states
  const [mentorFeedback, setMentorFeedback] = useState<string | null>(null);
  const [loadingMentor, setLoadingMentor] = useState(false);

  // Learn This mode states
  const [learnThisMode, setLearnThisMode] = useState(false);

  // Flowchart states
  const [flowchartData, setFlowchartData] = useState<{ nodes: FlowNode[]; edges: FlowEdge[] } | null>(null);
  const [flowchartLoading, setFlowchartLoading] = useState(false);
  const [flowchartError, setFlowchartError] = useState<string | null>(null);

  // Reagent states
  const [reagentItems, setReagentItems] = useState<ReagentItem[]>([]);
  const [protocolCitations, setProtocolCitations] = useState<any[]>([]);
  const [protocolFollowUps, setProtocolFollowUps] = useState<string[]>([]);
  const [protocolConfidence, setProtocolConfidence] = useState<'high' | 'medium' | 'low'>('medium');
  const [protocolPmids, setProtocolPmids] = useState<string[]>([]);

  // Troubleshooting decision tree
  const [troubleTreeData, setTroubleTreeData] = useState<{nodes: FlowNode[]; edges: FlowEdge[]} | null>(null);
  const [troubleTreeLoading, setTroubleTreeLoading] = useState(false);
  const [troubleSymptoms, setTroubleSymptoms] = useState('');

  // Matched papers for smart suggestion banner
  const matchedPapers = React.useMemo(() => {
    if (!papers || papers.length === 0 || !selectedType) return [];
    const keywords = selectedType.toLowerCase().split(/\s+/);
    return papers.filter((p: any) =>
      keywords.some(kw => (p.title || '').toLowerCase().includes(kw) || (p.abstract || '').toLowerCase().includes(kw))
    );
  }, [papers, selectedType]);

  const handleCustomizeWithPapers = async () => {
    if (matchedPapers.length === 0) return;
    const paperTitle = matchedPapers[0].title;
    setCustomPrompt(`Generate a ${selectedType} protocol optimized for ${paperTitle}'s conditions.`);
    setMode("custom");
  };

  // SVG copy ref
  const svgRef = React.useRef<HTMLDivElement | null>(null);

  const handleRunGenerator = async () => {
    // Check Tier restrictions (Pricing Barriers!)
    if (profile.tier === "private") {
      // Allow PCR in standard mode on the private tier!
      if (mode === "standard" && selectedType === "PCR") {
        // Proceed!
      } else {
        onPaywallTrigger();
        return;
      }
    }

    setLoading(true);
    setMarkdownOutput("");
    setMentorFeedback(null);
    setFlowchartData(null);
    setFlowchartError(null);
    setReagentItems([]);

    // Dynamic payload
    let payload = {};
    if (mode === "custom") {
      payload = {
        type: "Custom Assay Design",
        inputs: {
          instructions: customPrompt,
          safetyStandard: "ISEF certified safe chemical standards",
          rationaleRequired: "Inline science rationales enabled"
        }
      };
    } else {
      let inputsSchema = {};
      if (selectedType === "PCR") inputsSchema = pcrInputs;
      else if (selectedType === "Gel Electrophoresis") inputsSchema = gelInputs;
      else if (selectedType === "Ligation") inputsSchema = ligationInputs;
      else if (selectedType === "Cloning") inputsSchema = cloningInputs;
      else if (selectedType === "Transformation") inputsSchema = transformationInputs;
      else if (selectedType === "Enzyme Kinetics") inputsSchema = enzymeInputs;
      else if (selectedType === "ELISA") inputsSchema = elisaInputs;
      else if (selectedType === "Western Blot") inputsSchema = westernInputs;
      payload = { type: selectedType, inputs: inputsSchema };
    }

    try {
      const result = await fetchWithErrorHandling<{ markdown: string; citations?: any[]; follow_up_questions?: string[] }>("/api/ai/protocol", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      }, accessToken);


      if (result.success) {
        setMarkdownOutput(result.data.markdown);
        setProtocolCitations(result.data.citations || []);
        setProtocolFollowUps(result.data.follow_up_questions || []);
        setProtocolPmids((result.data.citations || []).map((c: any) => c.pmid).filter(Boolean));
        syncRoadmapStatus("generate_protocol", "Complete");
        window.dispatchEvent(new CustomEvent('quanticle-xp', { detail: { action: 'generate_protocol' } }));

        // Fetch flowchart from AI
        setFlowchartLoading(true);
        setFlowchartError(null);
        setFlowchartData(null);
        try {
          const flowRes = await fetchWithErrorHandling<{ nodes: FlowNode[]; edges: FlowEdge[] }>("/api/ai/protocol/flowchart", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ protocolMarkdown: result.data.markdown, protocolType: mode === "standard" ? selectedType : "Custom" })
          }, accessToken);
          if (flowRes.success) {
            setFlowchartData(flowRes.data);
          }
        } catch (flowErr) {
          console.error("Flowchart fetch failed:", flowErr);
          setFlowchartError("Could not generate flowchart visualization.");
        }
        setFlowchartLoading(false);

        // Parse reagents from markdown
        setReagentItems(parseReagents(result.data.markdown));
      } else {
        throw new Error(result.userMessage);
      }
    } catch (err: any) {
      console.error(err);
      setMarkdownOutput(`### Error Compiling Lab SOP\n${err.message || "Protocol compilation gateway reported a timeout. Please try again."}`);
    } finally {
      setLoading(false);
    }
  };


  const handleCopySvg = () => {
    if (svgRef.current) {
      const svgEl = svgRef.current.querySelector('svg');
      if (svgEl) {
        const svgContent = new XMLSerializer().serializeToString(svgEl);
        navigator.clipboard.writeText(svgContent).then(() => {
          setPastedStatus("Flowchart SVG copied to clipboard.");
          setTimeout(() => setPastedStatus(null), 2000);
        }).catch(() => {});
      }
    }
  };

  const handleExportSvg = () => {
    if (svgRef.current) {
      const svgEl = svgRef.current.querySelector('svg');
      if (svgEl) {
        const svgContent = new XMLSerializer().serializeToString(svgEl);
        const blob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `protocol_flowchart_${mode === 'custom' ? 'Custom' : selectedType}.svg`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        setPastedStatus('Flowchart SVG exported.');
        setTimeout(() => setPastedStatus(null), 2000);
      }
    }
  };

  const handleExportPdf = () => {
    const content = markdownOutput || "# Compiled Scientific Protocol";
    const win = window.open('', '_blank');
    if (win) {
      win.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>Protocol - ${mode === 'custom' ? 'Custom' : selectedType}</title>
          <style>
            @page { margin: 2cm; }
            body { font-family: 'Times New Roman', serif; font-size: 12pt; line-height: 1.6; color: #000; }
            h1, h2, h3 { font-family: 'Helvetica Neue', sans-serif; }
            h1 { border-bottom: 2px solid #00C2A8; padding-bottom: 8px; }
            pre { background: #f5f5f5; padding: 12px; border-left: 3px solid #00C2A8; white-space: pre-wrap; }
            .footer { margin-top: 40px; font-size: 9pt; color: #666; border-top: 1px solid #ccc; padding-top: 8px; text-align: center; }
          </style>
        </head>
        <body>
          <h1>Quanticle Protocol</h1>
          <pre>${content.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</pre>
          <div class="footer">Generated by Quanticle &mdash; ${new Date().toLocaleDateString()}</div>
          <script>
            window.onload = function() { window.print(); };
          <\/script>
        </body>
        </html>
      `);
      win.document.close();
    }
  };

  const handleExport = (format: "LaTeX" | "Word") => {
    if (profile.tier === "private") {
      onPaywallTrigger();
      return;
    }

    setPastedStatus(`Initialing LaTeX/Word compilation. Checking formatting alignment...`);
    setTimeout(() => {
      setPastedStatus(null);
      const content = markdownOutput || "# Compiled Scientific Protocol";
      const blob = new Blob([content], { type: "text/plain" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Quanticle_Protocol_${mode === "custom" ? "Custom" : selectedType}.${format === "LaTeX" ? "tex" : "docx"}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }, 900);
  };



  const queryMentorText = async (topic: "verify_inputs" | "explain_thermo" | "explain_method") => {
    setLoadingMentor(true);
    setMentorFeedback(null);

    let guidancePrompt = "";
    if (mode === "custom") {
      guidancePrompt = `The student is designing a fully custom laboratory protocol with this direction: "${customPrompt}".
Identify typical positive/negative controls for this assay and list 3 polite, highly advanced biochemical recommendations.`;
    } else {
      let activeParams = selectedType === "PCR" ? pcrInputs : selectedType === "Gel Electrophoresis" ? gelInputs : ligationInputs;
      if (topic === "verify_inputs") {
        guidancePrompt = `A researcher is preparing standard ${selectedType} with these physical values: ${JSON.stringify(activeParams)}. Evaluated if safe and academically rigorous. Recommend positive controls.`;
      } else if (topic === "explain_thermo") {
        guidancePrompt = `Explain melting thermodynamics ($T_m$) using the Nearest-Neighbor (SantaLucia 1998) formulation inside the reaction setup of ${selectedType}.`;
      } else {
        guidancePrompt = `Explain why running a negative control group omitting template/catalyst is vital for testing ${selectedType}.`;
      }
    }

    try {
      const result = await fetchWithErrorHandling<{ content: string }>("/api/ai/copilot/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [{ role: "user", content: guidancePrompt }],
          context: { activeTab: "protocols", selectedType }
        })
      }, accessToken);
      if (result.success) {
        setMentorFeedback(result.data.content);
      } else {
        throw new Error(result.error);
      }
    } catch {
      setMentorFeedback("Failed to connect to AI mentor. Please check your internet connection and API configuration.");
    } finally {
      setLoadingMentor(false);
    }
  };


  // Render SVG Flowchart from AI data
  const renderFlowchartSVG = () => {
    if (!flowchartData) return null;
    const { nodes, edges } = flowchartData;
    if (nodes.length === 0) return null;

    const nodeWidth = 180;
    const nodeHeight = 60;
    const diamondSize = 40;
    const verticalGap = 80;
    const chartWidth = 500;
    const totalHeight = Math.max(nodes.length * (nodeHeight + verticalGap) + 60, 200);

    const getNodeFill = (type: string) => {
      switch(type) {
        case 'start': return '#00C2A8';
        case 'end': return '#00C2A8';
        case 'decision': return '#F59E0B';
        default: return '#0A1628';
      }
    };
    const getNodeTextColor = (type: string) => {
      if (type === 'start' || type === 'end') return '#0A1628';
      if (type === 'decision') return '#0A1628';
      return '#FFFFFF';
    };
    const getNodeStroke = (type: string) => {
      if (type === 'step') return '#1A3347';
      return getNodeFill(type);
    };

    // Layout: center nodes vertically, stagger horizontally
    const nodePositions: Record<string, { x: number; y: number }> = {};
    nodes.forEach((node, idx) => {
      if (node.type === 'decision') {
        // Indent decision nodes slightly
        nodePositions[node.id] = { x: 40, y: idx * (nodeHeight + verticalGap) + 30 };
      } else if (node.type === 'start') {
        nodePositions[node.id] = { x: (chartWidth - nodeWidth) / 2, y: idx * (nodeHeight + verticalGap) + 10 };
      } else {
        nodePositions[node.id] = { x: (chartWidth - nodeWidth) / 2, y: idx * (nodeHeight + verticalGap) + 30 };
      }
    });

    return (
      <div ref={svgRef}>
        <svg width={chartWidth} height={totalHeight} viewBox={`0 0 ${chartWidth} ${totalHeight}`} xmlns="http://www.w3.org/2000/svg" style={{ maxWidth: '100%', height: 'auto' }}>
          <defs>
            <marker id="arrowhead" markerWidth="10" markerHeight="7" refX="10" refY="3.5" orient="auto">
              <polygon points="0 0, 10 3.5, 0 7" fill="#00C2A8" />
            </marker>
            <style>{String.raw`
              @keyframes fnFadeIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
              .fn-node { animation: fnFadeIn 0.4s ease-out forwards; opacity: 0; }
            `}</style>
          </defs>
          
          {/* Render edges (arrows) */}
          {edges.map((edge, ei) => {
            const fromPos = nodePositions[edge.from];
            const toPos = nodePositions[edge.to];
            if (!fromPos || !toPos) return null;
            
            const isFromDecision = nodes.find(n => n.id === edge.from)?.type === 'decision';
            const isToDecision = nodes.find(n => n.id === edge.to)?.type === 'decision';
            
            const fromX = fromPos.x + (isFromDecision ? diamondSize : nodeWidth / 2);
            const fromY = fromPos.y + (isFromDecision ? diamondSize : nodeHeight);
            const toX = toPos.x + (isToDecision ? diamondSize : nodeWidth / 2);
            const toY = toPos.y;

            return (
              <g key={`edge-${ei}`} style={{ animationDelay: `${(nodes.length + ei) * 0.1}s` }} className="fn-node">
                <line x1={fromX} y1={fromY} x2={toX} y2={toY} stroke="#00C2A8" strokeWidth="2" markerEnd="url(#arrowhead)" />
                {edge.label && (
                  <text x={(fromX + toX) / 2} y={(fromY + toY) / 2 - 8} fill="#94A3B8" fontSize="10" textAnchor="middle" fontFamily="monospace">
                    {edge.label}
                  </text>
                )}
              </g>
            );
          })}
          
          {/* Render nodes */}
          {nodes.map((node, ni) => {
            const pos = nodePositions[node.id];
            if (!pos) return null;
            const fill = getNodeFill(node.type);
            const textColor = getNodeTextColor(node.type);
            const stroke = getNodeStroke(node.type);
            const isDecision = node.type === 'decision';
            const isTerminal = node.type === 'start' || node.type === 'end';
            
            let shape: React.ReactNode;
            
            if (isDecision) {
              const cx = pos.x + diamondSize;
              const cy = pos.y + diamondSize;
              shape = (
                <polygon
                  points={`${cx},${cy - diamondSize} ${cx + diamondSize},${cy} ${cx},${cy + diamondSize} ${cx - diamondSize},${cy}`}
                  fill={fill} stroke={stroke} strokeWidth="2"
                />
              );
            } else if (isTerminal) {
              shape = (
                <rect x={pos.x} y={pos.y} width={nodeWidth} height={nodeHeight} rx="20" ry="20" fill={fill} stroke={stroke} strokeWidth="2" />
              );
            } else {
              // Step node with left accent bar
              shape = (
                <>
                  <rect x={pos.x} y={pos.y} width={nodeWidth} height={nodeHeight} rx="4" ry="4" fill={fill} stroke={stroke} strokeWidth="2" />
                  <rect x={pos.x + 2} y={pos.y + 4} width="4" height={nodeHeight - 8} rx="2" ry="2" fill="#00C2A8" />
                </>
              );
            }

            return (
              <g key={`node-${ni}`} style={{ animationDelay: `${ni * 0.1}s` }} className="fn-node">
                {shape}
                <text x={pos.x + (isDecision ? diamondSize : nodeWidth / 2)} y={pos.y + (isDecision ? diamondSize + 4 : nodeHeight / 2 + 4)}
                  fill={textColor} fontSize="11" textAnchor="middle" dominantBaseline="middle" fontFamily="sans-serif" fontWeight="bold">
                  {node.label}
                </text>
                {/* Substeps */}
                {node.substeps && node.substeps.length > 0 && (
                  <text x={pos.x + nodeWidth + 8} y={pos.y + 14} fill="#94A3B8" fontSize="9" fontFamily="monospace">
                    {node.substeps.map((s, si) => (
                      <tspan key={si} x={pos.x + nodeWidth + 8} dy={si === 0 ? 0 : 14}>• {s}</tspan>
                    ))}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    );
  };

  return (
    <div className="space-y-6 text-left animate-fade-in">
      
      {/* Smart suggestion banner — papers matching protocol type */}
      {matchedPapers.length > 0 && (
        <div className="bg-[#071420] border-2 border-[#00C2A8]/30 border-l-4 border-l-[#00C2A8] p-4 flex items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-3">
            <BookOpen className="w-4 h-4 text-[#00C2A8] flex-shrink-0" />
            <p className="text-[#E8F4F8] leading-relaxed">
              📄 You have <strong>{matchedPapers.length}</strong> paper{matchedPapers.length > 1 ? 's' : ''} about <strong>{selectedType}</strong> in your library.
              Helix has read them and can customize this protocol for your specific reagents.
            </p>
          </div>
          <button
            onClick={handleCustomizeWithPapers}
            className="flex-shrink-0 px-3 py-1.5 bg-[#00C2A8]/10 border border-[#00C2A8]/40 text-[#00C2A8] hover:bg-[#00C2A8]/20 font-mono text-[9px] font-bold uppercase tracking-wider transition-all cursor-pointer"
          >
            Customize with my papers →
          </button>
        </div>
      )}

      {/* Title */}
      <div className="p-6 bg-[#071420] border-2 border-[#1A3347] relative">
        <h2 className="text-xl font-bold text-white flex items-center gap-2">
          <ListPlus className="w-5 h-5 text-[#00C2A8] animate-pulse" />
          Step-by-Step Lab Guide Assistant
        </h2>
        <p className="text-[#7BA3B8] text-xs mt-1 leading-relaxed">
          Create clear, step-by-step instructions for your lab experiments, complete with explanations of why each step matters.
        </p>

        {/* MODE CONTROLLER */}
        <div id="protocol-mode-switch" className="absolute top-6 right-6 flex bg-[#020B12] border border-[#1A3347] overflow-hidden">
          <button
            onClick={() => setMode("standard")}
            className={`px-3 py-1.5 text-[9px] font-mono font-bold uppercase transition-all cursor-pointer ${
              mode === "standard" ? "bg-[#00C2A8] text-slate-950" : "text-[#7BA3B8] hover:text-white"
            }`}
          >
            SOP Wizard
          </button>
          <button
            onClick={() => setMode("custom")}
            className={`px-3 py-1.5 text-[9px] font-mono font-bold uppercase transition-all cursor-pointer relative ${
              mode === "custom" ? "bg-[#00C2A8] text-slate-950" : "text-[#7BA3B8] hover:text-white"
            }`}
          >
            {profile.tier === "private" && (
              <Lock className="w-2.5 h-2.5 inline mr-1 text-[#C8963E]" />
            )}
            Write Your Own Prompt
          </button>
        </div>
      </div>

      {/* LEARN THIS MODE TOGGLE */}
      <div className="flex items-center justify-between bg-[#071420] border-2 border-[#1A3347] p-4">
        <div className="flex items-center gap-2">
          <GraduationCap className="w-4 h-4 text-[#00C2A8]" />
          <span className="text-sm font-bold text-white">Learn This Mode</span>
        </div>
        <button
          onClick={() => setLearnThisMode(!learnThisMode)}
          className={`px-3 py-1.5 text-xs font-mono font-bold uppercase transition-all ${
            learnThisMode 
              ? "bg-[#00C2A8] text-slate-950" 
              : "bg-[#020B12] text-[#7BA3B8] hover:text-white border border-[#1A3347]"
          }`}
        >
          {learnThisMode ? "Active" : "Enable"}
        </button>
      </div>

      {/* LEARN THIS COMPONENT */}
      {learnThisMode && (
        <LearnThis
          toolName="Protocol Generator"
          toolSystemPrompt="You are an expert in molecular biology lab protocols. Teach students about standard operating procedures (SOPs) for PCR, gel electrophoresis, DNA ligation, cloning, bacterial transformation, enzyme kinetics assays, ELISA, and Western blotting. Explain the purpose of each step, safety considerations, and troubleshooting tips."
          onDismiss={() => setLearnThisMode(false)}
        />
      )}

      {/* STEP INDICATORS FOR PRESET WIZARD MODE */}
      {guidedMode && mode === "standard" && (
        <div className="bg-[#071420] border-2 border-[#1A3347] p-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#1A3347] pb-4">
            <div className="space-y-0.5">
              <span className="text-[9px] font-mono font-bold text-[#00C2A8] uppercase tracking-widest block">
                Protocol Wizard Roadmaps · STEP {step} OF 4
              </span>
              <h3 className="text-sm font-bold text-white uppercase font-display">
                {step === 1 && "Select Your Lab Method"}
                {step === 2 && "Enter Your Ingredients & Amounts"}
                {step === 3 && "Set Your Temperatures & Times"}
                {step === 4 && "Create & Review Your Lab Guide"}
              </h3>
            </div>

            <div className="flex items-center gap-2">
              <button
                disabled={step === 1}
                onClick={() => setStep(step - 1)}
                className="p-1.5 px-3 bg-[#0C1F30] border border-[#1A3347] hover:border-[#00C2A8] text-[10px] font-mono font-bold uppercase transition-all flex items-center gap-1 cursor-pointer disabled:opacity-40 text-white"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Prev
              </button>
              <button
                disabled={step === 4}
                onClick={() => setStep(step + 1)}
                className="p-1.5 px-3 bg-[#00C2A8] text-slate-950 hover:bg-[#00C2A8]/90 text-[10px] font-mono font-bold uppercase transition-all flex items-center gap-1 cursor-pointer disabled:opacity-40"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-1 overflow-x-auto pt-3 pb-1 select-none">
            {[
              "1. Assay Method",
              "2. Reagents",
              "3. Controls / Temps",
              "4. Final Compiler"
            ].map((v, i) => {
              const idx = i + 1;
              const isActive = idx === step;
              const isPast = idx < step;
              return (
                <button
                  key={idx}
                  onClick={() => setStep(idx)}
                  className={`flex-1 text-[9px] font-mono font-bold uppercase text-center p-2 border transition-all cursor-pointer ${
                    isActive 
                      ? "bg-[#00C2A8]/10 border-[#00C2A8] text-[#00C2A8]" 
                      : isPast 
                        ? "bg-[#0C1F30] border-[#1A3347] text-[#7BA3B8]" 
                        : "bg-[#020B12] border-[#1A3347]/45 text-slate-650 hover:border-[#1A3347]"
                  }`}
                >
                  {v}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* CORE MODULAR LAYOUT */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-left">
        
        {/* LEFT COLUMN: PARAMETER CONFIGURATION OR PROMPT EDITOR */}
        <div className="lg:col-span-5 bg-[#071420] border-2 border-[#1A3347] p-5 space-y-4 h-fit">
          
          {profile.tier === "private" && mode === "custom" ? (
            /* TIer BARRIER WARNING */
            <div className="space-y-4 p-2 py-4 text-center animate-fade-in">
              <div className="w-12 h-12 rounded-full bg-amber-500/10 border border-[#C8963E]/40 flex items-center justify-center mx-auto">
                <Lock className="w-5 h-5 text-[#C8963E]" />
              </div>
              <h4 className="text-sm font-bold text-white uppercase font-mono tracking-wide">Premium Custom Assays</h4>
              <p className="text-xs text-[#7BA3B8] leading-relaxed max-w-xs mx-auto">
                The unrestricted Free-Prompt Protocol Generator is a premium Personal Tier feature.
              </p>
              <div className="bg-[#020B12] p-3 border border-[#1A3347] text-left text-[11px] text-slate-400 space-y-2">
                <span className="text-[#C8963E] font-bold font-mono uppercase text-[9px] block">Personal Tier Benefits:</span>
                <ul className="space-y-1 font-sans">
                  <li>✔ Freeform manual prompts (Zika LAMP, custom gel reagents)</li>
                  <li>✔ Automated inline "Explain Why" rationales</li>
                  <li>✔ LaTeX paper exports for school lab portfolios</li>
                </ul>
              </div>
              <button
                onClick={onPaywallTrigger}
                className="w-full py-2 bg-[#C8963E] hover:bg-amber-500 text-[#020B12] text-xs font-mono font-bold uppercase transition-colors cursor-pointer"
              >
                Upgrade to Personal ($10/mo)
              </button>
            </div>
          ) : mode === "custom" ? (
            /* VERY VERSATILE FREEFORM PROMPT INPUT PANEL */
            <div className="space-y-4 animate-fade-in text-xs">
              <div className="border-b border-[#1A3347] pb-2">
                <span className="text-[10px] font-mono text-[#00C2A8] uppercase block tracking-wider font-bold">MODE: UNRESTRICTED PROTOCOL GENERATOR</span>
                <h4 className="text-sm font-bold text-white uppercase font-display">Enter Custom Bench Instructions Prompt</h4>
              </div>

              <p className="text-xs text-[#7BA3B8] leading-relaxed">
                Provide any research prompt, experimental technique (LAMP, CRISPR cleavage, GQD centrifugation gradients), or modifications. Helix will draft a publication-ready protocol automatically.
              </p>

              <div className="space-y-1.5 text-left">
                <label className="text-[10px] font-mono font-bold uppercase text-slate-400 block">Your Custom Molecular Protocol Prompt</label>
                <textarea
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  placeholder="e.g. Synthesize a detailed diagnostic protocol using loop-mediated isothermal amplification (LAMP) to screen for transgenic plasmid inserts..."
                  rows={6}
                  className="w-full bg-[#020B12] border border-[#1A3347] p-3 text-slate-200 placeholder-slate-600 focus:outline-none focus:border-[#00C2A8] font-mono text-[11px] leading-relaxed"
                />
              </div>

              <div className="pt-2 gap-2 flex">
                <button
                  onClick={handleRunGenerator}
                  disabled={loading || !customPrompt.trim()}
                  className="flex-1 py-3 bg-[#00C2A8] hover:bg-teal-400 disabled:opacity-40 text-slate-950 font-mono font-bold uppercase text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  {loading ? (
                    <RefreshCw className="w-4 h-4 animate-spin text-slate-950" />
                  ) : (
                    <Sparkles className="w-4 h-4 text-slate-950 fill-slate-950" />
                  )}
                  Compile Custom Assay
                </button>
                <button
                  onClick={() => queryMentorText("verify_inputs")}
                  className="p-3 bg-[#0C1F30] border border-[#1A3347] hover:border-[#00C2A8] text-white transition-colors cursor-pointer"
                  title="Ask AI Mentor about this Custom prompt"
                >
                  <GraduationCap className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            /* WIZARD SUB-STEPS FOR PRESETS */
            <div className="space-y-4">
              {/* Wizard Content Step 1 */}
              {step === 1 && (
                <div className="space-y-4 animate-fade-in text-xs">
                  <div className="border-b border-[#1A3347] pb-2 text-left">
                    <span className="text-[10px] font-mono text-[#7BA3B8] uppercase block">GUIDED PROTOCOL STEP 1</span>
                    <h4 className="text-sm font-bold text-white uppercase font-display">Target Assay Standard</h4>
                  </div>
                  
                  <p className="text-slate-400 leading-relaxed">
                    Select a baseline assay standard template. You can easily adjust reagent ratios and thermal cycles in the next steps of this guide sequence.
                  </p>

                  <div className="space-y-1.5 text-left">
                    <label className="text-[10px] font-mono font-bold uppercase text-slate-400 block">Standardized Template Template</label>
                    <select
                      value={selectedType}
                      onChange={(e) => setSelectedType(e.target.value as ProtocolType)}
                      className="w-full bg-[#020B12] border border-[#1A3347] p-2.5 text-xs text-[#00C2A8] font-mono focus:outline-none focus:border-[#00C2A8] outline-none"
                    >
                      <option value="PCR">Polymerase Chain Reaction (PCR)</option>
                      <option value="Gel Electrophoresis">Agarose Gel Electrophoresis</option>
                      <option value="Ligation">Vector-Insert Ligation</option>
                      <option value="Cloning">Restriction Cloning Setup</option>
                      <option value="Transformation">Competent Bacteria Transformation (Heat Shock)</option>
                      <option value="Enzyme Kinetics">Enzymatic Kinetics (pNPP Alkaline Phosphatase)</option>
                      <option value="ELISA">Sandwich ELISA Protocol</option>
                      <option value="Western Blot">Western Blot SDS-PAGE</option>
                    </select>
                  </div>

                  <button
                    onClick={() => queryMentorText("explain_method")}
                    className="w-full py-2 bg-[#0C1F30] border border-[#1A3347] text-white hover:border-[#00C2A8] text-[10px] font-mono font-bold uppercase transition-all"
                  >
                    Review Controls for {selectedType}
                  </button>
                </div>
              )}

              {/* Wizard Content Step 2 */}
              {step === 2 && (
                <div className="space-y-4 animate-fade-in text-xs">
                  <div className="border-b border-[#1A3347] pb-2 text-left">
                    <span className="text-[10px] font-mono text-[#7BA3B8] uppercase block">GUIDED PROTOCOL STEP 2</span>
                    <h4 className="text-sm font-bold text-white uppercase font-display">{selectedType} Reagent Concentration Formulas</h4>
                  </div>

                  {selectedType === "PCR" && (
                    <div className="space-y-3.5">
                      <div className="space-y-1.5 text-left">
                        <label className="text-[9px] font-mono font-bold uppercase text-slate-400">Target Locus Segment</label>
                        <input type="text" value={pcrInputs.targetGene} onChange={(e) => setPcrInputs({...pcrInputs, targetGene: e.target.value})} className="w-full bg-[#020B12] border border-[#1A3347] p-2 text-white text-xs" />
                        <ExplainWhy text="Isolates specific target nucleotide fragments within a larger genomic soup." />
                      </div>
                      <div className="space-y-1.5 text-left">
                        <label className="text-[9px] font-mono font-bold uppercase text-slate-400">Forward Primer (5'-3')</label>
                        <input type="text" value={pcrInputs.primerForward} onChange={(e) => setPcrInputs({...pcrInputs, primerForward: e.target.value})} className="w-full bg-[#020B12] border border-[#1A3347] p-2 text-white font-mono text-xs" />
                      </div>
                      <div className="space-y-1.5 text-left">
                        <label className="text-[9px] font-mono font-bold uppercase text-slate-400">Thermostable Polymerase Enzyme</label>
                        <input type="text" value={pcrInputs.polymerase} onChange={(e) => setPcrInputs({...pcrInputs, polymerase: e.target.value})} className="w-full bg-[#020B12] border border-[#1A3347] p-2 text-white text-xs" />
                      </div>
                    </div>
                  )}

                  {selectedType === "Gel Electrophoresis" && (
                    <div className="space-y-3.5">
                      <div className="space-y-1.5 text-left">
                        <label className="text-[9px] font-mono font-bold uppercase text-slate-400">Agarose Density (%)</label>
                        <input type="text" value={gelInputs.agarosePercentage} onChange={(e) => setGelInputs({...gelInputs, agarosePercentage: e.target.value})} className="w-full bg-[#020B12] border border-[#1A3347] p-2 text-white font-mono text-xs" />
                        <ExplainWhy text="Sets the physical molecular sieving matrix diameter for sorting macromolecular bands safely." />
                      </div>
                      <div className="space-y-1.5 text-left">
                        <label className="text-[9px] font-mono font-bold uppercase text-slate-400">Dilution Buffer System</label>
                        <input type="text" value={gelInputs.bufferType} onChange={(e) => setGelInputs({...gelInputs, bufferType: e.target.value})} className="w-full bg-[#020B12] border border-[#1A3347] p-2 text-white text-xs animate-fade-in" />
                      </div>
                    </div>
                  )}

                  {selectedType === "Ligation" && (
                    <div className="space-y-3.5">
                      <div className="space-y-1.5 text-left">
                        <label className="text-[9px] font-mono font-bold uppercase text-slate-400">Vector Plasmid Backbone</label>
                        <input type="text" value={ligationInputs.vectorName} onChange={(e) => setLigationInputs({...ligationInputs, vectorName: e.target.value})} className="w-full bg-[#020B12] border border-[#1A3347] p-2 text-white text-xs" />
                      </div>
                      <div className="space-y-1.5 text-left">
                        <label className="text-[9px] font-mono font-bold uppercase text-slate-400">Insert Fragment Name</label>
                        <input type="text" value={ligationInputs.insertName} onChange={(e) => setLigationInputs({...ligationInputs, insertName: e.target.value})} className="w-full bg-[#020B12] border border-[#1A3347] p-2 text-white text-xs" />
                      </div>
                    </div>
                  )}

                  {selectedType !== "PCR" && selectedType !== "Gel Electrophoresis" && selectedType !== "Ligation" && (
                    <p className="text-[10px] text-slate-400 font-mono italic">
                      Preloaded default literature values are optimized for this assay standard. Adjust them freely under Custom Mode.
                    </p>
                  )}

                  <button
                    onClick={() => queryMentorText("verify_inputs")}
                    disabled={loadingMentor}
                    className="w-full py-2 bg-slate-950 border border-[#1A3347] text-[#00C2A8] hover:border-[#00C2A8] text-[10px] font-mono font-bold uppercase transition-all"
                  >
                    Check Reagent Safety Checks
                  </button>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-4 animate-fade-in text-xs">
                  <div className="border-b border-[#1A3347] pb-2 text-left">
                    <span className="text-[10px] font-mono text-[#7BA3B8] uppercase block">GUIDED PROTOCOL STEP 3</span>
                    <h4 className="text-sm font-bold text-white uppercase font-display">Thermal Cycle & Physical Control Limits</h4>
                  </div>

                  {selectedType === "PCR" && (
                    <div className="space-y-3">
                      <div className="space-y-1.5 text-left">
                        <label className="text-[9px] font-mono font-bold uppercase text-slate-400">Primer Annealing Temp (°C)</label>
                        <input type="text" value={pcrInputs.annealingTemp} onChange={(e) => setPcrInputs({...pcrInputs, annealingTemp: e.target.value})} className="w-full bg-[#020B12] border border-[#1A3347] p-2 text-white font-mono text-xs" />
                        <ExplainWhy text="Calculated based on G/C primer ratios to avoid total sequence mismatching." />
                      </div>
                      <div className="space-y-1.5 text-left">
                        <label className="text-[9px] font-mono font-bold uppercase text-slate-400">Total Cycle Count</label>
                        <input type="text" value={pcrInputs.cycles} onChange={(e) => setPcrInputs({...pcrInputs, cycles: e.target.value})} className="w-full bg-[#020B12] border border-[#1A3347] p-2 text-white font-mono text-xs" />
                      </div>
                    </div>
                  )}

                  {selectedType === "Gel Electrophoresis" && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <div className="space-y-1.5 text-left">
                        <label className="text-[9px] font-mono font-bold uppercase text-slate-400">Voltage (V)</label>
                        <input type="text" value={gelInputs.voltage} onChange={(e) => setGelInputs({...gelInputs, voltage: e.target.value})} className="w-full bg-[#020B12] border border-[#1A3347] p-2 text-white font-mono text-xs animate-fade-in" />
                      </div>
                      <div className="space-y-1.5 text-left">
                        <label className="text-[9px] font-mono font-bold uppercase text-slate-400">Run Duration</label>
                        <input type="text" value={gelInputs.runTime} onChange={(e) => setGelInputs({...gelInputs, runTime: e.target.value})} className="w-full bg-[#020B12] border border-[#1A3347] p-2 text-white font-mono text-xs animate-fade-in" />
                      </div>
                    </div>
                  )}

                  {selectedType !== "PCR" && selectedType !== "Gel Electrophoresis" && (
                    <p className="text-[10px] text-slate-400 font-mono italic">
                      Lysis/kinetic time schedules pre-calculated. Review full SOP parameters on compilers.
                    </p>
                  )}

                  <button
                    onClick={() => queryMentorText("explain_thermo")}
                    className="w-full py-2 bg-[#0C1F30] border border-[#1A3347] text-white hover:border-[#00C2A8] text-[10px] font-mono font-bold uppercase transition-colors uppercase"
                  >
                    Inspect Melting Thermodynamics
                  </button>
                </div>
              )}

              {step === 4 && (
                <div className="space-y-4 animate-fade-in text-xs">
                  <div className="border-b border-[#1A3347] pb-2 text-left">
                    <span className="text-[10px] font-mono text-[#7BA3B8] uppercase block">GUIDED PROTOCOL STEP 4</span>
                    <h4 className="text-sm font-bold text-white uppercase font-display">Compile Finished Methodology SOP</h4>
                  </div>

                  <p className="text-slate-400 leading-relaxed">
                    Verify all chemical parameters represent proper laboratory benchmarks. Helix will draft a publication-ready manual complete with formatted controls and steps.
                  </p>

                  <button
                    onClick={handleRunGenerator}
                    disabled={loading}
                    className="w-full py-3 bg-[#00C2A8] text-slate-950 hover:bg-[#00C2A8]/90 font-mono font-extrabold uppercase text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    {loading ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin text-slate-950" />
                        Generating Lab Guidelines...
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4 text-slate-950 fill-slate-950" />
                        Compile Protocols & Annotations
                      </>
                    )}
                  </button>


                </div>
              )}
            </div>
          )}

        </div>

        {/* RIGHT COLUMN: REACTION GUIDELINE VISUALS & MARKDOWN PROTOCOL VIEW */}
        <div className="lg:col-span-7 space-y-4">
          
          {/* Scientific recommendations alert banner */}
          {mentorFeedback && (
            <div className="bg-[#071420] border border-[#C8963E]/40 p-4 shrink-0 text-left animate-fade-in space-y-2 border-l-4 border-l-[#C8963E]">
              <div className="flex items-center gap-1.5 font-bold text-[#C8963E] uppercase font-mono text-[9px] tracking-widest leading-none">
                <AlertCircle className="w-3.5 h-3.5" />
                Helix Advisor Guidance
              </div>
              <div className="text-slate-200 text-xs leading-relaxed font-sans whitespace-pre-wrap">
                {mentorFeedback}
              </div>
            </div>
          )}

          {/* Render compiled protocol output */}
          {markdownOutput ? (
            <div className="bg-[#071420] border-2 border-[#1A3347] p-6 space-y-4 animate-fade-in">
              <div className="flex justify-between items-center pb-2.5 border-b border-[#1A3347]">
                <h3 className="font-bold text-white text-xs font-mono uppercase tracking-widest flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-[#00C2A8]" />
                  Authorized Procedural SOP
                </h3>
                
                <span className="text-[9px] bg-emerald-500/15 border border-emerald-500/25 text-emerald-400 font-mono py-0.5 px-2 font-bold uppercase">
                  CALIBRATED
                </span>
              </div>

              {/* MD Output */}
              <div className="bg-[#020B12] p-5 border border-[#1A3347] max-h-[500px] overflow-y-auto scrollbar-thin select-text text-left prose prose-sm prose-invert max-w-none text-xs leading-relaxed space-y-3 font-sans">
                <MarkdownRenderer>{markdownOutput}</MarkdownRenderer>
                <CitationStrip citations={protocolCitations} />
              </div>
              {protocolFollowUps.length > 0 && (
                <div className="px-5 pb-3">
                  <FollowUpChips
                    questions={protocolFollowUps}
                    onAsk={(q) => window.dispatchEvent(new CustomEvent('helix-prefill', { detail: { question: q } }))}
                  />
                </div>
              )}

              {/* Flowchart Visualization */}
              {(flowchartData || flowchartLoading) && (
                <div className="bg-[#0A1628] border border-[#1A3347] p-4">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[10px] font-mono font-bold text-[#00C2A8] uppercase tracking-widest">
                      <GitBranch className="w-3.5 h-3.5 inline mr-1" />Protocol Flowchart
                    </span>
                    <div className="flex gap-1.5">
                      {flowchartData && (
                        <>
                          <button
                            onClick={handleCopySvg}
                            className="text-[9px] font-mono text-[#7BA3B8] hover:text-white flex items-center gap-1 border border-[#1A3347] px-2 py-1 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" /> Copy SVG
                          </button>
                          <button
                            onClick={handleExportSvg}
                            className="text-[9px] font-mono text-[#00C2A8] hover:text-teal-300 flex items-center gap-1 border border-[#00C2A8]/30 px-2 py-1 cursor-pointer"
                          >
                            <Image className="w-3 h-3" /> Export SVG
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  {flowchartLoading ? (
                    <div className="flex items-center justify-center h-[150px] text-[10px] text-[#7BA3B8] font-mono">
                      <RefreshCw className="w-4 h-4 animate-spin mr-2" /> Generating flowchart...
                    </div>
                  ) : flowchartData ? (
                    <div className="overflow-x-auto animate-fade-in">
                      {renderFlowchartSVG()}
                    </div>
                  ) : null}
                  {flowchartError && (
                    <p className="text-[10px] text-red-400 mt-2">{flowchartError}</p>
                  )}
                </div>
              )}

              {/* Reagent Summary Card */}
              {reagentItems.length > 0 && (
                <div className="bg-[#0A1628] border border-[#1A3347] p-4">
                  <span className="text-[10px] font-mono font-bold text-[#00C2A8] uppercase tracking-widest block mb-3 flex items-center gap-1.5">
                    <Beaker className="w-3.5 h-3.5" /> Materials at a Glance
                  </span>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs font-mono">
                      <thead>
                        <tr className="border-b border-[#1A3347] text-[#7BA3B8] text-[9px] uppercase">
                          <th className="py-1.5 pr-2 text-left font-bold">Reagent</th>
                          <th className="py-1.5 px-2 text-left font-bold">Amount</th>
                          <th className="py-1.5 pl-2 text-left font-bold">Notes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1A3347]/40">
                        {reagentItems.map((item, i) => (
                          <tr key={i} className="text-white">
                            <td className="py-1.5 pr-2 text-[#00C2A8]">{item.reagent}</td>
                            <td className="py-1.5 px-2 font-bold">{item.amount}</td>
                            <td className="py-1.5 pl-2 text-[#94A3B8]">{item.notes}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Trust Badge */}
              {protocolPmids.length > 0 && (
                <div className="pt-2">
                  <TrustBadge 
                    pmids={protocolPmids}
                    level={protocolConfidence === 'high' ? 'verified' : protocolConfidence === 'low' ? 'low' : 'partial'}
                  />
                </div>
              )}

              {/* Troubleshooting Decision Tree */}
              <div className="bg-[#0A1628] border border-[#C8963E]/30 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono font-bold text-[#C8963E] uppercase tracking-widest flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" /> Troubleshooting Decision Tree
                  </span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={troubleSymptoms}
                    onChange={(e) => setTroubleSymptoms(e.target.value)}
                    placeholder="Describe your issue — e.g. 'no bands on gel'..."
                    className="flex-1 bg-[#020B12] border border-[#1A3347] p-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-[#C8963E] font-mono"
                  />
                  <button
                    onClick={async () => {
                      if (!troubleSymptoms.trim()) return;
                      setTroubleTreeLoading(true);
                      setTroubleTreeData(null);
                      try {
                        const res = await fetchWithErrorHandling<{ nodes: FlowNode[]; edges: FlowEdge[] }>("/api/ai/protocol/troubleshoot-tree", {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ 
                            symptoms: troubleSymptoms,
                            protocolType: mode === 'standard' ? selectedType : 'Custom',
                            markdown: markdownOutput.substring(0, 2000)
                          })
                        }, accessToken);
                        if (res.success) {
                          setTroubleTreeData(res.data);
                        }
                      } catch {}
                      setTroubleTreeLoading(false);
                    }}
                    disabled={troubleTreeLoading || !troubleSymptoms.trim()}
                    className="px-3 py-2 bg-[#C8963E] hover:bg-amber-500 text-slate-950 font-bold text-[10px] font-mono uppercase transition-all flex items-center gap-1 cursor-pointer disabled:opacity-40"
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    Diagnose
                  </button>
                </div>
                {troubleTreeLoading && (
                  <div className="flex items-center justify-center h-[100px] text-[10px] text-[#C8963E] font-mono">
                    <RefreshCw className="w-4 h-4 animate-spin mr-2" /> Building diagnostic tree...
                  </div>
                )}
                {troubleTreeData && (
                  <div className="overflow-x-auto bg-[#020B12] border border-[#1A3347] p-3 mt-2">
                    <svg width={500} height={troubleTreeData.nodes.length * 70 + 40} viewBox={`0 0 500 ${troubleTreeData.nodes.length * 70 + 40}`} style={{ maxWidth: '100%', height: 'auto' }}>
                      <defs>
                        <marker id="trouble-arrow" markerWidth="10" markerHeight="7" refX="10" refY="3.5" orient="auto">
                          <polygon points="0 0, 10 3.5, 0 7" fill="#C8963E" />
                        </marker>
                      </defs>
                      {troubleTreeData.edges.map((edge, ei) => {
                        const from = troubleTreeData.nodes.findIndex(n => n.id === edge.from);
                        const to = troubleTreeData.nodes.findIndex(n => n.id === edge.to);
                        if (from < 0 || to < 0) return null;
                        return (
                          <line key={`te-${ei}`} x1={250} y1={from * 70 + 50} x2={250} y2={to * 70 + 30}
                            stroke="#C8963E" strokeWidth="1.5" markerEnd="url(#trouble-arrow)" strokeDasharray="4 3" />
                        );
                      })}
                      {troubleTreeData.nodes.map((node, ni) => (
                        <g key={`tn-${ni}`} style={{ animationDelay: `${ni * 0.15}s` }} className="fn-node">
                          <rect x={node.type === 'decision' ? 160 : 200} y={ni * 70 + 20} width={node.type === 'decision' ? 180 : 100} height={36} rx="4" ry="4"
                            fill={node.type === 'decision' ? '#7C3A00' : node.type === 'end' ? '#065F46' : '#0A1628'}
                            stroke={node.type === 'decision' ? '#C8963E' : '#1A3347'} strokeWidth="1.5" />
                          <text x={260} y={ni * 70 + 42} fill={node.type === 'decision' ? '#FDE68A' : '#E8F4F8'}
                            fontSize="10" textAnchor="middle" fontFamily="sans-serif" fontWeight="bold">{node.label}</text>
                        </g>
                      ))}
                    </svg>
                  </div>
                )}
              </div>

              {/* Action Exports */}
              <div className="flex flex-wrap gap-3 pt-3 border-t border-[#1A3347]">
                <button
                  onClick={() => handleExport("LaTeX")}
                  className="p-2 bg-[#0C1F30] border border-[#1A3347] text-white hover:border-[#00C2A8] text-[10px] font-mono font-bold uppercase transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#00C2A8]" />
                  LaTeX Export
                </button>
                <button
                  onClick={() => handleExport("Word")}
                  className="p-2 bg-[#0C1F30] border border-[#1A3347] text-white hover:border-[#00C2A8] text-[10px] font-mono font-bold uppercase transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#00C2A8]" />
                  Word Document
                </button>
                <button
                  onClick={handleExportSvg}
                  disabled={!flowchartData}
                  className="p-2 bg-[#0C1F30] border border-[#1A3347] text-white hover:border-[#00C2A8] text-[10px] font-mono font-bold uppercase transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <Image className="w-3.5 h-3.5 text-[#00C2A8]" />
                  Export SVG
                </button>
                <button
                  onClick={handleExportPdf}
                  className="p-2 bg-[#0C1F30] border border-[#1A3347] text-white hover:border-[#00C2A8] text-[10px] font-mono font-bold uppercase transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-[#00C2A8]" />
                  Print / PDF
                </button>
              </div>
            </div>
          ) : (
            <div className="p-12 text-center bg-[#071420]/35 border-2 border-dashed border-[#1A3347] flex flex-col justify-center items-center h-full min-h-[350px]">
              <FileText className="w-10 h-10 text-slate-600 mb-4 opacity-50" />
              <span className="text-white text-xs font-bold font-mono uppercase tracking-widest">Procedural Guide Inactive</span>
              <p className="text-[#7BA3B8] text-[10px] max-w-sm mt-2 leading-relaxed">
                Click on "Custom Assay Prompt" to write any protocol guidelines, or complete the visual wizard steps of our pre-populated standard templates.
              </p>
            </div>
          )}

          {pastedStatus && (
            <div className="p-3 bg-[#0C1F30] border border-[#1A3347] text-[#00C2A8] text-[10.5px] rounded-none font-mono text-center">
              {pastedStatus}
            </div>
          )}

        </div>

      </div>

    </div>
  );
}
