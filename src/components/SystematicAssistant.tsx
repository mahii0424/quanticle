import React, { useState, useEffect } from "react";
import MarkdownRenderer from "./MarkdownRenderer";
import GuidedOverlay from "./GuidedOverlay";
import LearnThis from "./LearnThis";
import { 
  BookOpen, Table, Search, MoveRight, Layers, ArrowRight, ShieldCheck, 
  HelpCircle, FileText, CheckCircle, RefreshCw, Sparkles, Copy, Download, Plus, Trash2,
  ChevronRight, ChevronLeft, HelpCircle as QuestionIcon, AlertCircle, PlayCircle, Activity,
  GraduationCap, History
} from "lucide-react";
import { syncRoadmapStatus } from "../utils/roadmap";
import { fetchWithErrorHandling } from "../utils/fetchWithErrorHandling";
import { useAuth } from "../contexts/AuthContext";

interface PICOJson {
  population: string;
  intervention?: string;
  comparison?: string;
  exposure?: string;
  outcome: string;
  framework?: "PICO" | "PEO";
}

interface KanbanItem {
  id: string;
  title: string;
  authors: string;
  year: number;
  abstract: string;
}

interface ColumnData {
  identified: KanbanItem[];
  screen_title: KanbanItem[];
  full_text: KanbanItem[];
  included: KanbanItem[];
}

interface SystematicAssistantProps {
  guidedMode?: boolean;
  activeStep?: number;
  setActiveStep?: (step: number) => void;
}

export default function SystematicAssistant({
  guidedMode = true,
  activeStep = 1,
  setActiveStep
}: SystematicAssistantProps) {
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

  const [activeTab, setActiveTab] = useState<"pico" | "screening" | "templates" | "quality" | "history">("pico");



  // Tab 1: PICO/PEO States
  const [framework, setFramework] = useState<"PICO" | "PEO">("PICO");
  const [question, setQuestion] = useState("");
  const [parsingPico, setParsingPico] = useState(false);
  const [picoResult, setPicoResult] = useState<PICOJson | null>(null);
  const [picoError, setPicoError] = useState<string | null>(null);
  const [database, setDatabase] = useState<"PubMed" | "Scopus">("PubMed");
  const [generatingString, setGeneratingString] = useState(false);
  const [searchStringResult, setSearchStringResult] = useState<{ query: string; count: number } | null>(null);
  const [pastedStatus, setPastedStatus] = useState<string | null>(null);
  const [searchStringError, setSearchStringError] = useState<string | null>(null);

  // Deep Research states
  const [deepResearchMode, setDeepResearchMode] = useState(false);
  const [deepModel, setDeepModel] = useState("Claude 3.5 Sonnet");
  const [deepStage, setDeepStage] = useState<number>(0); // 0: idle, 1-5 active, 6: done
  const [deepRunning, setDeepRunning] = useState(false);
  const [deepError, setDeepError] = useState<string | null>(null);
  const [deepResult, setDeepResult] = useState<{
    queries: string[];
    papersCount: number;
    topPapers: any[];
    report: string;
    verifiedClaims: any[];
  } | null>(null);

  // Learn This mode states
  const [learnThisMode, setLearnThisMode] = useState(false);

  // Animates the progression of 5 deep research pipeline stages
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (deepRunning) {
      setDeepStage(1);
      const startTime = Date.now();
      interval = setInterval(() => {
        const elapsed = (Date.now() - startTime) / 1000;
        if (elapsed < 5) {
          setDeepStage(1);
        } else if (elapsed < 12) {
          setDeepStage(2);
        } else if (elapsed < 20) {
          setDeepStage(3);
        } else if (elapsed < 32) {
          setDeepStage(4);
        } else {
          setDeepStage(5);
        }
      }, 1000);
    } else {
      if (deepStage !== 6) {
        setDeepStage(0);
      }
    }
    return () => clearInterval(interval);
  }, [deepRunning]);

  const handleDeepResearch = async () => {
    if (!question.trim() || deepRunning) return;
    setDeepRunning(true);
    setDeepResult(null);
    setDeepError(null);
    setDeepStage(1);
    try {
      const result = await fetchWithErrorHandling<any>("/api/ai/deep-research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tool: "Literature Research Suite",
          question,
          model: deepModel
        })
      }, accessToken);
      if (!result.success) throw new Error(result.userMessage);
      const data = result.data;
      setDeepResult(data);
      if (data.topPapers && Array.isArray(data.topPapers)) {
        setColumns({
          identified: data.topPapers.map((p: any) => ({
            id: p.id || `scr-${Math.random().toString(36).substring(2, 11)}`,
            title: p.title,
            authors: p.authors || "Unknown Authors",
            year: p.year || new Date().getFullYear(),
            abstract: p.abstract || "No abstract available."
          })),
          screen_title: [],
          full_text: [],
          included: []
        });
        setPrismaIdentified(data.topPapers.length);
        setPrismaScreened(0);
        setPrismaFullSeek(0);
        setPrismaFullAssessed(0);
      }
      setDeepStage(6); // Success
      syncRoadmapStatus("search_literature", "Complete");
    } catch (err: any) {
      console.error(err);
      setDeepError(err.message || "Deep research failed.");
      setDeepStage(0);
    } finally {
      setDeepRunning(false);
    }
  };

  // Tab 1 input edits:
  const [popInput, setPopInput] = useState("");
  const [intInput, setIntInput] = useState("");
  const [compInput, setCompInput] = useState("");
  const [expInput, setExpInput] = useState("");
  const [outInput, setOutInput] = useState("");

  // Tab 2: Screening States
  const [columns, setColumns] = useState<ColumnData>({
    identified: [],
    screen_title: [],
    full_text: [],
    included: []
  });

  // PRISMA Manual Overrides / Interactive node values
  const [prismaIdentified, setPrismaIdentified] = useState(0);
  const [prismaDuplicates, setPrismaDuplicates] = useState(0);
  const [prismaScreened, setPrismaScreened] = useState(0);
  const [prismaExcluded, setPrismaExcluded] = useState(0);
  const [prismaFullSeek, setPrismaFullSeek] = useState(0);
  const [prismaFullAssessed, setPrismaFullAssessed] = useState(0);
  const [prismaFullExcluded, setPrismaFullExcluded] = useState(0);
  const [prismaReason1, setPrismaReason1] = useState("");
  const [prismaReason2, setPrismaReason2] = useState("");
  const [prismaReason3, setPrismaReason3] = useState("");

  // Tab 3: Data Extraction Templates States
  const [extractionTemplateType, setExtractionTemplateType] = useState<"rct" | "cohort" | "qualitative">("rct");

  // Search History States
  interface SearchQueryHistory {
    id: string;
    query: string;
    question: string;
    database: string;
    timestamp: string;
  }
  const [searchHistory, setSearchHistory] = useState<SearchQueryHistory[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("systematic-search-history");
    if (saved) {
      try {
        setSearchHistory(JSON.parse(saved));
      } catch (e) {
        console.error("Failed to parse search history", e);
      }
    }
  }, []);

  const addToHistory = (queryStr: string, questionStr: string, databaseStr: string) => {
    if (!queryStr) return;
    const newItem: SearchQueryHistory = {
      id: "sh-" + Date.now(),
      query: queryStr,
      question: questionStr || "Manual Search Formulation",
      database: databaseStr,
      timestamp: new Date().toLocaleString()
    };
    setSearchHistory(prev => {
      const filtered = prev.filter(item => item.query.trim() !== queryStr.trim());
      const updated = [newItem, ...filtered].slice(0, 20);
      localStorage.setItem("systematic-search-history", JSON.stringify(updated));
      return updated;
    });
  };
  const [extractionAbstract, setExtractionAbstract] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [extractedData, setExtractedData] = useState<any>(null);
  const [extractionError, setExtractionError] = useState<string | null>(null);

  // Manual Template forms initialized empty
  const [rctForm, setRctForm] = useState({
    author_year: "",
    sample_size: "",
    intervention_group: "",
    control_group: "",
    primary_outcomes: "",
    randomization_quote: "",
    blinding_quote: "",
    attrition_rate: ""
  });

  const [cohortForm, setCohortForm] = useState({
    author_year: "",
    cohort_size: "",
    exposure_criteria: "",
    follow_up_duration: "",
    confounding_variables: "",
    main_statistical_findings: "",
    selection_criteria: "",
    comparability_details: ""
  });

  const [qualitativeForm, setQualitativeForm] = useState({
    author_year: "",
    sample_setting: "",
    methodological_framework: "",
    data_collection_method: "",
    themes: [] as { theme: string; description: string }[],
    transcription_quote: "",
    reflexivity_checked: ""
  });

  // Tab 4: Cochrane Quality Assessment States
  const [selectedTool, setSelectedTool] = useState<"RoB 2" | "NOS" | "ROBINS-I">("RoB 2");
  const [abstractText, setAbstractText] = useState("");
  const [assessing, setAssessing] = useState(false);
  const [assessmentResult, setAssessmentResult] = useState<Record<string, { rating: string; rationale: string }> | null>(null);
  const [qualityError, setQualityError] = useState<string | null>(null);

  // Guided Mode Mentor Interactive Explanation states
  const [mentorEvaluation, setMentorEvaluation] = useState<string | null>(null);
  const [loadingMentor, setLoadingMentor] = useState(false);



  const handleParsePico = async () => {
    if (!question.trim()) return;
    setParsingPico(true);
    setPicoResult(null);
    setSearchStringResult(null);
    try {
      const result = await fetchWithErrorHandling<PICOJson>("/api/ai/pico", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, framework })
      }, accessToken);
      if (result.success) {
        const data = result.data;
        setPicoResult(data);
        setPopInput(data.population || "");
        if (framework === "PICO") {
          setIntInput(data.intervention || "");
          setCompInput(data.comparison || "");
        } else {
          setExpInput(data.exposure || "");
        }
        setOutInput(data.outcome || "");
      } else {
        throw new Error(result.userMessage);
      }
    } catch (err: any) {
      console.error(err);
      setPicoError("Failed to parse PICO structure. Please check your question and try again.");
    } finally {
      setParsingPico(false);
    }
  };

  const handleGenerateString = async () => {
    if (!picoResult) return;
    setGeneratingString(true);
    setSearchStringError(null);
    const activeData: PICOJson = framework === "PICO" ? {
      population: popInput,
      intervention: intInput,
      comparison: compInput,
      outcome: outInput,
      framework: "PICO"
    } : {
      population: popInput,
      exposure: expInput,
      outcome: outInput,
      framework: "PEO"
    };

    try {
      const result = await fetchWithErrorHandling<{ search_string: string, search_count: number }>("/api/ai/search-string", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pico_json: activeData, framework, database })
      }, accessToken);
      if (result.success) {
        const data = result.data;
        setSearchStringResult({
          query: data.search_string,
          count: data.search_count
        });
        addToHistory(data.search_string, question, database);
        syncRoadmapStatus("search_literature", "Complete");
      } else {
        throw new Error(result.userMessage);
      }
    } catch (err: any) {
      console.error(err);
      setSearchStringError("Failed to generate search string. Please try again.");
      setSearchStringResult({
        query: "",
        count: 0
      });
    } finally {
      setGeneratingString(false);
    }
  };

  const movePaper = (paperId: string, sourceCol: keyof ColumnData, targetCol: keyof ColumnData) => {
    const paper = columns[sourceCol].find(p => p.id === paperId);
    if (!paper) return;

    const sourceUpdated = columns[sourceCol].filter(p => p.id !== paperId);
    const targetUpdated = [...columns[targetCol], paper];

    const updated = {
      ...columns,
      [sourceCol]: sourceUpdated,
      [targetCol]: targetUpdated
    };

    setColumns(updated);
    
    setPrismaIdentified(updated.identified.length);
    setPrismaScreened(updated.screen_title.length);
    setPrismaFullSeek(updated.full_text.length);
    setPrismaFullAssessed(updated.full_text.length);

    // If student screen paper successfully, mark roadmap stage 3 complete
    syncRoadmapStatus("screen_papers", "Complete");
  };

  const handlePreFillExtractionAI = async () => {
    if (!extractionAbstract.trim()) return;
    setExtracting(true);
    setExtractedData(null);
    setExtractionError(null);
    try {
      const result = await fetchWithErrorHandling<any>("/api/ai/extract-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ abstract: extractionAbstract, templateType: extractionTemplateType })
      }, accessToken);
      if (result.success) {
        const data = result.data;
        setExtractedData(data);
        if (extractionTemplateType === "rct") {
          setRctForm({
            author_year: data.author_year || "",
            sample_size: data.sample_size || "",
            intervention_group: data.intervention_group || "",
            control_group: data.control_group || "",
            primary_outcomes: data.primary_outcomes || "",
            randomization_quote: data.randomization_quote || "",
            blinding_quote: data.blinding_quote || "",
            attrition_rate: data.attrition_rate || ""
          });
        } else if (extractionTemplateType === "cohort") {
          setCohortForm({
            author_year: data.author_year || "",
            cohort_size: data.cohort_size || "",
            exposure_criteria: data.exposure_criteria || "",
            follow_up_duration: data.follow_up_duration || "",
            confounding_variables: data.confounding_variables || "",
            main_statistical_findings: data.main_statistical_findings || "",
            selection_criteria: data.selection_criteria || "",
            comparability_details: data.comparability_details || ""
          });
        }
      } else {
        throw new Error(result.userMessage);
      }
    } catch (err) {
      console.error(err);
      setExtractionError("Data extraction failed. Please try again.");
    } finally {
      setExtracting(false);
    }
  };

  const handleAssessBias = async () => {
    if (!abstractText.trim()) return;
    setAssessing(true);
    setAssessmentResult(null);
    setQualityError(null);
    try {
      const result = await fetchWithErrorHandling<any>("/api/ai/quality", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ abstract: abstractText, tool: selectedTool })
      }, accessToken);
      if (result.success) {
        setAssessmentResult(result.data);
        syncRoadmapStatus("assess_quality", "Complete");
      } else {
        throw new Error(result.userMessage);
      }
    } catch (err: any) {
      console.error(err);
      setQualityError(err.message || "Quality assessment AI service is temporarily offline.");
    } finally {
      setAssessing(false);
    }
  };



  // MENTOR EVALUATIONS (GUIDED INQUIRY FEEDBACK)
  const queryMentor = async (type: "validate_question" | "explain_pico" | "explain_mesh") => {
    setLoadingMentor(true);
    setMentorEvaluation(null);

    let queryPrompt = "";
    if (type === "validate_question") {
      queryPrompt = `The high school student is formulating this research question: "${question || "(Empty question text)"}"
Evaluate this question based on:
1. Specificity (Is the population, intervention, and outcome defined?)
2. Answerability (Can the student test this using secondary meta-analysis or wet-lab methods?)
3. Scope/Feasibility for ISEF/NSRI science fair standards.
4. Suggest a concrete, more academically rigorous alternative rewrite.
Format your answer as direct, helpful peer review remarks. Limit to 3 short bullet points. Do not mention standard AI meta-prompts.`;
    } else if (type === "explain_pico") {
      queryPrompt = `Explain in plain English what the PICO / PEO frameworks are and why structured inquiry is required for a gold-standard systematic review. Define P, I, C, and O briefly with concrete examples.`;
    } else {
      queryPrompt = `Explain what MeSH (Medical Subject Headings) terms are in PubMed and why adding "[Mesh]" is crucial to avoid missing papers compared to text search alone. Give a simple example.`;
    }

    try {
      const result = await fetchWithErrorHandling<{ content: string }>("/api/ai/copilot/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [{ role: "user", content: queryPrompt }],
          context: { activeTab: "systematic" }
        })
      }, accessToken);
      if (result.success) {
        setMentorEvaluation(result.data.content);
        
        // If they checked question, mark roadmap step 1 complete
        if (type === "validate_question" && question.trim()) {
          syncRoadmapStatus("define_question", "Complete");
        }
      } else {
        throw new Error(result.userMessage);
      }
    } catch {
      setMentorEvaluation("Unable to connect to the active AI research assistant. Please try again.");
    } finally {
      setLoadingMentor(false);
    }
  };

  // Force tab sync when step changes in guided mode
  useEffect(() => {
    if (!guidedMode) return;
    if (step === 1 || step === 2) {
      setActiveTab("pico");
    } else if (step === 3) {
      setActiveTab("pico");
    } else if (step === 4) {
      setActiveTab("screening");
    } else if (step === 5) {
      setActiveTab("quality");
    }
  }, [step, guidedMode]);

  return (
    <div className="space-y-6">
      <GuidedOverlay
        toolKey="systematic_review"
        title="Search the Literature"
        description="Search and filter scientific articles using structured research questions and search terms. Designed for students who need to do systematically structured reviews without getting lost."
        steps={[
          "Structure your research question using simple cards to organize your topics (Participants, Interventions, Outcomes).",
          "Compile keywords into search strings using connectors like AND, OR, and NOT (Boolean search connectors).",
          "Filter matching studies step-by-step to build a transparent selection flow diagram for your paper."
        ]}
        onDismiss={() => {}}
        iconSvg={(
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-8 h-8 text-[#c4b5fd]">
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        )}
      />

      {/* Console header — brass corner brackets instead of a generic card */}
      <div className="relative border border-nt-border bg-nt-surface px-6 py-5">
        <span className="absolute -top-px -left-px w-3 h-3 border-t-2 border-l-2 border-[#8b5cf6]" />
        <span className="absolute -top-px -right-px w-3 h-3 border-t-2 border-r-2 border-[#8b5cf6]" />
        <span className="absolute -bottom-px -left-px w-3 h-3 border-b-2 border-l-2 border-[#8b5cf6]" />
        <span className="absolute -bottom-px -right-px w-3 h-3 border-b-2 border-r-2 border-[#8b5cf6]" />
        <p className="text-[13px] font-mono font-bold tracking-widest text-[#8b5cf6] flex items-center gap-1.5 mb-1.5">
          <Search className="w-3 h-3" /> Module — Search Literature
        </p>
        <h2 className="text-2xl font-black text-nt-text font-display tracking-tight">
          Sonar Array
        </h2>
        <p className="text-nt-text-sec text-sm mt-1 leading-relaxed max-w-2xl">
          Structure your question with PICO/PEO, generate a PubMed-ready Boolean search string, screen results through a PRISMA pipeline, and assess study quality — all in one console.
        </p>
      </div>

      {/* LEARN THIS MODE TOGGLE */}
      <div className="flex items-center justify-between bg-[#1f1634] border-2 border-[#322154] p-4">
        <div className="flex items-center gap-2">
          <GraduationCap className="w-4 h-4 text-[#8b5cf6]" />
          <span className="text-base font-bold text-white">Learn This Mode</span>
        </div>
        <button
          onClick={() => setLearnThisMode(!learnThisMode)}
          className={`px-3 py-1.5 text-sm font-mono font-bold transition-all ${
            learnThisMode 
              ? "bg-[#8b5cf6] text-black" 
              : "bg-[#0a080f] text-[#8b5cf6] hover:text-white border border-[#322154]"
          }`}
        >
          {learnThisMode ? "Active" : "Enable"}
        </button>
      </div>

      {/* LEARN THIS COMPONENT */}
      {learnThisMode && (
        <LearnThis
          toolName="Systematic Review"
          toolSystemPrompt="You are an expert in systematic literature reviews, PICO/PEO frameworks, PRISMA methodology, and evidence synthesis. Teach students how to structure research questions, build search strings, screen papers, and assess study quality."
          onDismiss={() => setLearnThisMode(false)}
        />
      )}
      
      {/* GUIDED MODE NAVIGATION STEPS FOR SYSTEMATIC REVIEW */}
      {guidedMode && (
        <div className="bg-[#1f1634] border-2 border-[#322154] p-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#322154] pb-4">
            
            <div className="space-y-1">
              <span className="text-[12px] font-mono font-black text-nt-primary tracking-widest">
                Scaffolded Inquiry Module · STEP {step} OF 5
              </span>
              <h3 className="text-base font-bold text-white font-display">
                {step === 1 && "Formulate Your Research Query"}
                {step === 2 && "Structure the PICO Framework"}
                {step === 3 && "Synthesise Academic Search Syntax"}
                {step === 4 && "Interactively Screen Identified Papers"}
                {step === 5 && "Assess Quality & Risk of Bias"}
              </h3>
            </div>

            {/* Stepper Buttons */}
            <div className="flex items-center gap-2">
              <button
                disabled={step === 1}
                onClick={() => setStep(step - 1)}
                className="p-1 px-3 bg-[#322154] border border-[#322154] hover:border-nt-primary text-sm font-mono font-bold transition-all flex items-center gap-1 cursor-pointer disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Prev
              </button>
              <button
                disabled={step === 5}
                onClick={() => setStep(step + 1)}
                className="p-1 px-3 bg-nt-primary text-black hover:bg-nt-primary/95 text-sm font-mono font-bold transition-all flex items-center gap-1 cursor-pointer disabled:opacity-40"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

          </div>

          {/* Stepper Node Visuals / Progress Bar */}
          <div className="pt-4 space-y-4">
            {/* Real Horizontal line connector progress bar */}
            <div className="relative flex items-center justify-between px-4">
              {/* Background grey line */}
              <div className="absolute top-1/2 left-4 right-4 h-1 bg-[#322154] -translate-y-1/2 z-0"></div>
              {/* Highlighted progress line */}
              <div 
                className="absolute top-1/2 left-4 h-1 bg-nt-primary -translate-y-1/2 z-0 transition-all duration-300"
                style={{ width: `${((step - 1) / 4) * 94}%` }}
              ></div>
              
              {[
                { num: 1, name: "Question Focus" },
                { num: 2, name: "PICO Variables" },
                { num: 3, name: "Search Logic" },
                { num: 4, name: "Kanban Screen" },
                { num: 5, name: "Bias Assessment" }
              ].map((v) => {
                const isActive = v.num === step;
                const isPast = v.num < step;
                return (
                  <button
                    key={v.num}
                    onClick={() => setStep(v.num)}
                    className="relative z-10 flex flex-col items-center group focus:outline-none cursor-pointer"
                  >
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold font-mono text-sm border-2 transition-all ${
                      isActive 
                        ? "bg-[#1f1634] border-nt-primary text-[#8b5cf6]" 
                        : isPast 
                          ? "bg-nt-primary border-nt-primary text-black" 
                          : "bg-[#0a080f] border-[#322154] text-nt-text-muted"
                    }`}>
                      {v.num}
                    </div>
                    <span className={`absolute top-10 text-[12px] font-mono font-bold tracking-wider text-center whitespace-nowrap hidden md:block ${
                      isActive ? "text-nt-primary font-bold" : "text-nt-text-muted"
                    }`}>
                      {v.name}
                    </span>
                  </button>
                );
              })}
            </div>
            {/* Visual spacer on desktop to make room for absolute text labels */}
            <div className="h-6 hidden md:block"></div>
          </div>
        </div>
      )}

      {/* STANDARD NAVIGATION TABS (Visible only when Guided Mode is OFF) */}
      {!guidedMode && (
        <div className="flex border-b border-[#322154] select-none text-sm font-mono font-bold tracking-wider overflow-x-auto">
          {[
            { id: "pico", title: "PICO Generator & Search Strategy", icon: Table },
            { id: "screening", title: "Study Screening (PRISMA Kanban)", icon: Layers },
            { id: "templates", title: "Cochrane Study Extraction Grid", icon: FileText },
            { id: "quality", title: "Risk of Bias Assessment (RoB 2)", icon: ShieldCheck },
            { id: "history", title: "Search History", icon: History }
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`py-3 px-5 border-b-2 font-mono text-sm  flex items-center gap-2 transition-all hover:text-white ${
                  active
                    ? "border-nt-primary text-white bg-[#1f1634]"
                    : "border-transparent text-nt-text-sec"
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? "text-nt-primary" : "text-[rgba(196,181,253,0.5)]"}`} />
                {tab.title}
              </button>
            );
          })}
        </div>
      )}

      {/* STEP 1: DEFINE QUESTION (GUIDED ONLY) */}
      {guidedMode && step === 1 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-fade-in text-left">
          
          {/* Scientific Mentor Panel */}
          <div className="lg:col-span-5 bg-[#1f1634] border-2 border-[#322154] p-5 space-y-4">
            <div className="flex items-start gap-2 text-nt-brass mb-1">
              <Sparkles className="w-4 h-4 text-nt-primary mt-0.5" />
              <h4 className="text-sm font-bold font-mono tracking-widest text-[#c4b5fd]">
                Scientific Mentor Briefing
              </h4>
            </div>

            <p className="text-sm text-[#8b5cf6] leading-relaxed">
              A robust systematic review begins with a highly specific, focused question. A common pitfall is proposing broad, descriptive labels like <em className="text-white">"Does pollution cause bronchitis?"</em>.
            </p>
            <p className="text-sm text-[#8b5cf6] leading-relaxed">
              Instead, define your study using specific parameters: the exact exposure limits, a cohort of age ranges, and quantitative spirometric measurement protocols.
            </p>

            <div className="bg-[#0a080f] border border-[#322154] p-3 text-[14px] space-y-2 leading-relaxed">
              <strong className="text-nt-brass block text-[13px]">Recommended Scaffolded Template:</strong>
              <span className="text-white block font-sans italic">
                "Does environmental [Atmospheric Exposure Parameter] increase the risk of [Specific Bronchial Diagnosis] in [Target Pediatric Age Cohort] compared to [Defined Background Baseline Controls]?"
              </span>
            </div>
          </div>

          {/* Action workspace */}
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-[#1f1634] border-2 border-[#322154] p-6 space-y-4">
              <div className="space-y-1.5">
                <label className="block text-sm font-mono font-black text-[#c4b5fd]">
                  Specify your active research hypothesis/question:
                </label>
                <textarea
                  rows={4}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="e.g. Does bedroom HEPA filtration compared to standard HVAC ventilation decrease the yearly incidence of asthma exacerbations in teenage patients?"
                  className="w-full bg-[#0a080f] border border-[#322154] rounded p-3 text-sm text-white placeholder-nt-text-muted focus:outline-none focus:border-nt-primary font-sans leading-relaxed"
                />
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => queryMentor("validate_question")}
                  disabled={loadingMentor || !question.trim()}
                  className="flex-1 py-2.5 px-4 bg-nt-primary hover:bg-nt-primary/90 text-black font-bold text-sm tracking-wider flex items-center justify-center gap-1.5 disabled:opacity-45"
                >
                  {loadingMentor ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      Analyzing research parameters...
                    </>
                  ) : (
                    <>
                      <CheckCircle className="w-4 h-4" />
                      Is my question good?
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent("open-helix", { detail: { question: "Help me evaluate if my research question is high-school or junior-peer level." } }))}
                  className="py-2.5 px-4 bg-[#a3e635]/10 border border-[#a3e635]/40 text-[#a3e635] hover:bg-[#a3e635]/20 font-bold text-sm tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <GraduationCap className="w-4 h-4" />
                  Ask Mentor
                </button>
              </div>
            </div>

            {/* Live Mentor Feedback box */}
            {mentorEvaluation && (
              <div className="bg-[#1f1634] border border-[#a3e635]/40 p-5 rounded-lg space-y-2 text-sm border-l-4 border-l-nt-brass animate-fade-in">
                <div className="flex items-center gap-1.5 font-bold text-[#a3e635] font-mono text-[13px]">
                  <Activity className="w-4 h-4" />
                  Academic Assessment Coordinates
                </div>
                <div className="text-[#c4b5fd] leading-relaxed whitespace-pre-wrap select-text font-sans mt-2">
                  {mentorEvaluation}
                </div>
              </div>
            )}

          </div>

        </div>
      )}

      {/* STEP 2: PICO VARIABLE SPECIFICATION (GUIDED ONLY) */}
      {guidedMode && step === 2 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-fade-in text-left">
          
          <div className="lg:col-span-5 bg-[#1f1634] border-2 border-[#322154] p-5 space-y-4">
            <div className="flex items-start gap-2 text-[#8b5cf6] mb-1">
              <Table className="w-4.5 h-4.5 text-nt-primary" />
              <h4 className="text-sm font-bold font-mono tracking-widest text-white">
                The PICO Framework Scaffold
              </h4>
            </div>

            <p className="text-sm text-[#8b5cf6] leading-relaxed">
              Once you have defined your query, you must slice it into structurally testable coordinates:
            </p>
            <ul className="text-[14px] text-[#8b5cf6] space-y-1.5 pl-3 border-l border-[#322154]">
              <li><strong>P (Population)</strong>: Who are the subjects (e.g. pediatric patients)?</li>
              <li><strong>I (Intervention)</strong>: What therapeutic variable is enforced (e.g. active HEPA filters)?</li>
              <li><strong>C (Comparison)</strong>: What acts as controls (e.g. passive HVAC loop)?</li>
              <li><strong>O (Outcome)</strong>: What metrics measure treatment (e.g. spirometric FEV1 ratios)?</li>
            </ul>

            <div className="flex gap-2 w-full">
              <button
                onClick={() => queryMentor("explain_pico")}
                disabled={loadingMentor}
                className="flex-1 py-2 bg-[#322154] border border-[#322154] hover:border-nt-primary text-[#c4b5fd] hover:text-nt-primary text-[13px] font-mono font-bold transition-all"
              >
                Why does PICO matter?
              </button>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent("open-helix", { detail: { question: "How do I build a search query string?" } }))}
                className="py-2 px-3 bg-[#a3e635]/10 border border-[#a3e635]/40 text-[#a3e635] hover:bg-[#a3e635]/20 font-bold text-[13px] font-mono transition-all flex items-center justify-center gap-1 cursor-pointer"
              >
                <GraduationCap className="w-3.5 h-3.5" />
                Ask Mentor
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-4">
            
            <div className="bg-[#1f1634] border-2 border-[#322154] p-6 space-y-4">
              <span className="text-[12px] font-mono text-[#8b5cf6] block">
                Target question: "{question || "Pre-fill active benchmarking question..."}"
              </span>

              <div className="flex justify-between items-center bg-[#0a080f] p-2 border border-[#322154]">
                <div className="flex items-center gap-1.5 text-sm text-[#c4b5fd] font-mono font-bold">
                  <span>FRAMEWORK TYPE:</span>
                  <select
                    value={framework}
                    onChange={(e) => setFramework(e.target.value as any)}
                    className="bg-transparent border-none text-nt-primary text-sm font-bold font-mono focus:outline-none focus:ring-0 cursor-pointer"
                  >
                    <option value="PICO">PICO (Clinical Interventions)</option>
                    <option value="PEO">PEO (Environmental Exposures)</option>
                  </select>
                </div>
              </div>

              <button
                onClick={handleParsePico}
                disabled={parsingPico || !question.trim()}
                className="w-full py-2.5 bg-nt-primary hover:bg-nt-primary/90 text-black font-black text-sm tracking-wider flex items-center justify-center gap-1.5 disabled:opacity-45"
              >
                {parsingPico ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-black" />
                    Segmenting thematic variables...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-black" />
                    Extract PICO Coordinates via AI
                  </>
                )}
              </button>

              {/* Editable PICO grid representation */}
              {picoResult && (
                <div className="space-y-3.5 pt-2 animate-fade-in">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                    <div className="space-y-1 p-2.5 bg-[#0a080f] border border-[#322154]">
                      <span className="text-[12px] font-mono font-bold text-nt-primary tracking-wider block">Population (P)</span>
                      <input type="text" value={popInput} onChange={(e) => setPopInput(e.target.value)} className="w-full bg-transparent border-none text-[#c4b5fd] text-[14px] focus:outline-none focus:ring-0 mt-0.5" />
                    </div>

                    {framework === "PICO" ? (
                      <>
                        <div className="space-y-1 p-2.5 bg-[#0a080f] border border-[#322154]">
                          <span className="text-[12px] font-mono font-bold text-nt-primary tracking-wider block">Intervention (I)</span>
                          <input type="text" value={intInput} onChange={(e) => setIntInput(e.target.value)} className="w-full bg-transparent border-none text-[#c4b5fd] text-[14px] focus:outline-none focus:ring-0 mt-0.5" />
                        </div>
                        <div className="space-y-1 p-2.5 bg-[#0a080f] border border-[#322154]">
                          <span className="text-[12px] font-mono font-bold text-nt-primary tracking-wider block">Comparison (C)</span>
                          <input type="text" value={compInput} onChange={(e) => setCompInput(e.target.value)} className="w-full bg-transparent border-none text-[#c4b5fd] text-[14px] focus:outline-none focus:ring-0 mt-0.5" />
                        </div>
                      </>
                    ) : (
                      <div className="space-y-1 p-2.5 bg-[#0a080f] border border-[#322154]">
                        <span className="text-[12px] font-mono font-bold text-nt-primary tracking-wider block">Exposure (E)</span>
                        <input type="text" value={expInput} onChange={(e) => setExpInput(e.target.value)} className="w-full bg-transparent border-none text-[#c4b5fd] text-[14px] focus:outline-none focus:ring-0 mt-0.5" />
                      </div>
                    )}

                    <div className="space-y-1 p-2.5 bg-[#0a080f] border border-[#322154] md:col-span-2">
                      <span className="text-[12px] font-mono font-bold text-nt-primary tracking-wider block">Measured Outcome (O)</span>
                      <input type="text" value={outInput} onChange={(e) => setOutInput(e.target.value)} className="w-full bg-transparent border-none text-[#c4b5fd] text-[14px] focus:outline-none focus:ring-0 mt-0.5" />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {mentorEvaluation && (
              <div className="bg-[#1f1634] border border-[#322154] p-5 rounded-lg text-sm leading-relaxed animate-fade-in select-text text-[#c4b5fd]">
                {mentorEvaluation}
              </div>
            )}

          </div>

        </div>
      )}

      {/* STEP 3: SEARCH STRATEGIST (GUIDED ONLY) */}
      {guidedMode && step === 3 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-fade-in text-left">
          
          <div className="lg:col-span-5 bg-[#1f1634] border-2 border-[#322154] p-5 space-y-4">
            <div className="flex items-start gap-2 text-nt-primary mb-1">
              <Search className="w-4.5 h-4.5" />
              <h4 className="text-sm font-bold font-mono tracking-widest text-white">
                PubMed MeSH Search Logic
              </h4>
            </div>

            <p className="text-sm text-[#8b5cf6] leading-relaxed">
              Databases like PubMed do not read standard English sentences. To conduct a certified review, you must formulate logical Boolean queries linking indexed Medical Subject Headings (MeSH).
            </p>
            <p className="text-sm text-[#8b5cf6] leading-relaxed">
              If search strings lack precise groupings of brackets and quotes, the algorithm will either flood you with 50,000 noise coordinates, or return nothing at all.
            </p>

            <div className="flex gap-2 w-full">
              <button
                onClick={() => queryMentor("explain_mesh")}
                disabled={loadingMentor}
                className="flex-1 py-2 bg-[#322154] border border-[#322154] hover:border-nt-primary text-[#c4b5fd] hover:text-nt-primary text-[13px] font-mono font-bold transition-all"
              >
                What are MeSH terms?
              </button>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent("open-helix", { detail: { question: "What are MeSH terms?" } }))}
                className="py-2 px-3 bg-[#a3e635]/10 border border-[#a3e635]/40 text-[#a3e635] hover:bg-[#a3e635]/20 font-bold text-[13px] font-mono transition-all flex items-center justify-center gap-1 cursor-pointer"
              >
                <GraduationCap className="w-3.5 h-3.5" />
                Ask Mentor
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-4">
            
            <div className="bg-[#1f1634] border-2 border-[#322154] p-6 space-y-4">
              <span className="text-[13px] font-mono text-[#8b5cf6] block">Search Configuration</span>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[12px] font-mono font-bold text-nt-text-muted ">Target Library Engine</label>
                  <select value={database} onChange={(e) => setDatabase(e.target.value as any)} className="w-full bg-[#0a080f] border border-[#322154] p-2 text-sm text-nt-primary font-mono focus:outline-none focus:border-nt-primary">
                    <option value="PubMed">PubMed Central (Medline)</option>
                    <option value="Scopus">Elsevier Scopus Index</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[12px] font-mono font-bold text-nt-text-muted ">Verification Mode</label>
                  <div className="p-2 bg-[#0a080f] border border-[#322154] text-[13px] text-emerald-400 font-mono tracking-wider font-bold">
                    SYSTEMATIC PROTOCOL STRICT
                  </div>
                </div>
              </div>

              <button
                onClick={handleGenerateString}
                disabled={generatingString || !picoResult}
                className="w-full py-2.5 bg-nt-primary hover:bg-nt-primary/90 text-black font-black text-sm tracking-wider flex items-center justify-center gap-1.5 disabled:opacity-45"
              >
                {generatingString ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-black" />
                    Transmitting logic variables...
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-4 h-4 text-black" />
                    Generate PubMed Search String Coordinates
                  </>
                )}
              </button>

              {searchStringResult && (
                <div className="space-y-3.5 pt-2 animate-fade-in border-t border-[#322154]">
                  <div className="bg-[#0a080f] border border-[#322154] p-3 space-y-2 text-sm">
                    <span className="text-[12px] font-mono font-bold text-[#8b5cf6] block">Calculated Search Operator Syntax</span>
                    <p className="text-[#c4b5fd] font-mono text-[13px] bg-[#322154] p-2 border border-[#322154] select-all break-all overflow-y-auto max-h-[80px]">
                      {searchStringResult.query}
                    </p>
                    <div className="flex justify-between text-[13px] font-mono font-bold text-nt-primary pt-1">
                      <span>VERIFIED RESULTS: {searchStringResult.count} EXCLUSIONS FOUND</span>
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(searchStringResult.query);
                          setPastedStatus("Search query copied for external NCBI reference!");
                          setTimeout(() => setPastedStatus(null), 3000);
                        }}
                        className="text-white hover:text-nt-primary flex items-center gap-1.5 focus:outline-none"
                      >
                        <Copy className="w-3 h-3" /> Copy String
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {pastedStatus && (
              <div className="p-3 bg-nt-primary/10 border border-nt-primary/20 text-nt-primary text-sm rounded flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-nt-primary" />
                {pastedStatus}
              </div>
            )}

            {mentorEvaluation && (
              <div className="bg-[#1f1634] border border-[#322154] p-5 rounded-lg text-sm leading-relaxed text-[#c4b5fd] select-text">
                {mentorEvaluation}
              </div>
            )}

          </div>

        </div>
      )}

      {/* STEP 4: PAPER SCREENING KANBAN BOARD (GUIDED ONLY) */}
      {guidedMode && step === 4 && (
        <div className="space-y-4 animate-fade-in text-left">
          
          <div className="bg-[#1f1634] border-2 border-[#322154] p-5 space-y-2">
            <h4 className="text-sm font-bold font-mono tracking-widest text-[#c4b5fd] flex items-center gap-1.5">
              <Layers className="w-4.5 h-4.5 text-nt-primary" />
              PRISMA Literature Screening Stage
            </h4>
            <p className="text-sm text-[#8b5cf6] leading-relaxed">
              Excellent! Your PubMed queries resolved several papers. Now, let's screen them using the PRISMA systematic pipeline.
              Screen papers by dragging or clicking on them to move them across columns based on their <strong>Titles and Abstracts</strong>. Complete the screening stage by dragging at least one paper to <strong className="text-nt-primary">Full-text / Included</strong>!
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {(["identified", "screen_title", "full_text", "included"] as const).map((colName) => {
              const items = columns[colName];
              const colLabel = 
                colName === "identified" ? "Step 1: Identified" :
                colName === "screen_title" ? "Step 2: Title & Abstract" :
                colName === "full_text" ? "Step 3: Full-Text audit" :
                "Step 4: Included RCTs";
              
              return (
                <div key={colName} className="bg-[#1f1634] border-2 border-[#322154] p-3 space-y-3 flex flex-col min-h-[300px]">
                  <div className="border-b border-[#322154] pb-2">
                    <span className="text-[13px] font-mono font-black text-[#c4b5fd] block">{colLabel}</span>
                    <span className="text-[12px] font-mono text-[#8b5cf6] block">N = {items.length} records</span>
                  </div>

                  <div className="flex-1 space-y-2.5 overflow-y-auto select-none">
                    {items.length === 0 && (
                      <div className="flex flex-col items-center justify-center h-full text-center p-4 border border-dashed border-[#322154]/50 rounded bg-[#0a080f]/40 text-nt-text-muted font-sans min-h-[180px]">
                        <AlertCircle className="w-4 h-4 mb-1 text-nt-text-muted" />
                        <p className="text-[13px] font-medium leading-relaxed">No papers inside column</p>
                        {colName === "identified" && (
                          <p className="text-[12px] text-[#8b5cf6]/60 mt-1">Execute "Synthesize with Deep Research" in Tab 1 to harvest real literature!</p>
                        )}
                      </div>
                    )}
                    {items.map((item) => (
                      <div key={item.id} className="bg-[#0a080f] border border-[#322154] p-2.5 space-y-2 hover:border-nt-primary/30 transition-all cursor-grab active:cursor-grabbing">
                        <div className="text-[14px] font-bold text-white font-display leading-tight">{item.title}</div>
                        <p className="text-[12px] text-[#8b5cf6] line-clamp-2 leading-relaxed">{item.abstract}</p>
                        
                        <div className="flex flex-wrap gap-1.5 pt-1.5 border-t border-[#322154]/50">
                          {colName !== "included" && (
                            <button
                              onClick={() => {
                                const nextCol = 
                                  colName === "identified" ? "screen_title" :
                                  colName === "screen_title" ? "full_text" : "included";
                                movePaper(item.id, colName, nextCol);
                              }}
                              className="text-[11px] font-mono font-bold bg-nt-primary/10 text-nt-primary border border-nt-primary/20 px-1.5 py-0.5 hover:bg-nt-primary/20 focus:outline-none"
                            >
                              Approve Screen
                            </button>
                          )}
                          {colName !== "identified" && (
                            <button
                              onClick={() => {
                                const prevCol = 
                                  colName === "included" ? "full_text" :
                                  colName === "full_text" ? "screen_title" : "identified";
                                movePaper(item.id, colName, prevCol);
                              }}
                              className="text-[11px] font-mono font-bold bg-red-500/10 text-red-400 border border-red-500/20 px-1.5 py-0.5 hover:bg-red-500/20 focus:outline-none"
                            >
                              Reject/Revert
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

        </div>
      )}

      {/* STEP 5: QUALITY BIAS ASSESSMENT (GUIDED ONLY) */}
      {guidedMode && step === 5 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-fade-in text-left">
          
          <div className="lg:col-span-5 bg-[#1f1634] border-2 border-[#322154] p-5 space-y-4">
            <div className="flex items-start gap-2 text-nt-primary mb-1">
              <ShieldCheck className="w-4.5 h-4.5" />
              <h4 className="text-sm font-bold font-mono tracking-widest text-[#c4b5fd]">
                Cochrane Risk of Bias Tool
              </h4>
            </div>

            <p className="text-sm text-[#8b5cf6] leading-relaxed">
              Clinical research is not perfect. Students must rigorously assess the potential <strong>"Risk of Bias"</strong>. The Cochrane RoB 2 tool assesses randomized trials across 5 critical domains:
            </p>
            
            <ol className="text-[14px] text-[#8b5cf6] space-y-1.5 pl-3 border-l border-[#322154]">
              <li><strong>Domain 1</strong>: Bias arising from the randomization sequence.</li>
              <li><strong>Domain 2</strong>: Bias due to deviations from intended intervention cells.</li>
              <li><strong>Domain 3</strong>: Bias due to missing outcomes or selective dropouts.</li>
              <li><strong>Domain 4</strong>: Bias in measurement (lack of blinding masks on staff).</li>
              <li><strong>Domain 5</strong>: Bias in report selections matching registrations.</li>
            </ol>
          </div>

          <div className="lg:col-span-7 space-y-4 border-t border-[#322154] lg:border-t-0 lg:pt-0 pt-4">
            
            <div className="bg-[#1f1634] border-2 border-[#322154] p-5 space-y-4">
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-nt-text-muted ">
                  Assessment standard
                </label>
                <select
                  value={selectedTool}
                  onChange={(e) => setSelectedTool(e.target.value as any)}
                  className="w-full bg-[#0a080f] border border-[#322154] rounded py-2.5 px-3 text-sm text-nt-primary focus:outline-none focus:border-nt-primary"
                >
                  <option value="RoB 2">RoB 2 (Cochrane Randomized Trials)</option>
                  <option value="NOS">Newcastle-Ottawa Scale (NOS - Observational)</option>
                </select>
              </div>

              {(() => {
                const allPapers = [
                  ...columns.included.map(p => ({ ...p, col: "Included" })),
                  ...columns.full_text.map(p => ({ ...p, col: "Full-Text" })),
                  ...columns.screen_title.map(p => ({ ...p, col: "Screen Title" })),
                  ...columns.identified.map(p => ({ ...p, col: "Identified" }))
                ];
                if (allPapers.length === 0) return null;
                return (
                  <div className="space-y-1.5">
                    <label className="block text-sm font-semibold text-nt-text-muted ">
                      Load screened paper abstract
                    </label>
                    <select
                      onChange={(e) => {
                        const found = allPapers.find(p => p.id === e.target.value);
                        if (found) setAbstractText(found.abstract);
                      }}
                      defaultValue=""
                      className="w-full bg-[#0a080f] border border-[#322154] rounded py-2 px-3 text-sm text-white focus:outline-none focus:border-nt-primary"
                    >
                      <option value="" disabled>-- Select a paper from screening --</option>
                      {allPapers.map((p) => (
                        <option key={p.id} value={p.id}>
                          [{p.col}] {p.title.substring(0, 45)}... ({p.authors.split(",")[0]}, {p.year})
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })()}

              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-nt-text-muted ">
                  Verbatim abstract methodology excerpt:
                </label>
                <textarea
                  rows={4}
                  value={abstractText}
                  onChange={(e) => setAbstractText(e.target.value)}
                  placeholder="Paste paper methodology to verify randomized sequence controls..."
                  className="w-full bg-[#0a080f] border border-[#322154] rounded p-3 text-sm text-white placeholder-nt-text-muted focus:outline-none focus:border-nt-primary font-sans leading-relaxed"
                />
              </div>

              <button
                onClick={handleAssessBias}
                disabled={assessing || !abstractText.trim()}
                className="w-full py-2.5 px-4 bg-nt-primary hover:bg-nt-primary/90 text-black font-black text-sm tracking-wider flex items-center justify-center gap-1.5 disabled:opacity-45"
              >
                {assessing ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-black" />
                    Auditing bias sequences...
                  </>
                ) : (
                  <>
                    <FileText className="w-4 h-4 text-black" />
                    Verify Quality & Assess Bias Risk
                  </>
                )}
              </button>
            </div>

            {qualityError && (
              <div className="bg-[#1f1634] border border-[#322154] p-5 rounded-lg space-y-2 animate-fade-in text-rose-400 text-sm">
                <h3 className="font-bold border-b border-[#322154] pb-2 text-rose-300 font-mono text-[12px] tracking-widest flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-rose-400" />
                  Quality Assessment Failed
                </h3>
                <p className="leading-relaxed">{qualityError}</p>
              </div>
            )}

            {assessmentResult && (
              <div className="bg-[#1f1634] border border-[#322154] p-5 rounded-lg space-y-4 animate-fade-in text-sm leading-relaxed text-[#c4b5fd]">
                <div className="font-bold border-b border-[#322154] pb-2 font-mono text-[12px] tracking-widest text-[#a3e635]">
                  Cochrane Risk Grid Generated
                </div>
                {Object.entries(assessmentResult).map(([domain, obj]) => {
                  const isHigh = obj.rating.includes("High");
                  const isSome = obj.rating.includes("Some") || obj.rating.includes("Moderate");
                  
                  return (
                    <div key={domain} className="p-3 bg-[#0a080f] border border-[#322154] space-y-1">
                      <div className="flex justify-between items-start gap-4 text-sm font-sans text-left">
                        <strong className="text-white font-medium leading-snug">{domain}</strong>
                        <span className={`px-2 py-0.5 text-[11px] font-bold tracking-wider ${
                          isHigh ? "bg-rose-500/10 text-rose-400 border border-rose-500/20" :
                          isSome ? "bg-amber-500/10 text-amber-500 border border-amber-500/20" :
                          "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                        }`}>
                          {obj.rating}
                        </span>
                      </div>
                      <p className="text-[#8b5cf6] text-[13px] text-left leading-relaxed">{obj.rationale}</p>
                    </div>
                  );
                })}
              </div>
            )}

          </div>

        </div>
      )}

      {/* STANDARD OFF-MODE RENDER (ORIGINAL FULL PAGE TABS) */}
      {!guidedMode && (
        <>
          {/* TAB 1: PICO VIEW */}
          {activeTab === "pico" && (
            <div className="space-y-6 animate-fade-in text-left">
              {/* Dual Mode Switcher */}
              <div className="flex border border-[#322154] bg-[#0a080f] rounded p-1 max-w-md select-none">
                <button 
                  onClick={() => setDeepResearchMode(false)}
                  className={`flex-1 py-1.5 text-center font-mono text-[13px] font-bold transition-all cursor-pointer ${
                    !deepResearchMode 
                      ? "bg-nt-primary text-black rounded shadow font-black" 
                      : "text-nt-text-muted hover:text-white"
                  }`}
                >
                  Standard PICO Builder
                </button>
                <button 
                  onClick={() => setDeepResearchMode(true)}
                  className={`flex-1 py-1.5 text-center font-mono text-[13px] font-bold transition-all cursor-pointer ${
                    deepResearchMode 
                      ? "bg-nt-primary text-black rounded shadow font-black" 
                      : "text-nt-text-muted hover:text-white"
                  }`}
                >
                  Deep Research (Literature Suite)
                </button>
              </div>

              {!deepResearchMode ? (
                /* STANDARD PICO MODE */
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div id="pico-form-container" className="lg:col-span-5 bg-[#1f1634] border-2 border-[#322154] p-5 space-y-4 h-fit">
                    <h3 className="font-semibold text-base text-white flex items-center gap-1.5 pb-2 border-b border-[#322154]">
                      <Table className="w-4.5 h-4.5 text-nt-primary" />
                      PICO Segmenter
                    </h3>

                    <div className="space-y-1.5 text-sm">
                      <label className="font-semibold text-nt-text-muted ">Framework</label>
                      <select value={framework} onChange={(e) => setFramework(e.target.value as any)} className="w-full bg-[#0a080f] border border-[#322154] rounded p-2 text-sm text-white">
                        <option value="PICO">PICO (Therapeutic Outcomes)</option>
                        <option value="PEO">PEO (Exposure Signatures)</option>
                      </select>
                    </div>

                    <div className="space-y-1.5 text-sm">
                      <div className="flex justify-between items-center">
                        <label className="font-semibold text-nt-text-muted ">Interactive Query Input</label>
                      </div>
                      <textarea rows={4} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Formulate clinical query..." className="w-full bg-[#0a080f] border border-[#322154] rounded p-2.5 text-sm text-white" />
                    </div>

                    <button onClick={handleParsePico} disabled={parsingPico || !question.trim()} className="w-full py-2 bg-nt-primary text-black font-bold text-sm tracking-wider flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer">
                      {parsingPico ? <RefreshCw className="w-4 h-4 animate-spin text-black" /> : "Deconstruct Query Coordinates"}
                    </button>
                  </div>

                  <div className="lg:col-span-7 space-y-4">
                    {picoResult ? (
                      <div className="bg-[#1f1634] border-2 border-[#322154] p-5 space-y-4 animate-fade-in text-sm">
                        <h3 className="font-bold border-b border-[#322154] pb-2 text-white">Thematic Extracted Segments</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <label className="text-[13px] font-bold text-nt-text-muted ">Population (P)</label>
                            <input type="text" value={popInput} onChange={(e) => setPopInput(e.target.value)} className="w-full bg-[#0a080f] border border-[#322154] p-2 mt-1 rounded text-white" />
                          </div>
                          {framework === "PICO" ? (
                            <>
                              <div>
                                <label className="text-[13px] font-bold text-nt-text-muted ">Intervention (I)</label>
                                <input type="text" value={intInput} onChange={(e) => setIntInput(e.target.value)} className="w-full bg-[#0a080f] border border-[#322154] p-2 mt-1 rounded text-white" />
                              </div>
                              <div>
                                <label className="text-[13px] font-bold text-nt-text-muted ">Comparison (C)</label>
                                <input type="text" value={compInput} onChange={(e) => setCompInput(e.target.value)} className="w-full bg-[#0a080f] border border-[#322154] p-2 mt-1 rounded text-white" />
                              </div>
                            </>
                          ) : (
                            <div>
                              <label className="text-[13px] font-bold text-nt-text-muted ">Exposure (E)</label>
                              <input type="text" value={expInput} onChange={(e) => setExpInput(e.target.value)} className="w-full bg-[#0a080f] border border-[#322154] p-2 mt-1 rounded text-white" />
                            </div>
                          )}
                          <div className="col-span-2">
                            <label className="text-[13px] font-bold text-nt-text-muted ">Outcome (O)</label>
                            <input type="text" value={outInput} onChange={(e) => setOutInput(e.target.value)} className="w-full bg-[#0a080f] border border-[#322154] p-2 mt-1 rounded text-white" />
                          </div>
                        </div>

                        <div id="database-select-container" className="border-t border-[#322154] pt-4 grid grid-cols-2 gap-3">
                          <div>
                            <label className="text-[13px] font-bold text-nt-text-muted ">Database target</label>
                            <select value={database} onChange={(e) => setDatabase(e.target.value as any)} className="w-full bg-[#0a080f] border border-[#322154] p-2 mt-1 rounded text-white font-mono">
                              <option value="PubMed">PubMed Medline</option>
                              <option value="Scopus">Scopus</option>
                            </select>
                          </div>
                          <div className="flex items-end">
                            <button onClick={handleGenerateString} disabled={generatingString} className="w-full py-2 bg-nt-primary hover:bg-nt-primary/95 text-black font-bold transition-all cursor-pointer">
                              {generatingString ? "Assembling Search..." : "Generate Search String"}
                            </button>
                          </div>
                        </div>

                        {searchStringResult && (
                          <div className="bg-[#0a080f] border border-[#322154] p-3 rounded space-y-2 mt-4 animate-fade-in font-mono text-[12px] text-left">
                            <strong className="text-[#c4b5fd] block ">Compiled Boolean Query:</strong>
                            <p className="bg-[#322154] p-2 select-all border border-[#322154] max-h-[80px] overflow-y-auto">{searchStringResult.query}</p>
                            <span className="text-nt-primary block font-bold">Resolved articles: {searchStringResult.count} papers matching query.</span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="bg-[#1f1634]/30 border-2 border-dashed border-[#322154] p-8 text-center rounded flex flex-col items-center justify-center space-y-2 h-[200px]">
                        <Search className="w-6 h-6 text-nt-text-muted" />
                        <span className="text-sm text-nt-text-muted">Please formulate your research query on the left to extract segments.</span>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                /* DEEP RESEARCH MODE (LITERATURE RESEARCH SUITE) */
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Left Controls column */}
                  <div className="lg:col-span-5 bg-[#1f1634] border-2 border-[#322154] p-5 space-y-4 h-fit">
                    <div className="border-b border-[#322154] pb-2 flex items-center justify-between">
                      <h3 className="font-semibold text-base text-white flex items-center gap-1.5">
                        <Sparkles className="w-4.5 h-4.5 text-[#8b5cf6]" />
                        Literature Research Suite
                      </h3>
                      <span className="text-[11px] font-mono font-bold bg-[#8b5cf6]/15 text-[#8b5cf6] border border-[#8b5cf6]/30 px-1.5 py-0.5 rounded tracking-widest animate-pulse">
                        Pro Active
                      </span>
                    </div>

                    <div className="space-y-1.5 text-sm">
                      <div className="flex justify-between items-center">
                        <label className="font-semibold text-nt-text-muted ">Core Investigation Question</label>
                        <button 
                          onClick={() => setQuestion("What are the molecular biomarkers of silver nanoparticle cellular toxicity in microalgae?")} 
                          className="text-[#8b5cf6] hover:underline text-[13px] font-mono cursor-pointer"
                        >
                          Fill Sample
                        </button>
                      </div>
                      <textarea 
                        rows={3} 
                        value={question} 
                        onChange={(e) => setQuestion(e.target.value)} 
                        placeholder="E.g., What are the molecular biomarkers of silver nanoparticle toxicity in microalgae?" 
                        className="w-full bg-[#0a080f] border border-[#322154] rounded p-2.5 text-sm text-white placeholder-nt-text-muted focus:border-[#8b5cf6] focus:outline-none" 
                      />
                    </div>

                    <div className="space-y-1.5 text-sm">
                      <label className="font-semibold text-nt-text-muted ">Research-Focused AI Model</label>
                      <select 
                        value={deepModel} 
                        onChange={(e) => setDeepModel(e.target.value)} 
                        className="w-full bg-[#0a080f] border border-[#322154] rounded p-2 text-sm text-white font-mono cursor-pointer focus:border-[#8b5cf6] focus:outline-none"
                      >
                        <option value="Claude 3.5 Sonnet">Claude 3.5 Sonnet (High Accuracy)</option>
                        <option value="GPT-4o">GPT-4o (Reasoning Core)</option>
                        <option value="Gemini 1.5 Pro">Gemini 1.5 Pro (Extensive Context)</option>
                        <option value="Llama 3 70B (Groq)">Llama 3 70B (Ultra-Fast Response)</option>
                      </select>
                    </div>

                    {/* Pipeline Stages checklist with real-time indicators */}
                    <div className="space-y-2 border-t border-[#322154]/60 pt-3">
                      <label className="font-semibold text-nt-text-muted text-[13px] tracking-wider block">Synthesis Pipeline Stages</label>
                      <div className="space-y-2 text-sm">
                        {[
                          { id: 1, label: "Query Expansion", desc: "Translates topic into 8 precise Boolean strings" },
                          { id: 2, label: "Parallel PubMed Search", desc: "Gathers up to 40 relevant study abstracts in parallel" },
                          { id: 3, label: "Relevance Scoring", desc: "Applies strict screening criteria to select the top 15" },
                          { id: 4, label: "Synthesis Report", desc: "Drafts a robust 5-section academic report with parenthetical citations" },
                          { id: 5, label: "Factual Verification", desc: "Extracts claims and matches back to sources for truth index score" }
                        ].map((stage) => {
                          const isActive = deepStage === stage.id;
                          const isCompleted = deepStage > stage.id;
                          return (
                            <div 
                              key={stage.id} 
                              className={`p-2 border transition-all ${
                                isActive ? "bg-[#322154] border-[#8b5cf6]" :
                                isCompleted ? "bg-[#042426]/30 border-emerald-500/30" : "bg-[#0a080f]/40 border-[#322154]/50"
                              } rounded flex items-start gap-2.5`}
                            >
                              <div className="mt-0.5">
                                {isCompleted ? (
                                  <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
                                ) : isActive ? (
                                  <span className="w-3.5 h-3.5 block border-2 border-[#8b5cf6] border-t-transparent rounded-full animate-spin" />
                                ) : (
                                  <span className="text-nt-text-muted font-mono text-[13px]">{stage.id}</span>
                                )}
                              </div>
                              <div>
                                <p className={`font-semibold text-[14px] ${
                                  isCompleted ? "text-emerald-400" : isActive ? "text-[#8b5cf6]" : "text-nt-text-muted"
                                }`}>{stage.label}</p>
                                <p className="text-[12px] text-nt-text-muted">{stage.desc}</p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <button 
                      onClick={handleDeepResearch} 
                      disabled={deepRunning || !question.trim()} 
                      className="w-full py-2.5 bg-[#8b5cf6] hover:bg-[#8b5cf6]/95 text-black font-bold text-sm tracking-wider flex items-center justify-center gap-1.5 disabled:opacity-50 transition-all cursor-pointer"
                    >
                      {deepRunning ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          Running Deep Synthesis...
                        </>
                      ) : "Synthesize with Deep Research"}
                    </button>
                  </div>

                  {/* Right Outputs column */}
                  <div className="lg:col-span-7 space-y-4">
                    {!deepRunning && !deepResult && (
                      <div className="bg-[#1f1634] border-2 border-[#322154] p-8 text-center rounded-xl flex flex-col items-center justify-center space-y-3 min-h-[350px]">
                        {deepError ? (
                          <>
                            <AlertCircle className="w-8 h-8 text-rose-500 animate-bounce" />
                            <h3 className="font-mono text-sm font-bold text-white tracking-widest text-rose-400">Deep Research Failed</h3>
                            <p className="text-sm text-rose-300 max-w-sm bg-rose-500/10 border border-rose-500/20 p-3 rounded">
                              {deepError}
                            </p>
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-8 h-8 text-[#8b5cf6] animate-pulse" />
                            <h3 className="font-mono text-sm font-bold text-white tracking-widest">Awaiting Deep Research Query</h3>
                            <p className="text-sm text-nt-text-muted max-w-sm">
                              Formulate your primary research question on the left panel, and click "Synthesize with Deep Research" to run the 5-stage automated PubMed pipeline.
                            </p>
                          </>
                        )}
                      </div>
                    )}

                    {deepRunning && (
                      <div className="bg-[#1f1634] border-2 border-[#322154] p-8 rounded-xl flex flex-col items-center justify-center space-y-4 min-h-[350px]">
                        <div className="relative w-16 h-16 flex items-center justify-center">
                          <span className="absolute inset-0 border-4 border-[#8b5cf6]/20 border-t-[#8b5cf6] rounded-full animate-spin" />
                          <Sparkles className="w-6 h-6 text-[#8b5cf6] animate-pulse" />
                        </div>
                        <h3 className="font-mono text-sm font-bold text-white tracking-widest animate-pulse">
                          Active Stage: {
                            deepStage === 1 ? "Query Expansion..." :
                            deepStage === 2 ? "PubMed Abstract Harvesting..." :
                            deepStage === 3 ? "Abstract Relevance Scoring..." :
                            deepStage === 4 ? "Synthesizing Reports..." : "Factual Verification & Audit..."
                          }
                        </h3>
                        <p className="text-sm text-nt-text-muted max-w-xs text-center">
                          Performing deep multi-tiered literature alignment. This can take up to 30 seconds due to extensive citation cross-referencing.
                        </p>
                      </div>
                    )}

                    {deepResult && (
                      <div className="space-y-6 animate-fade-in">
                        {/* Lit synthesis report container */}
                        <div className="bg-[#1f1634] border-2 border-[#322154] p-5 space-y-4 rounded-xl text-left">
                          <div className="flex justify-between items-center border-b border-[#322154] pb-3">
                            <div>
                              <h3 className="font-bold text-base text-white flex items-center gap-1.5">
                                <FileText className="w-4 h-4 text-[#8b5cf6]" />
                                Synthesized Literature Review
                              </h3>
                              <p className="text-[13px] text-nt-text-muted font-mono mt-0.5">
                                Harvested {deepResult.papersCount} papers; scored and synthesized top {deepResult.topPapers.length} articles.
                              </p>
                            </div>
                            <div className="flex gap-2">
                              <button 
                                onClick={() => {
                                  navigator.clipboard.writeText(deepResult.report);
                                  setCopiedId("report");
                                  setTimeout(() => setCopiedId(null), 1500);
                                }} 
                                className="px-2.5 py-1.5 bg-[#322154] border border-[#322154] text-[#8b5cf6] text-[13px] font-mono font-bold hover:border-[#8b5cf6] transition-colors cursor-pointer"
                              >
                                {copiedId === "report" ? "Copied!" : "Copy Report"}
                              </button>
                              <button 
                                onClick={() => {
                                  const blob = new Blob([deepResult.report], { type: "text/plain" });
                                  const url = URL.createObjectURL(blob);
                                  const a = document.createElement("a");
                                  a.href = url;
                                  a.download = "literature_synthesis_report.md";
                                  document.body.appendChild(a);
                                  a.click();
                                  document.body.removeChild(a);
                                }} 
                                className="px-2.5 py-1.5 bg-[#8b5cf6] text-black text-[13px] font-mono font-black hover:bg-[#8b5cf6]/90 transition-colors cursor-pointer"
                              >
                                Download MD
                              </button>
                            </div>
                          </div>

                          {/* Markdown renderer */}
                          <div className="markdown-body text-sm text-nt-text leading-relaxed max-h-[380px] overflow-y-auto pr-1 space-y-4">
                            <MarkdownRenderer>{deepResult.report}</MarkdownRenderer>
                          </div>
                        </div>

                        {/* Verified claims checklist widget */}
                        <div className="bg-[#1f1634] border-2 border-[#322154] p-5 rounded-xl space-y-3 text-left">
                          <h4 className="font-mono font-bold text-[#8b5cf6] text-sm tracking-wider flex items-center gap-2">
                            <ShieldCheck className="w-4 h-4 text-[#8b5cf6]" />
                            Verified Literature Claims
                          </h4>
                          <p className="text-[13px] text-nt-text-muted leading-relaxed">
                            These critical scientific assertions were extracted automatically from the report text and vetted against core abstracts for direct factual compliance.
                          </p>

                          <div className="space-y-2.5 pt-1">
                            {deepResult.verifiedClaims && deepResult.verifiedClaims.map((claim: any, idx: number) => (
                              <div key={idx} className="bg-[#0a080f] border border-[#322154] p-3 rounded flex items-start gap-2.5">
                                <span className={`w-2.5 h-2.5 mt-1 rounded-full shrink-0 ${
                                  claim.verdict === "supported" ? "bg-emerald-500 shadow-[0_0_8px_#10B981]" :
                                  claim.verdict === "partial" ? "bg-amber-500 shadow-[0_0_8px_#F59E0B]" : "bg-rose-500 shadow-[0_0_8px_#EF4444]"
                                }`} />
                                <div className="flex-1 space-y-1">
                                  <p className="text-sm text-nt-text font-medium leading-relaxed font-sans">"{claim.claim}"</p>
                                  <div className="flex justify-between items-center text-[12px] font-mono pt-1">
                                    <span className="text-nt-text-muted ">Verdict: <strong className={
                                      claim.verdict === "supported" ? "text-emerald-400" :
                                      claim.verdict === "partial" ? "text-amber-400" : "text-rose-400"
                                    }>{claim.verdict}</strong></span>
                                    <span className="text-nt-text-muted italic">Source: {claim.citation}</span>
                                  </div>
                                </div>
                              </div>
                            ))}
                            {(!deepResult.verifiedClaims || deepResult.verifiedClaims.length === 0) && (
                              <p className="text-[13px] text-nt-text-muted">No verifiable scientific claims parsed from the synthesis report.</p>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: PRISMA KANBAN SCREEN VIEW */}
          {activeTab === "screening" && (
            <div id="prisma-matrix-container" className="space-y-4 animate-fade-in text-left">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                {(["identified", "screen_title", "full_text", "included"] as const).map((colName) => {
                  const items = columns[colName];
                  return (
                    <div key={colName} className="bg-[#1f1634] border-2 border-[#322154] p-3 space-y-3 flex flex-col min-h-[300px]">
                      <div className="border-b border-[#322154] pb-2">
                        <span className="text-[13px] font-mono font-black text-[#c4b5fd] block">{colName}</span>
                        <span className="text-[12px] font-mono text-[#8b5cf6] block">N = {items.length} records</span>
                      </div>

                      <div className="flex-1 space-y-2.5 overflow-y-auto">
                        {items.length === 0 && (
                          <div className="flex flex-col items-center justify-center h-full text-center p-4 border border-dashed border-[#322154]/50 rounded bg-[#0a080f]/40 text-nt-text-muted font-sans min-h-[180px]">
                            <AlertCircle className="w-4 h-4 mb-1 text-nt-text-muted" />
                            <p className="text-[13px] font-medium leading-relaxed">No papers inside column</p>
                            {colName === "identified" && (
                              <p className="text-[12px] text-[#8b5cf6]/60 mt-1">Execute "Synthesize with Deep Research" in Tab 1 to harvest real literature!</p>
                            )}
                          </div>
                        )}
                        {items.map((item) => (
                          <div key={item.id} className="bg-[#0a080f] border border-[#322154] p-2.5 space-y-2">
                            <div className="text-[14px] font-bold text-white font-display leading-tight">{item.title}</div>
                            <p className="text-[12px] text-[#8b5cf6] line-clamp-2">{item.abstract}</p>
                            <div className="flex gap-1.5 pt-1 border-t border-[#322154]/50 mt-1">
                              {colName !== "included" && (
                                <button onClick={() => {
                                  const nextCol = colName === "identified" ? "screen_title" : colName === "screen_title" ? "full_text" : "included";
                                  movePaper(item.id, colName, nextCol);
                                }} className="text-[11px] font-mono font-bold bg-nt-primary/15 text-nt-primary px-2 py-0.5 border border-nt-primary/25">Approve</button>
                              )}
                              {colName !== "identified" && (
                                <button onClick={() => {
                                  const prevCol = colName === "included" ? "full_text" : colName === "full_text" ? "screen_title" : "identified";
                                  movePaper(item.id, colName, prevCol);
                                }} className="text-[11px] font-mono font-bold bg-rose-500/15 text-rose-400 px-2 py-0.5 border border-rose-500/25">Reject</button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: DATA EXTRACTION GRID VIEW */}
          {activeTab === "templates" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-fade-in text-left">
              <div className="lg:col-span-5 bg-[#1f1634] border-2 border-[#322154] p-5 space-y-4">
                <h3 className="font-semibold text-base text-white flex items-center gap-1.5 pb-2 border-b border-[#322154]">
                  <FileText className="w-4.5 h-4.5 text-[#8b5cf6]" />
                  Data Extraction
                </h3>

                <div className="space-y-1">
                  <select value={extractionTemplateType} onChange={(e) => setExtractionTemplateType(e.target.value as any)} className="w-full bg-[#0a080f] border border-[#322154] p-2 text-sm text-white">
                    <option value="rct">Cochrane RCT Template</option>
                    <option value="cohort">Newcastle-Ottawa Cohort</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between items-center">
                    <label className="text-[13px] font-bold text-nt-text-muted ">Literature Abstract text</label>
                  </div>
                  <textarea rows={6} value={extractionAbstract} onChange={(e) => setExtractionAbstract(e.target.value)} placeholder="Paste clinical text block..." className="w-full bg-[#0a080f] border border-[#322154] p-2.5 text-sm text-white" />
                </div>

                <button onClick={handlePreFillExtractionAI} disabled={extracting || !extractionAbstract.trim()} className="w-full py-2 bg-nt-primary text-black font-bold text-sm flex justify-center items-center gap-1.5">
                  {extracting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : "Deconstruct to Grid Variables"}
                </button>
              </div>

              <div className="lg:col-span-7">
                {extractionTemplateType === "rct" ? (
                  <div className="bg-[#1f1634] border-2 border-[#322154] p-5 space-y-3 text-sm">
                    <h3 className="font-bold border-b border-[#322154] pb-2 text-white">RCT Cochrane Records</h3>
                    <div className="space-y-2">
                      {Object.entries(rctForm).map(([k, v]) => (
                        <div key={k} className="p-2.5 bg-[#0a080f] border border-[#322154] flex justify-between">
                          <span className="text-nt-text-muted font-mono text-[13px] ">{k.replace("_", " ")}:</span>
                          <span className="text-white text-right font-sans">{v}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="bg-[#1f1634] border-2 border-[#322154] p-5 space-y-3 text-sm">
                    <h3 className="font-bold border-b border-[#322154] pb-2 text-white">Newcastle Cohort Records</h3>
                    <div className="space-y-2">
                      {Object.entries(cohortForm).map(([k, v]) => (
                        <div key={k} className="p-2.5 bg-[#0a080f] border border-[#322154] flex justify-between">
                          <span className="text-nt-text-muted font-mono text-[13px] ">{k.replace("_", " ")}:</span>
                          <span className="text-white text-right font-sans">{v}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: QUALITY VIEW */}
          {activeTab === "quality" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-fade-in text-left">
              <div className="lg:col-span-5 bg-[#1f1634] border-2 border-[#322154] p-5 space-y-4">
                <h3 className="font-semibold text-base text-white flex items-center gap-1.5 pb-2 border-b border-[#322154]">
                  <ShieldCheck className="w-4.5 h-4.5 text-[#a3e635]" />
                  RoB 2 Bias Assessment
                </h3>

                <div className="space-y-1.5">
                  <label className="text-[13px] font-bold text-nt-text-muted ">Assessment Standard</label>
                  <select value={selectedTool} onChange={(e) => setSelectedTool(e.target.value as any)} className="w-full bg-[#0a080f] border border-[#322154] p-2 text-sm text-white">
                    <option value="RoB 2">Cochrane RoB 2 (RCTs)</option>
                    <option value="NOS">Newcastle-Ottawa Scale</option>
                  </select>
                </div>

                {(() => {
                  const allPapers = [
                    ...columns.included.map(p => ({ ...p, col: "Included" })),
                    ...columns.full_text.map(p => ({ ...p, col: "Full-Text" })),
                    ...columns.screen_title.map(p => ({ ...p, col: "Screen Title" })),
                    ...columns.identified.map(p => ({ ...p, col: "Identified" }))
                  ];
                  if (allPapers.length === 0) return null;
                  return (
                    <div className="space-y-1.5">
                      <label className="text-[13px] font-bold text-nt-text-muted ">Load screened paper abstract</label>
                      <select
                        onChange={(e) => {
                          const found = allPapers.find(p => p.id === e.target.value);
                          if (found) setAbstractText(found.abstract);
                        }}
                        defaultValue=""
                        className="w-full bg-[#0a080f] border border-[#322154] p-2 text-sm text-white"
                      >
                        <option value="" disabled>-- Select a paper from screening --</option>
                        {allPapers.map((p) => (
                          <option key={p.id} value={p.id}>
                            [{p.col}] {p.title.substring(0, 45)}... ({p.authors.split(",")[0]}, {p.year})
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })()}

                <div className="space-y-1.5">
                  <div className="flex justify-between items-center">
                    <label className="text-[13px] font-bold text-nt-text-muted ">Abstract methodology text</label>
                  </div>
                  <textarea rows={5} value={abstractText} onChange={(e) => setAbstractText(e.target.value)} placeholder="Paste clinical trial text..." className="w-full bg-[#0a080f] border border-[#322154] p-2.5 text-sm text-white" />
                </div>

                <button onClick={handleAssessBias} disabled={assessing || !abstractText.trim()} className="w-full py-2 bg-nt-primary text-black font-bold text-sm">
                  {assessing ? "Auditing bias risk..." : "Run Cochrane Audit"}
                </button>
              </div>

              <div className="lg:col-span-7">
                {qualityError && (
                  <div className="bg-[#1f1634] border-2 border-[#322154] p-5 space-y-2 animate-fade-in text-rose-400 text-sm">
                    <h3 className="font-bold border-b border-[#322154] pb-2 text-rose-300 font-mono text-[12px] tracking-widest flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4" />
                      Quality Assessment Failed
                    </h3>
                    <p className="leading-relaxed">{qualityError}</p>
                  </div>
                )}

                {assessmentResult && (
                  <div className="bg-[#1f1634] border-2 border-[#322154] p-5 space-y-4 animate-fade-in text-sm">
                    <h3 className="font-bold border-b border-[#322154] pb-2 text-white">Bias Risk Allocations</h3>
                    <div className="space-y-3">
                      {Object.entries(assessmentResult).map(([domain, obj]) => (
                        <div key={domain} className="p-3 bg-[#0a080f] border border-[#322154] space-y-1">
                          <div className="flex justify-between text-white font-medium">
                            <span>{domain}:</span>
                            <span className="text-amber-400 font-mono text-[13px]">{obj.rating}</span>
                          </div>
                          <p className="text-[#8b5cf6] text-[13px] mt-1">{obj.rationale}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 5: SEARCH HISTORY VIEW */}
          {activeTab === "history" && (
            <div id="search-history-canvas" className="bg-[#1f1634] border-2 border-[#322154] p-6 space-y-6 text-left animate-fade-in">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-[#322154]">
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2 font-display">
                    <History className="w-5 h-5 text-[#8b5cf6]" />
                    Query Formula Archives
                  </h3>
                  <p className="text-sm text-nt-text-muted mt-1">
                    Review and retrieve previously formulated Boolean search syntax expressions cached in local database blocks.
                  </p>
                </div>
                {searchHistory.length > 0 && (
                  <div className="flex items-center gap-2">
                    {showClearConfirm ? (
                      <div className="flex items-center gap-1.5 p-1 bg-red-950/20 border border-red-500/30 rounded">
                        <span className="text-[13px] text-red-300 font-mono">Confirm?</span>
                        <button
                          onClick={() => {
                            setSearchHistory([]);
                            localStorage.removeItem("systematic-search-history");
                            setShowClearConfirm(false);
                          }}
                          className="px-2 py-0.5 bg-rose-600 hover:bg-rose-500 text-white text-[13px] font-mono rounded"
                        >
                          Yes
                        </button>
                        <button
                          onClick={() => setShowClearConfirm(false)}
                          className="px-2 py-0.5 bg-nt-elevated hover:bg-nt-elevated/70 text-nt-text-sec text-[13px] font-mono rounded"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setShowClearConfirm(true)}
                        className="px-3 py-1.5 bg-[#322154] hover:bg-red-950/35 border border-[#322154] hover:border-red-600/40 text-rose-400 hover:text-rose-300 text-sm font-mono tracking-wider transition-all rounded cursor-pointer"
                      >
                        Clear Search Archive
                      </button>
                    )}
                  </div>
                )}
              </div>

              {searchHistory.length === 0 ? (
                <div className="text-center py-12 bg-[#0a080f] border border-[#322154] rounded-lg">
                  <History className="w-8 h-8 text-[#322154] mx-auto mb-3 animate-pulse" />
                  <span className="text-nt-text-muted text-sm font-mono tracking-widest block">No Queries Cached</span>
                  <p className="text-nt-text-muted text-[14px] max-w-md mx-auto mt-1 leading-relaxed">
                    Once you construct and compile PICO study filters or systematic Boolean search arrays in PubMed or Scopus, they will reside here for instant retrieval.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {searchHistory.map((item) => (
                    <div key={item.id} className="p-4 bg-[#0a080f] border border-[#322154] rounded-lg hover:border-[#204a6e] transition-all space-y-3.5 relative group">
                      <div className="flex flex-wrap justify-between items-start gap-2 border-b border-[#322154]/50 pb-2">
                        <div className="space-y-1">
                          <span className="text-[12px] font-mono font-bold tracking-widest px-2 py-0.5 bg-[#8b5cf6]/10 text-[#8b5cf6] border border-[#8b5cf6]/20 rounded mr-2">
                            {item.database}
                          </span>
                          <span className="text-[13px] text-nt-text-muted font-mono">Recorded: {item.timestamp}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => {
                              setActiveTab("pico");
                              setQuestion(item.question);
                              setSearchStringResult({ query: item.query, count: 0 });
                            }}
                            className="text-[13px] text-[#c4b5fd] hover:text-[#c4b5fd] font-mono tracking-wider flex items-center gap-1 bg-[#8b5cf6]/5 px-2.5 py-1 border border-[#8b5cf6]/10 hover:border-[#8b5cf6]/40 transition-all rounded cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                            Load Back
                          </button>
                          <button
                            onClick={() => {
                              setSearchHistory(prev => {
                                const list = prev.filter(i => i.id !== item.id);
                                localStorage.setItem("systematic-search-history", JSON.stringify(list));
                                return list;
                              });
                            }}
                            className="text-[13px] text-rose-400 hover:text-rose-300 font-mono font-black cursor-pointer bg-rose-500/5 hover:bg-rose-500/10 p-1 border border-rose-500/10 rounded"
                            title="Delete query record"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <span className="text-[12px] font-mono text-nt-text-muted tracking-widest block">Inquiry Topic</span>
                        <p className="text-sm font-semibold text-nt-text">{item.question}</p>
                      </div>

                      <div className="space-y-1.5 pt-1">
                        <div className="flex justify-between items-center">
                          <span className="text-[12px] font-mono text-nt-text-muted tracking-widest block">Synthesized Boolean Formula</span>
                          <button
                            onClick={() => {
                              try {
                                if (navigator.clipboard && navigator.clipboard.writeText) {
                                  navigator.clipboard.writeText(item.query);
                                } else {
                                  const textArea = document.createElement("textarea");
                                  textArea.value = item.query;
                                  textArea.style.position = "fixed";
                                  textArea.style.left = "-999999px";
                                  document.body.appendChild(textArea);
                                  textArea.select();
                                  document.execCommand("copy");
                                  document.body.removeChild(textArea);
                                }
                                setCopiedId(item.id);
                                setTimeout(() => setCopiedId(null), 2000);
                              } catch (err) {
                                console.error("Clipboard fallback failed", err);
                              }
                            }}
                            className="text-[12px] text-[#8b5cf6] hover:underline font-mono flex items-center gap-1 cursor-pointer bg-[#8b5cf6]/5 hover:bg-[#8b5cf6]/10 px-2 py-1 rounded transition-all border border-[#8b5cf6]/15"
                          >
                            <Copy className="w-3 h-3" />
                            {copiedId === item.id ? "COPIED!" : "Copy Formula"}
                          </button>
                        </div>
                        <div className="p-3 bg-nt-bg/80 border border-[#322154] rounded font-mono text-[14px] text-[#8b5cf6] break-all select-all leading-relaxed whitespace-pre-wrap">
                          {item.query}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}



    </div>
  );
}
