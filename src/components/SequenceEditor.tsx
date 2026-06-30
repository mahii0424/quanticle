import React, { useState, useEffect, useMemo } from "react";
import GuidedOverlay from "./GuidedOverlay";
import { 
  Dna, Sparkles, AlertCircle, FileText, Download, Play, 
  Trash2, Plus, Info, ChevronRight, HelpCircle, Copy, Check
} from "lucide-react";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { translateDna, getAminoAcidCategory } from "../utils/codonTable";

interface Annotation {
  id: string;
  label: string;
  start: number; // 1-indexed
  end: number;   // 1-indexed
  color: string; // Tailwind hex or class prefix
}

// SantaLucia (1998) Nearest-Neighbor parameters
// H in kcal/mol, S in cal/(mol·K)
const DINUCLEOTIDE_PARAMS: Record<string, { H: number; S: number }> = {
  "AA": { H: -7.9, S: -22.2 },
  "TT": { H: -7.9, S: -22.2 },
  "AT": { H: -7.2, S: -20.4 },
  "TA": { H: -7.2, S: -21.3 },
  "CA": { H: -8.5, S: -22.7 },
  "TG": { H: -8.5, S: -22.7 },
  "GT": { H: -8.4, S: -22.4 },
  "AC": { H: -8.4, S: -22.4 },
  "CT": { H: -7.8, S: -21.0 },
  "AG": { H: -7.8, S: -21.0 },
  "GA": { H: -8.2, S: -22.2 },
  "TC": { H: -8.2, S: -22.2 },
  "CG": { H: -10.6, S: -27.2 },
  "GC": { H: -9.8, S: -24.4 },
  "GG": { H: -8.0, S: -19.9 },
  "CC": { H: -8.0, S: -19.9 }
};

export default function SequenceEditor() {
  const [seqInput, setSeqInput] = useState<string>("");
  const [seqType, setSeqType] = useState<"DNA" | "RNA" | "Protein">("DNA");
  const [detectedType, setDetectedType] = useState<string>("DNA");
  
  // Selection ranges
  const [selectionStart, setSelectionStart] = useState<number>(1);
  const [selectionEnd, setSelectionEnd] = useState<number>(20);
  
  // SantaLucia Parameters
  const [sodiumMolar, setSodiumMolar] = useState<number>(0.05); // 50 mM default
  const [oligoMolar, setOligoMolar] = useState<number>(0.5e-6);   // 0.5 µM default

  // Annotations
  const [annotations, setAnnotations] = useState<Annotation[]>([]);

  // Annotation form
  const [annLabel, setAnnLabel] = useState("");
  const [annStart, setAnnStart] = useState<number>(1);
  const [annEnd, setAnnEnd] = useState<number>(10);
  const [annColor, setAnnColor] = useState("#14b8a6");

  // Copy status
  const [copied, setCopied] = useState(false);

  // Codon translation
  const [showTranslation, setShowTranslation] = useState(false);

  // Auto clean sequence string to align with active modes
  const cleanSeq = useMemo(() => {
    const raw = seqInput.replace(/[\s\r\n\t0-9]/g, "");
    if (seqType === "DNA") {
      return raw.toUpperCase().replace(/[^ATCGN]/g, "");
    } else if (seqType === "RNA") {
      return raw.toUpperCase().replace(/[^AUCGN]/g, "");
    }
    return raw.toUpperCase(); // Protein (arbitrary letters)
  }, [seqInput, seqType]);

  // Codon translation
  const translatedAAs = useMemo(() => {
    if (!showTranslation || cleanSeq.length === 0 || cleanSeq.length % 3 !== 0) return [];
    return translateDna(cleanSeq);
  }, [cleanSeq, showTranslation]);

  // Restriction sites
  const RESTRICTION_SITES: { name: string; pattern: RegExp; color: string }[] = [
    { name: "EcoRI", pattern: /GAATTC/g, color: "#ef4444" },
    { name: "BamHI", pattern: /GGATCC/g, color: "#3b82f6" },
    { name: "HindIII", pattern: /AAGCTT/g, color: "#f59e0b" },
    { name: "NcoI", pattern: /CCATGG/g, color: "#10b981" },
    { name: "XhoI", pattern: /CTCGAG/g, color: "#a855f7" },
    { name: "NotI", pattern: /GCGGCCGC/g, color: "#ec4899" },
  ];

  const restrictionMatches = useMemo(() => {
    if (cleanSeq.length === 0) return [];
    const matches: { enzyme: string; position: number; color: string }[] = [];
    for (const site of RESTRICTION_SITES) {
      const regex = new RegExp(site.pattern.source, 'g');
      let m;
      while ((m = regex.exec(cleanSeq)) !== null) {
        matches.push({ enzyme: site.name, position: m.index, color: site.color });
      }
    }
    return matches.sort((a, b) => a.position - b.position);
  }, [cleanSeq]);

  // GC sliding window (10-nt window)
  const gcWindowData = useMemo(() => {
    if (cleanSeq.length < 10) return [];
    const windowSize = 10;
    const data: { position: number; gcPercent: number }[] = [];
    for (let i = 0; i <= cleanSeq.length - windowSize; i++) {
      const window = cleanSeq.substring(i, i + windowSize);
      const gcCount = (window.match(/[GC]/g) || []).length;
      data.push({ position: i + 1, gcPercent: (gcCount / windowSize) * 100 });
    }
    return data;
  }, [cleanSeq]);

  // Complement strand calculations
  const complementStrand = useMemo(() => {
    if (seqType !== "DNA" && seqType !== "RNA") return "";
    return cleanSeq.split("").map(base => {
      switch (base) {
        case "A": return seqType === "DNA" ? "T" : "U";
        case "T": return "A";
        case "U": return "A";
        case "C": return "G";
        case "G": return "C";
        default: return "N";
      }
    }).join("");
  }, [cleanSeq, seqType]);

  // Auto-detection logic when pasting or modifying sequence input
  const detectType = (sequence: string) => {
    const clean = sequence.replace(/[\s\r\n\t0-9]/g, "").toUpperCase();
    if (!clean) return "DNA";
    
    // Count specific occurrences
    let atcgCount = 0;
    let aucgCount = 0;
    let otherCount = 0;

    for (let char of clean) {
      if ("ATCGN".includes(char)) {
        atcgCount++;
      } else if ("AUCGN".includes(char)) {
        aucgCount++;
      } else {
        otherCount++;
      }
    }

    const total = clean.length;
    if (otherCount / total > 0.15) {
      return "Protein";
    }
    if (aucgCount > atcgCount && aucgCount / total > 0.8) {
      return "RNA";
    }
    return "DNA";
  };

  const handleSequencePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pasted = e.clipboardData.getData("text");
    const detected = detectType(pasted);
    setDetectedType(detected);
    setSeqType(detected as "DNA" | "RNA" | "Protein");
  };

  const handleSequenceChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setSeqInput(val);
    const detected = detectType(val);
    setDetectedType(detected);
  };

  // FASTA export
  const handleExportFASTA = () => {
    const header = `>Sequence_Editor_Export | Type: ${seqType} | Length: ${cleanSeq.length}bp | Annotations: ${annotations.length}`;
    // split cleanSeq into lines of 60 chars
    const lines: string[] = [];
    for (let i = 0; i < cleanSeq.length; i += 60) {
      lines.push(cleanSeq.slice(i, i + 60));
    }
    const fileContent = `${header}\n${lines.join("\n")}`;
    const blob = new Blob([fileContent], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sequence_export_${seqType.toLowerCase()}.fasta`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // SantaLucia calculation logic for range
  const selectedSubsequence = useMemo(() => {
    const startIdx = Math.max(1, Math.min(selectionStart, cleanSeq.length)) - 1;
    const endIdx = Math.max(startIdx, Math.min(selectionEnd, cleanSeq.length));
    return cleanSeq.slice(startIdx, endIdx);
  }, [cleanSeq, selectionStart, selectionEnd]);

  const santaLuciaStats = useMemo(() => {
    if (seqType !== "DNA" || selectedSubsequence.length < 2) {
      return { tm: 0, H: 0, S: 0 };
    }

    const seq = selectedSubsequence.toUpperCase().replace(/[^ATCG]/g, "");
    if (seq.length < 2) return { tm: 0, H: 0, S: 0 };

    let hSum = 0;  // kcal/mol
    let sSum = 0;  // cal/(mol·K)

    // dinucleotides transition sums
    for (let i = 0; i < seq.length - 1; i++) {
      const pair = seq.slice(i, i + 2);
      const param = DINUCLEOTIDE_PARAMS[pair];
      if (param) {
        hSum += param.H;
        sSum += param.S;
      }
    }

    // initiations
    const firstBase = seq[0];
    const lastBase = seq[seq.length - 1];

    if (firstBase === "G" || firstBase === "C") {
      hSum += 0.1;
      sSum += -2.8;
    } else if (firstBase === "A" || firstBase === "T") {
      hSum += 2.3;
      sSum += 4.1;
    }

    if (lastBase === "G" || lastBase === "C") {
      hSum += 0.1;
      sSum += -2.8;
    } else if (lastBase === "A" || lastBase === "T") {
      hSum += 2.3;
      sSum += 4.1;
    }

    // Salt correction on entropy
    if (sodiumMolar > 0) {
      const phosphates = seq.length - 1;
      sSum += 0.368 * phosphates * Math.log(sodiumMolar);
    }

    // Tm math
    const R = 1.9872;
    const Ct = oligoMolar;
    const lnCt = Math.log(Ct / 4); // assuming non-self-complementary PCR primers
    const tmK = (hSum * 1000) / (sSum + R * lnCt);
    const tmC = tmK - 273.15;

    return {
      tm: isNaN(tmC) ? 0 : tmC,
      H: hSum,
      S: sSum
    };
  }, [selectedSubsequence, seqType, sodiumMolar, oligoMolar]);

  // General selected stats (GC content, mole weight)
  const generalStats = useMemo(() => {
    if (!selectedSubsequence) return { length: 0, gc: 0, mw: 0 };
    const len = selectedSubsequence.length;
    let gcCount = 0;
    for (let c of selectedSubsequence) {
      if (c === "G" || c === "C") gcCount++;
    }
    const gcPercent = len > 0 ? (gcCount / len) * 100 : 0;
    
    let baseMw = 330; // average DNA nucleotide g/mol
    if (seqType === "RNA") baseMw = 340;
    else if (seqType === "Protein") baseMw = 110; // average amino acid residue
    
    const weight = len * baseMw;
    return {
      length: len,
      gc: gcPercent,
      mw: weight
    };
  }, [selectedSubsequence, seqType]);

  // Add Annotation helper
  const handleAddAnnotation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!annLabel.trim()) return;

    const start = Math.max(1, Math.min(annStart, cleanSeq.length));
    const end = Math.max(start, Math.min(annEnd, cleanSeq.length));

    const newObj: Annotation = {
      id: Date.now().toString(),
      label: annLabel.trim(),
      start,
      end,
      color: annColor
    };

    setAnnotations([...annotations, newObj]);
    setAnnLabel("");
  };

  const handleRemoveAnn = (id: string) => {
    setAnnotations(annotations.filter(a => a.id !== id));
  };

  // Group primary sequence, complement sequence and positions per row of 50 characters
  const rowSize = 50;
  const chunkedRows = useMemo(() => {
    const rows = [];
    const len = cleanSeq.length;
    for (let i = 0; i < len; i += rowSize) {
      const end = Math.min(i + rowSize, len);
      const subSeq = cleanSeq.slice(i, end);
      const subComp = complementStrand ? complementStrand.slice(i, end) : "";
      
      // Compute positions indices
      const indices = [];
      for (let j = i; j < end; j += 10) {
        indices.push({
          pos: j + 1,
          offset: j - i
        });
      }

      // Check annotations intersecting this row
      const rowAnns = annotations.map(ann => {
        // Find overlaps with range [i + 1, end]
        const annStartPos = ann.start;
        const annEndPos = ann.end;
        const oStart = Math.max(annStartPos, i + 1);
        const oEnd = Math.min(annEndPos, end);

        if (oStart <= oEnd) {
          return {
            ...ann,
            overlapStart: oStart - (i + 1), // 0-indexed relative to row
            overlapEnd: oEnd - (i + 1)
          };
        }
        return null;
      }).filter(Boolean);

      rows.push({
        startPos: i + 1,
        endPos: end,
        seq: subSeq,
        comp: subComp,
        indices,
        rowAnns
      });
    }
    return rows;
  }, [cleanSeq, complementStrand, annotations]);

  const handleCopySequence = () => {
    navigator.clipboard.writeText(cleanSeq);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const iconSvg = (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-8 h-8 text-amber-500">
      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12a7.5 7.5 0 0015 0m-15 0a7.5 7.5 0 1115 0H12" />
      <circle cx="6" cy="12" r="1.5" fill="currentColor" />
      <circle cx="18" cy="12" r="1.5" fill="currentColor" />
      <circle cx="12" cy="6" r="1.5" fill="currentColor" />
      <circle cx="12" cy="18" r="1.5" fill="currentColor" />
    </svg>
  );

  const handleLoadDemo = () => {
    setSeqInput("ATGCTAGCGCGATATGCTAGCTAGCTAGTCGATCGATCGAATCGATCGATCGATCGATCG");
    setSeqType("DNA");
    setDetectedType("DNA");
    setSelectionStart(1);
    setSelectionEnd(30);
    setAnnotations([
      { id: "1", label: "T7 Promoter Region", start: 1, end: 12, color: "#14b8a6" },
      { id: "2", label: "Ribozyme Trigger Locus", start: 25, end: 42, color: "#f59e0b" },
    ]);
  };

  return (
    <div id="sequence-editor-panel" className="space-y-6">
      <GuidedOverlay
        toolKey="sequence_editor"
        title="Analyze a DNA Sequence"
        description="Analyze chemical details of genetic strands for your experiments. Designed for researchers calculating temperatures and annotations."
        steps={[
          "Paste your DNA, RNA, or protein sequence string directly into the main sequence input window.",
          "Highlight specific base ranges to instantly calculate melting temperatures and GC fractions using precise molecular calculators.",
          "Apply permanent visual label annotations over custom segments and export the final annotated file for other lab apps."
        ]}
        onDismiss={() => {}}
        iconSvg={iconSvg}
      />
      
      {/* Dynamic Title Card */}
      <div className="p-6 bg-[#031525]/80 border border-[#1A3347] rounded-xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <Dna className="w-5.5 h-5.5 text-amber-500 animate-pulse" />
            Analyze a DNA Sequence & Melting Temperature
          </h2>
          <p className="text-slate-400 text-sm mt-1">
            Analyze chemical details, calculate melting temperatures using the precision-validated <span className="cursor-help border-b border-dashed border-slate-400 group relative inline-block">SantaLucia 1998<span className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 w-48 -translate-x-1/2 rounded bg-slate-950 p-2 text-[10px] text-slate-250 opacity-0 transition-opacity group-hover:opacity-100 leading-normal font-sans shadow-lg border border-slate-800">A standard rule used by scientists to calculate exactly at what temperature a DNA match will separate into two strands.</span></span> models, construct segment labels, and export standard sequence files securely.
          </p>
        </div>
        
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleExportFASTA}
            className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer rounded-lg font-mono shadow-md"
          >
            <Download className="w-3.5 h-3.5" />
            Export Sequence (FASTA)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-left">
        
        {/* Left Control Parameters Deck */}
        <div className="lg:col-span-4 space-y-4">
          
          {/* Deck 1: Metadata Config */}
          <div className="bg-[#020B12] border border-[#1A3347] rounded-xl p-5 space-y-4">
            <h3 className="font-mono font-bold text-[10px] text-slate-400 uppercase tracking-widest pb-2 border-b border-[#1A3347]">
              1. Platform Config
            </h3>
            
            <div className="space-y-3">
              <div>
                <label className="block text-[10px] uppercase font-mono font-bold text-[#7BA3B8] mb-1">
                  Sequence Strand Type
                </label>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-1">
                  {(["DNA", "RNA", "Protein"] as const).map(type => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setSeqType(type)}
                      className={`py-1.5 px-2 text-center text-xs font-mono uppercase font-black cursor-pointer border ${
                        seqType === type
                          ? "bg-amber-500/15 border-amber-500 text-amber-500"
                          : "bg-slate-950/40 border-[#1A3347] text-slate-500 hover:text-slate-300"
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
                <div className="mt-1.5 px-2 py-1 bg-slate-950/60 rounded border border-[#1D2F3F] text-[10px] text-slate-400 flex items-center justify-between">
                  <span>Auto-Detected:</span>
                  <span className="font-mono font-bold text-amber-500">{detectedType}</span>
                </div>
              </div>

              {seqType === "DNA" && (
                <div className="space-y-3 pt-2 border-t border-[#1A3347]/50">
                  <h4 className="text-[10px] font-mono font-bold text-slate-500 uppercase tracking-wider">
                    Thermodynamic Benchmarks (SantaLucia 1998)
                  </h4>
                  
                  <div>
                    <label className="block text-[9px] uppercase font-mono text-slate-400 mb-1">
                      Monovalent Cations [Na⁺] (molar)
                    </label>
                    <input 
                      type="number"
                      step={0.01}
                      min={0.001}
                      max={2.0}
                      value={sodiumMolar}
                      onChange={(e) => setSodiumMolar(parseFloat(e.target.value) || 0.05)}
                      className="w-full bg-[#020B12] border border-[#1A3347] p-2 text-white font-mono text-xs focus:outline-none focus:border-amber-500"
                    />
                    <span className="text-[9px] text-[#7BA3B8]">Recommended standard range: 0.01M to 1.0M NaCl.</span>
                  </div>

                  <div>
                    <label className="block text-[9px] uppercase font-mono text-slate-400 mb-1">
                      Oligonucleotide Ct (molar)
                    </label>
                    <input 
                      type="text"
                      value={oligoMolar.toExponential(2)}
                      onChange={(e) => {
                        const parsed = parseFloat(e.target.value);
                        if (!isNaN(parsed) && parsed > 0) {
                          setOligoMolar(parsed);
                        }
                      }}
                      className="w-full bg-[#020B12] border border-[#1A3347] p-2 text-white font-mono text-xs focus:outline-none focus:border-amber-500"
                    />
                    <span className="text-[9px] text-[#7BA3B8]">Typical biological assay: 1.0e-7 to 1.0e-5 M.</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Deck 2: Selection Focus */}
          <div className="bg-[#020B12] border border-[#1A3347] rounded-xl p-5 space-y-4">
            <h3 className="font-mono font-bold text-[10px] text-slate-400 uppercase tracking-widest pb-2 border-b border-[#1A3347]">
              2. Selection Subrange Coordinates
            </h3>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
              <div>
                <label className="block text-[9px] font-mono uppercase text-slate-450 mb-1">Start Pos (1Based)</label>
                <input
                  type="number"
                  min={1}
                  max={cleanSeq.length || 1}
                  value={selectionStart}
                  onChange={(e) => setSelectionStart(Math.max(1, parseInt(e.target.value) || 1))}
                  className="w-full bg-[#020B12] border border-[#1A3347] p-2 text-white text-xs font-mono focus:outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label className="block text-[9px] font-mono uppercase text-slate-455 mb-1">End Pos (Inclusive)</label>
                <input
                  type="number"
                  min={selectionStart}
                  max={cleanSeq.length || 1}
                  value={selectionEnd}
                  onChange={(e) => setSelectionEnd(Math.max(selectionStart, parseInt(e.target.value) || 1))}
                  className="w-full bg-[#020B12] border border-[#1A3347] p-2 text-white text-xs font-mono focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <div className="p-3 bg-slate-950 rounded border border-[#1A3347]/50 space-y-2 text-xs font-serif font-medium">
              <div className="flex justify-between border-b border-[#1A3347]/30 pb-1.5">
                <span className="text-[#7BA3B8]">Active length:</span>
                <span className="font-mono text-slate-200">{generalStats.length} bases</span>
              </div>
              <div className="flex justify-between border-b border-[#1A3347]/30 pb-1.5">
                <span className="text-[#7BA3B8] cursor-help border-b border-dashed border-[#7BA3B8]/60 group relative inline-block">
                  G and C base percentage:
                  <span className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 w-48 -translate-x-1/2 rounded bg-slate-950 p-2 text-[10px] text-slate-250 opacity-0 transition-opacity group-hover:opacity-100 leading-normal font-sans shadow-lg border border-slate-800">
                    The proportion of Guanine and Cytosine bases, which bind more tightly and affect melting temperature.
                  </span>
                </span>
                <span className="font-mono text-slate-200">{generalStats.gc.toFixed(1)}%</span>
              </div>
              <div className="flex justify-between border-b border-[#1A3347]/30 pb-1.5">
                <span className="text-[#7BA3B8]">Molecular weight:</span>
                <span className="font-mono text-slate-200">{generalStats.mw.toLocaleString()} g/mol</span>
              </div>
              
              {seqType === "DNA" ? (
                <div className="pt-2">
                  <span className="text-[10px] font-mono font-black text-amber-500 block mb-1">
                    MELTING TEMPERATURE (
                    <span className="cursor-help border-b border-dashed border-amber-500/60 group relative inline-block">
                      SantaLucia 1998
                      <span className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 w-48 -translate-x-1/2 rounded bg-slate-950 p-2 text-[10px] text-slate-250 opacity-0 transition-opacity group-hover:opacity-100 leading-normal font-sans shadow-lg border border-slate-800">
                        A standard prediction rule used to calculate exactly at what temperature a DNA match will separate into two strands.
                      </span>
                    </span>
                    )
                  </span>
                  <div className="text-lg font-mono font-black text-white">
                    {santaLuciaStats.tm > 0 ? `${santaLuciaStats.tm.toFixed(1)} °C` : "N/A (< 2bp)"}
                  </div>
                  <p className="text-[9px] text-[#7BA3B8] leading-tight font-mono mt-1">
                    ΔH: {santaLuciaStats.H.toFixed(1)} kcal/mol | ΔS: {santaLuciaStats.S.toFixed(1)} cal/K
                  </p>
                </div>
              ) : (
                <p className="text-[10px] text-zinc-500 italic font-sans pt-1">
                  Melting temperature calculations only active in DNA double-strand format.
                </p>
              )}
            </div>
          </div>

          {/* Deck 3: Custom Annotations Track Maker */}
          <div className="bg-[#020B12] border border-[#1A3347] rounded-xl p-5 space-y-4">
            <h3 className="font-mono font-bold text-[10px] text-slate-400 uppercase tracking-widest pb-1 border-b border-[#1A3347]">
              3. Annotate Features Map
            </h3>

            <form onSubmit={handleAddAnnotation} className="space-y-3">
              <div>
                <label className="block text-[9px] font-mono uppercase text-slate-400 mb-1">Feature Label Name</label>
                <input
                  type="text"
                  placeholder="e.g. TATA Box Primer"
                  value={annLabel}
                  onChange={(e) => setAnnLabel(e.target.value)}
                  className="w-full bg-[#020B12] border border-[#1A3347] p-2 text-white text-xs focus:outline-none focus:border-amber-500"
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                <div>
                  <label className="block text-[9px] font-mono uppercase text-slate-400 mb-1">Start Pos</label>
                  <input
                    type="number"
                    min={1}
                    max={cleanSeq.length}
                    value={annStart}
                    onChange={(e) => setAnnStart(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-full bg-[#020B12] border border-[#1A3347] p-2 text-white text-xs font-mono focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[9px] font-mono uppercase text-slate-400 mb-1">End Pos</label>
                  <input
                    type="number"
                    min={annStart}
                    max={cleanSeq.length}
                    value={annEnd}
                    onChange={(e) => setAnnEnd(Math.max(annStart, parseInt(e.target.value) || 1))}
                    className="w-full bg-[#020B12] border border-[#1A3347] p-2 text-white text-xs font-mono focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[9px] font-mono uppercase text-slate-400 mb-1.5">Focus Highlight Color</label>
                <div className="flex gap-2">
                  {[
                    { hex: "#14b8a6", label: "Teal" },
                    { hex: "#f59e0b", label: "Amber" },
                    { hex: "#ef4444", label: "Scarlet" },
                    { hex: "#3b82f6", label: "Biolume" },
                    { hex: "#10b981", label: "Mint" }
                  ].map(col => (
                    <button
                      key={col.hex}
                      type="button"
                      onClick={() => setAnnColor(col.hex)}
                      className={`w-5 h-5 rounded-full cursor-pointer transition-transform relative`}
                      style={{ backgroundColor: col.hex }}
                    >
                      {annColor === col.hex && (
                        <span className="absolute inset-0 flex items-center justify-center text-slate-950 font-bold text-[8px]">✓</span>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-1.5 bg-[#1A3347] text-white hover:bg-[#1A3347]/80 text-xs font-mono font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer border border-[#2B4961]"
              >
                <Plus className="w-3.5 h-3.5" />
                Inject Annotation
              </button>
            </form>

            {annotations.length > 0 && (
              <div className="pt-3 border-t border-[#1A3347]/40 space-y-2">
                <span className="block text-[9px] font-mono font-bold text-slate-500 uppercase tracking-wider">Active Library</span>
                <div className="max-h-[140px] overflow-y-auto space-y-1.5 pr-1 scrollbar-thin">
                  {annotations.map(ann => (
                    <div key={ann.id} className="flex items-center justify-between p-1.5 bg-slate-950 border border-[#1A3347]/40 text-[10px] font-sans">
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: ann.color }} />
                        <span className="text-slate-300 font-medium truncate" title={ann.label}>{ann.label}</span>
                        <span className="font-mono text-[9px] text-[#7BA3B8]">({ann.start}-{ann.end})</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveAnn(ann.id)}
                        className="p-1 min-h-[44px] min-w-[44px] text-slate-500 hover:text-red-400 cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Active Typing Board Editor area */}
        <div className="lg:col-span-8 bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col space-y-5">
          <div>
            <h3 className="font-semibold text-slate-200 text-xs uppercase tracking-wider">Sequence Inputs Console</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">Paste FASTA, raw, or nested sequence data below. Non-aligned characters will be automatically parsed to focus coordinates.</p>
          </div>

          <div className="relative">
            <textarea
              rows={4}
              value={seqInput}
              onChange={handleSequenceChange}
              onPaste={handleSequencePaste}
              placeholder="Paste sequence..."
              className="w-full bg-[#020B12] border border-[#1A3347] focus:border-amber-500 text-[#00E0C0] p-3 text-xs font-mono focus:outline-none transition-all resize-y select-text"
            />
            
            <div className="absolute right-2 bottom-3 flex gap-2">
              <button
                type="button"
                onClick={handleCopySequence}
                className="py-1 px-2.5 bg-slate-850 hover:bg-slate-750 text-slate-300 text-[10px] font-mono font-bold uppercase transition-all rounded cursor-pointer border border-slate-700/60 flex items-center justify-center gap-1"
              >
                {copied ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-500" />
                    Copied!
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    Copy Raw
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Visual Sequence Alignment Board */}
          <div className="border border-[#1A3347] bg-[#02070D] rounded-lg p-5 overflow-x-auto">
            <div className="flex border-b border-[#1A3347]/60 pb-2 mb-4 justify-between items-center min-w-[450px]">
              <span className="text-[9px] font-mono font-black text-[#5B8FA8] uppercase tracking-wider">
                aligned nucleotide strand mapping · {seqType} MODE
              </span>
              <span className="text-[9px] font-mono font-bold text-slate-400">
                Length: {cleanSeq.length} bases
              </span>
            </div>

            {cleanSeq.length === 0 ? (
              <div className="py-8 text-center text-slate-500 text-[11px] font-serif italic">
                Please type or paste some sequence blocks above to activate alignment channels.
              </div>
            ) : (
              <div className="space-y-6 font-mono text-sm leading-none scrollbar-thin select-text min-w-[480px]">
                {chunkedRows.map((row, rIdx) => (
                  <div key={rIdx} className="space-y-1 relative pb-2 border-b border-[#1A3347]/10 last:border-b-0">
                    
                    {/* Aligned Ruler Numbers track (every 10 bases) */}
                    <div className="h-4 relative text-[9px] text-[#3A6B84] font-black tracking-normal">
                      {row.indices.map((ind, iIdx) => (
                        <div 
                          key={iIdx} 
                          className="absolute text-left" 
                          style={{ left: `${ind.offset * 12}px` }}
                        >
                          {ind.pos}
                        </div>
                      ))}
                    </div>

                    {/* Aligned Tickmarks Tick track */}
                    <div className="h-2 relative font-black text-slate-600/80 leading-none">
                      {row.seq.split("").map((_, charIdx) => {
                        const globalPos = row.startPos + charIdx;
                        // Draw tick dot at multiples of 10, otherwise custom thin bar
                        const isTen = globalPos % 10 === 0;
                        const isFive = globalPos % 5 === 0;
                        return (
                          <span 
                            key={charIdx} 
                            style={{ 
                              display: "inline-block", 
                              width: "12px", 
                              textAlign: "center" 
                            }}
                            className={`text-[8px] leading-none ${
                              isTen ? "text-amber-500 font-bold" : isFive ? "text-slate-400" : "text-slate-700/60"
                            }`}
                          >
                            {isTen ? "|" : isFive ? "+" : "."}
                          </span>
                        );
                      })}
                    </div>

                    {/* Primary String Track */}
                    <div className="h-5 leading-none flex items-center select-all">
                      {row.seq.split("").map((char, charIdx) => {
                        const globalPos = row.startPos + charIdx;
                        // Is inside selection?
                        const isSelected = globalPos >= selectionStart && globalPos <= selectionEnd;
                        
                        // Color color mapping for bases
                        let colorClass = "text-slate-300";
                        if (char === "A") colorClass = "text-emerald-400";
                        else if (char === "T" || char === "U") colorClass = "text-red-400";
                        else if (char === "G") colorClass = "text-amber-400";
                        else if (char === "C") colorClass = "text-[#00C2A8]";

                        return (
                          <span
                            key={charIdx}
                            style={{ 
                              display: "inline-block", 
                              width: "12px", 
                              textAlign: "center",
                              backgroundColor: isSelected ? "rgba(245, 158, 11, 0.22)" : "transparent"
                            }}
                            className={`font-mono font-bold leading-none ${colorClass}`}
                            title={`Position ${globalPos}: ${char}`}
                          >
                            {char}
                          </span>
                        );
                      })}
                    </div>

                    {/* DNA/RNA Complement Strand Track */}
                    {row.comp && (
                      <div className="h-5 leading-none flex items-center select-all opacity-80 pt-0.5 border-t border-[#1A3347]/10">
                        {row.comp.split("").map((char, charIdx) => {
                          const globalPos = row.startPos + charIdx;
                          const isSelected = globalPos >= selectionStart && globalPos <= selectionEnd;

                          let colorClass = "text-slate-500";
                          if (char === "T" || char === "U") colorClass = "text-red-500/80";
                          else if (char === "A") colorClass = "text-emerald-500/80";
                          else if (char === "C") colorClass = "text-[#00A18C]/80";
                          else if (char === "G") colorClass = "text-amber-500/80";

                          return (
                            <span
                              key={charIdx}
                              style={{ 
                                display: "inline-block", 
                                width: "12px", 
                                textAlign: "center",
                                backgroundColor: isSelected ? "rgba(245, 158, 11, 0.12)" : "transparent"
                              }}
                              className={`font-mono leading-none ${colorClass}`}
                              title={`Complement ${globalPos}: ${char}`}
                            >
                              {char}
                            </span>
                          );
                        })}
                      </div>
                    )}

                    {/* Annotations bar layers track */}
                    {row.rowAnns.length > 0 && (
                      <div className="pt-2 space-y-1 relative h-fit min-h-4">
                        {row.rowAnns.map((ann, aIdx) => {
                          if (!ann) return null;
                          const spanWidth = (ann.overlapEnd - ann.overlapStart + 1) * 12;
                          const leftOffset = ann.overlapStart * 12;

                          return (
                            <div 
                              key={aIdx}
                              className="relative h-4.5 rounded text-[9px] text-slate-100 px-1 font-sans font-bold flex items-center overflow-hidden whitespace-nowrap truncate select-none shadow"
                              style={{
                                marginLeft: `${leftOffset}px`,
                                width: `${spanWidth}px`,
                                backgroundColor: ann.color,
                                color: "#02070D"
                              }}
                              title={`${ann.label} (${ann.start} - ${ann.end})`}
                            >
                              {ann.label}
                            </div>
                          );
                        })}
                      </div>
                    )}

                  </div>
                ))}
              </div>
            )}
          </div>

          {/* NUCLEOTIDE COLOR TRACK — first 200 chars */}
          {cleanSeq.length > 0 && (
            <div className="border border-[#1A3347] bg-[#02070D] rounded-lg p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[9px] font-mono font-black text-teal-400 uppercase tracking-wider">
                  Nucleotide Color Track (first 200 bp)
                </span>
                <span className="text-[9px] font-mono text-slate-400">
                  Hover for position
                </span>
              </div>
              <div className="flex flex-wrap gap-0.5">
                {cleanSeq.slice(0, 200).split("").map((base, idx) => {
                  let color = "#64748b";
                  if (base === "A") color = "#22c55e";
                  else if (base === "T") color = "#ef4444";
                  else if (base === "G") color = "#00C2A8";
                  else if (base === "C") color = "#f59e0b";
                  else if (base === "U") color = "#a855f7";
                  return (
                    <div
                      key={idx}
                      className="w-2.5 h-4 rounded-sm relative group cursor-pointer"
                      style={{ backgroundColor: color }}
                      title={`Position ${idx + 1}: ${base}`}
                    />
                  );
                })}
              </div>
              <div className="flex gap-4 text-[9px] font-mono">
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm" style={{ backgroundColor: "#22c55e" }} /> A</span>
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm" style={{ backgroundColor: "#ef4444" }} /> T</span>
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm" style={{ backgroundColor: "#00C2A8" }} /> G</span>
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm" style={{ backgroundColor: "#f59e0b" }} /> C</span>
                {cleanSeq.includes("U") && <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm" style={{ backgroundColor: "#a855f7" }} /> U</span>}
              </div>
            </div>
          )}

          {/* RESTRICTION SITE MARKERS */}
          {restrictionMatches.length > 0 && (
            <div className="border border-[#1A3347] bg-[#02070D] rounded-lg p-5 space-y-3">
              <span className="text-[9px] font-mono font-black text-amber-400 uppercase tracking-wider">
                Restriction Sites ({restrictionMatches.length} found)
              </span>
              <div className="relative h-16">
                {/* Track line */}
                <div className="absolute top-6 left-0 right-0 h-0.5 bg-slate-700" />
                {restrictionMatches.slice(0, 20).map((match, idx) => {
                  const maxLen = Math.min(cleanSeq.length, 200);
                  const pct = (match.position / maxLen) * 100;
                  return (
                    <div
                      key={idx}
                      className="absolute flex flex-col items-center"
                      style={{ left: `${Math.min(pct, 95)}%`, top: 0 }}
                    >
                      <span
                        className="text-[7px] font-bold font-mono whitespace-nowrap px-1 py-0.5 rounded"
                        style={{ backgroundColor: match.color + "30", color: match.color }}
                      >
                        {match.enzyme}
                      </span>
                      <div className="w-0.5 h-4 mt-0.5" style={{ backgroundColor: match.color }} />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* GC SLIDING WINDOW CHART */}
          {gcWindowData.length > 0 && (
            <div className="border border-[#1A3347] bg-[#02070D] rounded-lg p-5 space-y-3">
              <span className="text-[9px] font-mono font-black text-teal-400 uppercase tracking-wider">
                GC Content Sliding Window (10-nt)
              </span>
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={gcWindowData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="gcGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#00C2A8" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#00C2A8" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="position" stroke="#64748b" fontSize={10} />
                    <YAxis domain={[0, 100]} stroke="#64748b" fontSize={10} tickFormatter={(v) => `${v}%`} />
                    <Tooltip
                      contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155", fontSize: 11 }}
                      formatter={(value: number) => [`${value.toFixed(1)}%`, "GC%"]}
                    />
                    <Area
                      type="monotone"
                      dataKey="gcPercent"
                      stroke="#00C2A8"
                      strokeWidth={2}
                      fill="url(#gcGradient)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* CODON TRANSLATION */}
          {cleanSeq.length > 0 && cleanSeq.length % 3 === 0 && (
            <div className="border border-[#1A3347] bg-[#02070D] rounded-lg p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[9px] font-mono font-black text-purple-400 uppercase tracking-wider">
                  Codon Translation
                </span>
                <button
                  onClick={() => setShowTranslation(!showTranslation)}
                  className={`px-3 py-1 text-[9px] font-mono font-bold uppercase rounded cursor-pointer border transition-all ${
                    showTranslation
                      ? "bg-purple-500/20 border-purple-500 text-purple-400"
                      : "bg-slate-950 border-[#1A3347] text-slate-400 hover:text-white"
                  }`}
                >
                  {showTranslation ? "Hide Translation" : "Translate"}
                </button>
              </div>

              {showTranslation && translatedAAs.length > 0 && (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-1">
                    {translatedAAs.map((aa, idx) => {
                      const cat = getAminoAcidCategory(aa.aminoAcid);
                      let color = "text-slate-300";
                      let bg = "bg-slate-800";
                      if (cat === "hydrophobic") { color = "text-amber-300"; bg = "bg-amber-950/30"; }
                      else if (cat === "charged") { color = "text-teal-300"; bg = "bg-teal-950/30"; }
                      else if (cat === "polar") { color = "text-green-300"; bg = "bg-green-950/30"; }
                      
                      return (
                        <div
                          key={idx}
                          className={`${bg} border border-[#1A3347] px-1.5 py-0.5 rounded text-[9px] font-mono ${color} group relative cursor-help`}
                          title={`${aa.codon} → ${aa.aminoAcid}`}
                        >
                          {aa.aminoAcid.charAt(0)}
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex gap-3 text-[8px] font-mono text-slate-500">
                    <span className="text-amber-400">■ Hydrophobic</span>
                    <span className="text-teal-400">■ Charged</span>
                    <span className="text-green-400">■ Polar</span>
                    <span className="text-slate-400">■ Other</span>
                  </div>
                  <p className="text-[9px] text-slate-500 italic">
                    Hover over each amino acid to see the codon triplet.
                  </p>
                </div>
              )}
            </div>
          )}

          <div className="p-4 bg-slate-950 rounded-xl border border-[#1A3347] flex items-start gap-2.5">
            <Info className="w-4 h-4 text-amber-500 mt-0.5 flex-shrink-0" />
            <div className="text-[11px] text-[#A2C7DB] leading-relaxed">
              <strong className="text-white">Coordinate Tip:</strong> Drag or input specific base start/end numbers on the left sidebar to isolate specific promoter ranges, gene payloads, or primer bindings. SantaLucia 1998 calculations auto-initiate for the selected dynamic duplex, integrating physical phosphate entropy corrections at low temperatures.
            </div>
          </div>

        </div>

      </div>

    </div>
  );
}
