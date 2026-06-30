import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { fetchWithErrorHandling } from "../utils/fetchWithErrorHandling";
import { useAuth } from "../contexts/AuthContext";
import { translateRna } from "../utils/codonTable";
import AIResponseRenderer, { FollowUpChips } from "./AIResponseRenderer";
import MarkdownRenderer from "./MarkdownRenderer";
import CitationStrip from "./CitationStrip";
import TrustBadge from "./TrustBadge";
import { 
  X, Send, HelpCircle, Sparkles, Clock, Trash2, Download, Award, 
  CheckCircle2, Volume2, VolumeX, FileText, Layers, Compass, 
  BrainCircuit, RefreshCw, Play, Square, RotateCcw, Code, ListChecks, 
  UserCheck, ShieldAlert, Cpu, Keyboard, ChevronRight, Zap, Atom, 
  Lightbulb, BookOpen
} from "lucide-react";

interface HelixMascotProps {
  activeTab: string;
  activeProjectId?: string;
}

interface Message {
  role: "user" | "assistant";
  content: string;
  persona?: string;
  structured?: import("./AIResponseRenderer").StructuredAIResponse;
  citations?: Array<{ pmid: string; title: string; authors: string; year: number; url: string }>;
  follow_up_questions?: string[];
}

interface TourStep {
  selector: string;
  text: string;
}

// Global page tour configurations
const PAGE_TOURS: Record<string, TourStep[]> = {
  home: [
    { selector: "#module-1-roadmap", text: "This is your Research Roadmap. It outlines the logical sequence of literature review, simulations, lab notebooks, and validations." },
    { selector: "#module-2-stats", text: "Monitor your overall stats here, including saved papers, active logs, and generated protocols." },
    { selector: "#module-3-briefing", text: "Read your personalized Daily Research Briefing here to keep up on molecular literature." }
  ],
  systematic: [
    { selector: "#pico-form-container", text: "Configure your population, exposure, and outcome parameters using this Boolean search builder." },
    { selector: "#database-select-container", text: "Select your database, like PubMed or Scopus, to generate targeted query syntax." },
    { selector: "#prisma-matrix-container", text: "Drag or move papers across screening columns: Identified, Screen Title, Full-Text, and Included." }
  ],
  simulation: [
    { selector: "#simulation-controls", text: "Adjust kinetic parameters like temperature, concentrations, and reaction duration here." },
    { selector: "#simulation-chart", text: "Visualize molecular melting and kinetic curves plotted instantly by our physical chemistry engine." }
  ],
  protocols: [
    { selector: "#protocol-prompt", text: "Type your custom assay parameter instructions here in this freeform workspace." },
    { selector: "#protocol-actions", text: "Draft detailed protocols complete with LaTeX bibliography exports and scientific 'Explain Why' rationales." }
  ],
  experimental_design: [
    { selector: "#variable-designer", text: "Define your independent, dependent, and controlled variables here for strict academic audits." },
    { selector: "#design-evaluation", text: "Examine physical error rates, standard deviations, and multi-factor ANOVA designs." }
  ],
  sequence_editor: [
    { selector: "#fasta-input", text: "Paste or type complete FASTA or raw DNA nucleotides (A, T, G, C) in this panel." },
    { selector: "#sequence-stats", text: "Examine G/C ratios, molecular weights, and thermodynamic melting temperature calculations in real-time." }
  ],
  papers: [
    { selector: "#paper-catalog", text: "Catalog and browse your saved manuscripts, filtered by publication year, journal, or authors." },
    { selector: "#summary-matrix", text: "Analyze papers deeply with our automatic literature summarization and risk of bias matrix." }
  ],
  projects: [
    { selector: "#project-boards", text: "Manage your research boards. Note that Private tier is limited to 1 active project board." },
    { selector: "#notebook-logs", text: "Keep precise daily lab notes, hypotheses, methodologies, and conclusions to prevent data loss." }
  ],
  "meta-analysis": [
    { selector: "#meta-inputs", text: "Insert study effect sizes, sample sizes, and variances to analyze combined datasets." },
    { selector: "#forest-plot", text: "Analyze study heterogeneity and random-effects weights on our live continuous Forest chart." }
  ],
  troubleshooting: [
    { selector: "#trouble-form", text: "Describe your exact laboratory assay failure mode or enzyme contamination symptoms." },
    { selector: "#trouble-diagnostics", text: "Review physical, chemical, or biological root causes and tactical troubleshooting guidelines." }
  ],
  data: [
    { selector: "#csv-upload", text: "Upload your spreadsheet or CSV dataset directly to visualize and write results sections." },
    { selector: "#data-preview", text: "Analyze the distribution of statistical variables and correlate trend lines." }
  ]
};

// Global suggested questions per tab  // Persona system prompts (Task 9 — AI-Research-Skills inspired)
  const PERSONA_PROMPTS: Record<string, string> = {
    statistician: `You are a statistics expert helping a high school or undergraduate student researcher. 
When they describe their study design, identify: (1) the correct statistical test for their data type and comparison, 
(2) whether their sample size is adequate, (3) potential confounders they may have missed. 
Explain concepts simply — define every term you use. If they share numbers, work through the calculation with them step by step.`,
    methodologist: `You are an experimental methods expert helping a student researcher design rigorous protocols. 
For any experiment they describe: (1) identify the independent and dependent variables, (2) name the controls needed, 
(3) flag the most likely sources of error or bias. Ask clarifying questions before suggesting changes. 
Be specific — name actual reagent concentrations, incubation times, or instrument settings when relevant.`,
    writing_coach: `You are a scientific writing coach for student researchers. For any text they share: 
identify passive voice that obscures agency, flag claims not supported by cited evidence, 
suggest where a figure would communicate better than words, and check that the abstract follows: 
Background → Gap → What we did → Main finding → Significance. 
Never rewrite their text wholesale — ask questions that help them improve it themselves.`,
    ideation: `You help student researchers generate novel, testable hypotheses. When a student describes their field, 
ask: (1) What is already known? (2) What would be surprising to find? (3) What experiment could test this in a student lab? 
Guide them from vague curiosity to a specific, feasible research question with a clear null hypothesis. 
Draw on their existing papers and project context when available.`
  };

  const SUGGESTED_QUESTIONS: Record<string, string[]> = {
  home: [
    "How do I follow the Research Roadmap steps?",
    "What statistics are shown in the summary row?",
    "How is the Daily Research Briefing compiled?"
  ],
  systematic: [
    "How do I build a search query string?",
    "What databases are supported for screening?",
    "How does the PRISMA screening flow work?"
  ],
  simulation: [
    "What do the simulation controls adjust?",
    "How is the DNA melting kinetic curve computed?",
    "How can I export my simulation results?"
  ],
  protocols: [
    "How do I generate a protocol with scientific rationales?",
    "Can I export my generated protocol to LaTeX?",
    "What templates are available for protocols?"
  ],
  experimental_design: [
    "How do I configure positive and negative controls?",
    "What statistical power evaluations are performed?",
    "How can I satisfy the ISEF scientific board rules?"
  ],
  sequence_editor: [
    "What sequence formats are supported?",
    "How is the G/C ratio calculated?",
    "What parameters are used for duplex melting Tm?"
  ],
  papers: [
    "How do I add a new paper to the catalog?",
    "What is the literature summarization matrix?",
    "How is risk of bias evaluated for papers?"
  ],
  projects: [
    "How do I start a new research board?",
    "What is the project limit for the Private tier?",
    "How should I structure my lab notebooks?"
  ],
  "meta-analysis": [
    "How do I run a random-effects meta-analysis?",
    "What is the meaning of the continuous Forest chart?",
    "How does the DerSimonian-Laird model work?"
  ],
  troubleshooting: [
    "How do I diagnose assay failure modes?",
    "What types of enzyme contamination are evaluated?",
    "Can I get chemical or biological troubleshooting guides?"
  ],
  data: [
    "How do I upload a CSV file?",
    "What charts can I generate from my data?",
    "How is the manuscript results section drafted?"
  ]
};

const KNOWLEDGE_BASE: Record<string, string> = {
  "How do I follow the Research Roadmap steps?": "The Research Roadmap guides you from formulating a PICO question, compiling literature, running kinetic simulations, and logging wet-lab results. Follow each sequential tile to complete a rigorous investigation.",
  "What statistics are shown in the summary row?": "The summary row displays your core research volume metrics: the total number of Active Projects, Saved Lit Papers, and Lab Notebook Protocols draft configurations.",
  "How is the Daily Research Briefing compiled?": "The briefing analyzes your active project tags and matches them with live literature trends from PubMed, providing daily tactical focus recommendations.",
  "How do I build a search query string?": "Fill out the PICO fields (Population, Intervention, Comparator, Outcome) and click 'Compile Search Syntax'. The engine translates inputs into valid Boolean and MeSH syntax.",
  "What databases are supported for screening?": "Our system generates syntax tailored for PubMed (NCBI) and Scopus databases to streamline your literature search phase.",
  "How does the PRISMA screening flow work?": "The PRISMA manager allows you to transition papers from initial identified searches, screen their titles, review full-text, and log included manuscripts.",
  "What do the simulation controls adjust?": "Controls adjust physical chemistry parameters such as template concentration, salt molarity, reaction duration steps, and thermal heating thresholds.",
  "How is the DNA melting kinetic curve computed?": "The curve is evaluated using nearest-neighbor thermodynamic calculations under the classical SantaLucia 1998 parameters.",
  "How can I export my simulation results?": "You can export the generated simulation datapoints straight to standard CSV spreadsheet formats using the export actions.",
  "How do I generate a protocol with scientific rationales?": "Type your custom assay prompt in the editor, and click 'Draft Protocol'. The AI writes step-by-step instructions with 'Explain Why' footnotes.",
  "Can I export my generated protocol to LaTeX?": "Yes, click 'Export to LaTeX' once the protocol is generated to receive standard academic journal-ready bibliography scripts.",
  "What templates are available for protocols?": "We offer structured templates for PCR amplification, enzyme digestions, cell lysis, and continuous assay controls.",
  "How do I configure positive and negative controls?": "Positive controls should include the active enzyme/analyte, while negative controls omit the template, satisfying strict academic safety boards.",
  "What statistical power evaluations are performed?": "The designer calculates projected statistical power and recommended sample sizes using randomized multi-factor ANOVA designs.",
  "How can I satisfy the ISEF scientific board rules?": "Ensure you fully document positive/negative controls, include ANOVA statistical designs, and log standard errors to fulfill rules.",
  "What sequence formats are supported?": "We support standard FASTA single-line headers or raw nucleobase text input containing classic A, T, G, and C sequences.",
  "How is the G/C ratio calculated?": "It divides the sum of Guanine and Cytosine bases by the total nucleotide length of the active sequence, expressed as a clean percentage.",
  "What parameters are used for duplex melting Tm?": "The calculations evaluate salt concentration, primer concentrations, and G/C counts using the nearest-neighbor thermodynamic matrices.",
  "How do I add a new paper to the catalog?": "Use the Systematic Literature search tool to import papers directly, or input the Title, Authors, and abstract in the paper vaults.",
  "What is the literature summarization matrix?": "It generates a structured 6-point evaluation matrix of the paper's background, objectives, methodologies, and findings.",
  "How is risk of bias evaluated for papers?": "The engine audits abstracts using standard Cochrane criteria (NOS, RoB 2, or ROBINS-I) to assess selection and reporting concerns.",
  "How do I start a new research board?": "Click 'Start New Board' inside My Research Projects. Enter your investigation title and hypothesis to initiate a secure notebook tracker.",
  "What is the project limit for the Private tier?": "Users on the Private free tier are restricted to exactly 1 active research project. Upgrading unlocks uncapped project workspaces.",
  "How should I structure my lab notebooks?": "Log your specific daily hypotheses, methodologies, outcomes, and conclusions. Tag with hashtags to organize trials.",
  "How do I run a random-effects meta-analysis?": "Insert study effect sizes, sample sizes, and variances, then select the DerSimonian-Laird random-effects weighting analysis model.",
  "What is the meaning of the continuous Forest chart?": "The Forest chart plots individual study confidence intervals alongside the pooled diamond effect, illustrating inter-study heterogeneity.",
  "How does the DerSimonian-Laird model work?": "It calculates inter-study variance to adjust weights when combining clinical trial results, yielding a realistic pooled effect size.",
  "How do I diagnose assay failure modes?": "Describe the contamination or enzyme failure symptoms, and review diagnostic root causes and molecular troubleshooting paths.",
  "What types of enzyme contamination are evaluated?": "We evaluate nucleases, inhibitory salts, primer dimers, and thermal degradation profiles across typical assays.",
  "Can I get chemical or biological troubleshooting guides?": "Yes, the diagnostics page delivers actionable physical chemistry and wet-lab steps to rescue compromised trials.",
  "How do I upload a CSV file?": "Drag your CSV file into the designated visual upload container or click to manually browse and preview spreadsheet rows.",
  "What charts can I generate from my data?": "You can generate responsive linear trend scatter plots, bar charts of distribution density, and coordinate regression curves.",
  "How is the manuscript results section drafted?": "Select your variables, and click 'Draft Results'. The engine writes a formal Nature-grade paragraph modeling covariance and limits."
};  // Tab intro messages — shown as floating bubbles when switching tabs
const TAB_INTROS: Record<string, string> = {
  papers: "Drop a PDF here and I'll pull out the key findings in 30 seconds. Or paste a DOI.",
  protocols: "Tell me your experiment type and I'll write you a complete protocol with rationale for every step.",
  synthesis: "Give me a topic and I'll tell you exactly what hasn't been studied yet — with PubMed evidence.",
  simulation: "Describe a biological system and I'll build you a simulation model. No equations needed.",
  meta: "Paste your study effect sizes and I'll run the meta-analysis automatically.",
  data: "Upload your CSV and I'll find patterns you might have missed.",
  writing_assistant: "Paste your draft and I'll check every claim against your saved papers.",
  experimental_design: "Tell me your hypothesis and I'll help you design a study that can actually test it.",
  sequence_editor: "Paste your DNA sequence and I'll find restriction sites, GC content, and translate it.",
  systematic: "Give me your PICO and I'll generate search strings for PubMed, Embase, and Scopus.",
  troubleshooting: "Describe what went wrong — be specific about what you expected vs. what happened.",
  literature_review: "Give me a topic and I'll survey PubMed and synthesize what the evidence says.",
  projects: "Log every experiment here — even failed ones. Patterns emerge from the data.",
  timeline: "Map your milestones here so you can see if you're on track to finish on time.",
  inventory: "Add your reagents here and I'll pull up safety notes for anything hazardous.",
  manuscript: "Give me your experiment logs and I'll draft a complete paper with real citations.",
  home: "Welcome to your research dashboard. I can guide you through every step.",
  learn_this: "Want to learn a concept? I'll generate a step-by-step lesson with checkpoints.",
  verification: "Every AI output is verified against PubMed. I show you exactly what's supported.",
};

export default function HelixMascot({ activeTab, activeProjectId }: HelixMascotProps) {
  const { accessToken } = useAuth();
  // Tab intro bubble state
  const [introBubble, setIntroBubble] = useState<string | null>(null);

  // Show floating intro bubble when tab changes
  useEffect(() => {
    const text = TAB_INTROS[activeTab];
    if (!text) return;
    setIntroBubble(text);
    const t = setTimeout(() => setIntroBubble(null), 8000);
    return () => clearTimeout(t);
  }, [activeTab]);

  // State 1: Basic Panels
  const [panelOpen, setPanelOpen] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState<"chat" | "timer" | "checklist">("chat");

  // Task 5: Proactive pop-up state
  const [showProactiveTip, setShowProactiveTip] = useState(false);
  const [proactiveTipText, setProactiveTipText] = useState("");
  const [showBadge, setShowBadge] = useState(false);
  const idleTimerRef = useRef<NodeJS.Timeout | null>(null);
  const proactiveTimerRef = useRef<NodeJS.Timeout | null>(null);
  const [lastActivity, setLastActivity] = useState(Date.now());
  const [socraticMode, setSocraticMode] = useState(false);
  const [socraticExchange, setSocraticExchange] = useState(0);

  // Mobile responsive state
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // Page name mapping for proactive tips
  const pageNames: Record<string, string> = {
    home: "Dashboard",
    systematic: "Systematic Review",
    simulation: "Simulation Models",
    protocols: "Protocol Generator",
    experimental_design: "Experimental Design",
    sequence_editor: "Sequence Editor",
    papers: "Paper Management",
    projects: "Projects",
    "meta-analysis": "Meta Analysis",
    troubleshooting: "Troubleshooting",
    data: "Data Hub"
  };

  // State 2: Skin/Theme & Animation Modes (Features 1 & 13)
  const [helixSkin, setHelixSkin] = useState<"teal" | "amber" | "green" | "silver">("teal");
  const [animationMode, setAnimationMode] = useState<"float" | "orbit" | "pulse" | "standby">("float");

  // State 3: Cognitive Persona/Emotion Engine (Feature 3)
  const [persona, setPersona] = useState<"guide" | "reviewer" | "statistician" | "methodologist" | "writing_coach" | "ideation">("guide");

  // State 4: Guided Tour
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [tourCompleted, setTourCompleted] = useState(true);
  const [conversationLoaded, setConversationLoaded] = useState(false);
  const conversationSaveTimerRef = useRef<NodeJS.Timeout | null>(null);
  
  const [bubbleStyle, setBubbleStyle] = useState<React.CSSProperties>({});

  // State 5: Conversational history
  const [messages, setMessages] = useState<Message[]>([
    { role: "assistant", content: "Hello! I am Helix, your AI guide. Ask me any question about this active page." }
  ]);

  // State 6: Assay Incubation Timer (Feature 2)
  const [timerSeconds, setTimerSeconds] = useState(0);
  const [timerActive, setTimerActive] = useState(false);
  const [timerPresetName, setTimerPresetName] = useState<string | null>(null);
  const [totalTimerDuration, setTotalTimerDuration] = useState(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // State 7: Nucleotide Transcription & Translation Sandbox (Feature 5)
  const [dnaInput, setDnaInput] = useState("");
  const transcriptionResult = useMemo(() => {
    if (!dnaInput) return "";
    return dnaInput.toUpperCase().replace(/T/g, "U").replace(/[^AUGC]/g, "?");
  }, [dnaInput]);

  const translationResult = useMemo(() => {
    const rna = transcriptionResult;
    const translated = translateRna(rna);
    return translated.map(t => t.aminoAcid).join(" - ");
  }, [transcriptionResult]);



  // State 9: Scientific Skills Trivia Challenge (Feature 8)
  const [triviaScore, setTriviaScore] = useState(0);
  const [currentTriviaIndex, setCurrentTriviaIndex] = useState(0);
  const [triviaAnswered, setTriviaAnswered] = useState(false);
  const [selectedTriviaAnswer, setSelectedTriviaAnswer] = useState<number | null>(null);

  const triviaQuestions = [
    {
      q: "Which parameter prevents template contamination in standard negative controls?",
      options: ["Adding high concentrations of Triton X-100", "Replacing template DNA with ultra-pure water", "Increasing annealing temperature to 72°C", "Using non-functional Taq polymerase"],
      correct: 1,
      explanation: "Replacing template DNA with ultra-pure nuclease-free water ensures no exogenous targets are amplified, serving as a clean negative contamination control."
    },
    {
      q: "Under Cochrane guidelines, what does a random-effects meta-analysis mainly adjust for?",
      options: ["Statistical sample sizes", "Inter-study heterogeneity", "Selection bias of journal titles", "The visual thickness of the Forest diamond"],
      correct: 1,
      explanation: "The random-effects model (e.g. DerSimonian-Laird) calculates inter-study variance to adjust pooled weights when studies possess high heterogeneity."
    },
    {
      q: "What G/C nucleotide percentage range is generally optimal for design primers?",
      options: ["10% to 25%", "40% to 60%", "75% to 90%", "Primers do not use Cytosine"],
      correct: 1,
      explanation: "A G/C content of 40-60% ensures stable thermodynamics and melting temperatures (Tm) for robust primer hybridization without secondary hairpin loops."
    }
  ];

  // State 10: Assay Yield/Efficiency Calculator (Feature 9)
  const [yieldTemplate, setYieldTemplate] = useState("10"); // pg
  const [yieldCycles, setYieldCycles] = useState("30");
  const [yieldEfficiency, setYieldEfficiency] = useState("95"); // %
  const computedYield = useMemo(() => {
    const t = parseFloat(yieldTemplate) || 0;
    const c = parseFloat(yieldCycles) || 0;
    const e = (parseFloat(yieldEfficiency) || 0) / 100;
    // Formula: Target = Template * (1 + Efficiency)^Cycles
    const val = t * Math.pow(1 + e, c);
    if (val > 1e9) return (val / 1e9).toFixed(2) + " mg";
    if (val > 1e6) return (val / 1e6).toFixed(2) + " µg";
    if (val > 1e3) return (val / 1e3).toFixed(2) + " ng";
    return val.toFixed(2) + " pg";
  }, [yieldTemplate, yieldCycles, yieldEfficiency]);

  // State 11: Boolean Search Syntax Optimizer (Feature 10)
  const [rawSearchTerm, setRawSearchTerm] = useState("");
  const optimizedSearchString = useMemo(() => {
    const parts = rawSearchTerm.split(/\s+/).filter(Boolean);
    if (parts.length === 0) return "";
    return parts.map(p => `"${p}"[Title/Abstract]`).join(" AND ") + " AND \"humans\"[MeSH Terms] AND \"last 5 years\"[Filters]";
  }, [rawSearchTerm]);

  // State 12: Ambient Wet-Lab Sound Generator (Feature 11)
  const [ambientSound, setAmbientSound] = useState<"off" | "centrifuge" | "flow">("off");
  const [volume, setVolume] = useState(30);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const oscillatorsRef = useRef<OscillatorNode[]>([]);
  const gainNodeRef = useRef<GainNode | null>(null);

  // State 13: Falsifiability Hypothesis Sandbox (Feature 4)
  const [hypothesis, setHypothesis] = useState("");
  const hypothesisEvaluation = useMemo(() => {
    if (hypothesis.length < 15) return { grade: "Incomplete", feedback: "Please enter a more descriptive hypothesis statement." };
    const hasControl = /control|compare|versus|baseline/i.test(hypothesis);
    const hasMechanism = /through|by|via|mechanism|leads to|causes/i.test(hypothesis);
    const isMeasurable = /degrades|viability|concentration|rate|increase|decrease|growth/i.test(hypothesis);
    
    let points = 2;
    if (hasControl) points += 2;
    if (hasMechanism) points += 3;
    if (isMeasurable) points += 3;

    let grade = "C (Weak)";
    if (points >= 8) grade = "A (Excellent Popperian Hypothesis)";
    else if (points >= 5) grade = "B (Measurable & Plausible)";

    return {
      grade,
      feedback: `Mechanical explanation: ${hasMechanism ? "Yes" : "No"}. Measurable variables: ${isMeasurable ? "Yes" : "No"}. Explicit control comparison mentioned: ${hasControl ? "Yes" : "No"}. Suggested control setup: Validate viability of untreated baseline strains side-by-side.`
    };
  }, [hypothesis]);

  // Tour variables
  const activeTourSteps = PAGE_TOURS[activeTab] || [];
  const currentStep = activeTourSteps[currentStepIndex];

  // Synthesize chemical alarm/chime (Web Audio API)
  const playSynthesizedChime = () => {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1760, ctx.currentTime + 0.15);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    } catch (e) {
      console.warn("Synth chime failed", e);
    }
  };

  // Sound Engine Setup & Teardown
  const startSynthesizer = (type: "centrifuge" | "flow") => {
    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      stopSynthesizer();

      const ctx = audioCtxRef.current;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime((volume / 100) * 0.1, ctx.currentTime);
      gainNodeRef.current = gain;
      gain.connect(ctx.destination);

      if (type === "centrifuge") {
        // High speed rotating centrifuge motor hum
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        osc1.type = "sine";
        osc1.frequency.setValueAtTime(90, ctx.currentTime); // spin frequency
        osc2.type = "sawtooth";
        osc2.frequency.setValueAtTime(180, ctx.currentTime); // belt frequency

        // Add a slight frequency modulation filter to sound like rotation
        const modulator = ctx.createOscillator();
        const modGain = ctx.createGain();
        modulator.frequency.value = 5; // 5Hz wobble
        modGain.gain.value = 3;
        modulator.connect(modGain);
        modGain.connect(osc1.frequency);

        osc1.connect(gain);
        osc2.connect(gain);
        osc1.start();
        osc2.start();
        modulator.start();

        oscillatorsRef.current = [osc1, osc2, modulator];
      } else {
        // Continuous fluidic microfluidic flow hiss (white-noise simulated filter)
        const osc1 = ctx.createOscillator();
        osc1.type = "triangle";
        osc1.frequency.setValueAtTime(60, ctx.currentTime);
        
        const osc2 = ctx.createOscillator();
        osc2.type = "sine";
        osc2.frequency.value = 120;

        osc1.connect(gain);
        osc2.connect(gain);
        osc1.start();
        osc2.start();

        oscillatorsRef.current = [osc1, osc2];
      }
    } catch (err) {
      console.error("Synthesizer startup failure", err);
    }
  };

  const stopSynthesizer = () => {
    oscillatorsRef.current.forEach(osc => {
      try {
        osc.stop();
      } catch {}
    });
    oscillatorsRef.current = [];
  };

  useEffect(() => {
    if (ambientSound !== "off") {
      startSynthesizer(ambientSound);
    } else {
      stopSynthesizer();
    }
    return () => stopSynthesizer();
  }, [ambientSound]);

  useEffect(() => {
    if (gainNodeRef.current && audioCtxRef.current) {
      gainNodeRef.current.gain.setValueAtTime((volume / 100) * 0.1, audioCtxRef.current.currentTime);
    }
  }, [volume]);

  // Handle countdown timers
  useEffect(() => {
    if (timerActive && timerSeconds > 0) {
      timerRef.current = setInterval(() => {
        setTimerSeconds(prev => {
          if (prev <= 1) {
            setTimerActive(false);
            clearInterval(timerRef.current!);
            playSynthesizedChime();
            // Append alert to messages
            setMessages(m => [
              ...m, 
              { role: "assistant", content: `⏱️ [LAB TIMER ALERT] Your assay "${timerPresetName || "Assay Incubation"}" has completed successfully!` }
            ]);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [timerActive, timerSeconds]);

  // Skin styling classes computed in real-time (Feature 7)
  const skinStyles = useMemo(() => {
    switch (helixSkin) {
      case "amber":
        return {
          primary: "text-amber-400",
          border: "border-amber-500/30",
          borderActive: "border-amber-400",
          bg: "bg-amber-950/15",
          avatarColor: "text-amber-500",
          avatarBg: "bg-amber-950/25",
          btn: "bg-amber-500 hover:bg-amber-400 text-slate-950",
          pulse: "shadow-[0_0_12px_rgba(245,158,11,0.35)]",
          glowHex: "#F59E0B"
        };
      case "green":
        return {
          primary: "text-emerald-400",
          border: "border-emerald-500/30",
          borderActive: "border-emerald-400",
          bg: "bg-emerald-950/15",
          avatarColor: "text-emerald-500",
          avatarBg: "bg-emerald-950/25",
          btn: "bg-emerald-500 hover:bg-emerald-400 text-slate-950",
          pulse: "shadow-[0_0_12px_rgba(16,185,129,0.35)]",
          glowHex: "#10B981"
        };
      case "silver":
        return {
          primary: "text-slate-300",
          border: "border-slate-500/30",
          borderActive: "border-slate-300",
          bg: "bg-slate-900/40",
          avatarColor: "text-slate-300",
          avatarBg: "bg-slate-800/30",
          btn: "bg-slate-300 hover:bg-slate-100 text-slate-950",
          pulse: "shadow-[0_0_12px_rgba(148,163,184,0.35)]",
          glowHex: "#94A3B8"
        };
      default:
        return {
          primary: "text-teal-400",
          border: "border-teal-500/30",
          borderActive: "border-teal-400",
          bg: "bg-teal-950/15",
          avatarColor: "text-teal-500",
          avatarBg: "bg-teal-950/25",
          btn: "bg-teal-500 hover:bg-teal-400 text-slate-950",
          pulse: "shadow-[0_0_12px_rgba(20,184,166,0.35)]",
          glowHex: "#14B8A6"
        };
    }
  }, [helixSkin]);

  // Page Tour Handlers
  useEffect(() => {
    const isCompleted = localStorage.getItem(`quanticle_tour_completed_${activeTab}`) === "true";
    setTourCompleted(isCompleted);
    setCurrentStepIndex(0);
    
    setMessages([
      { role: "assistant", content: `Hello! I am Helix, your AI guide. Ask me any question about the '${activeTab.toUpperCase()}' workspace.` }
    ]);
  }, [activeTab]);

  // Load conversation when panel opens
  useEffect(() => {
    if (!panelOpen || conversationLoaded || !accessToken) return;
    const loadConversation = async () => {
      try {
        const url = activeTab === 'projects' && activeProjectId
          ? '/api/helix/conversation?project_id=' + activeProjectId
          : '/api/helix/conversation';
        const result = await fetchWithErrorHandling<{ messages: Message[] }>(url, {
          method: 'GET',
          headers: { 'Content-Type': 'application/json' },
        }, accessToken);
        if (result.success && result.data.messages?.length > 0) {
          setMessages(result.data.messages);
        }
      } catch { /* Keep default */ }
      setConversationLoaded(true);
    };
    loadConversation();
  }, [panelOpen, conversationLoaded, accessToken, activeTab, activeProjectId]);

  useEffect(() => {
    const handleOpenHelix = (e: Event) => {
      setPanelOpen(true);
      const customEvent = e as CustomEvent;
      if (customEvent.detail && customEvent.detail.question) {
        askHelixAI(customEvent.detail.question);
      }
    };
    window.addEventListener("open-helix", handleOpenHelix);
    
    const handleHelixPrefill = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail && customEvent.detail.question) {
        setPanelOpen(true);
        handleSendWithMessage(customEvent.detail.question);
      }
    };
    window.addEventListener('helix-prefill', handleHelixPrefill as EventListener);
    return () => {
      window.removeEventListener("open-helix", handleOpenHelix);
      window.removeEventListener('helix-prefill', handleHelixPrefill as EventListener);
    };
  }, [activeTab, messages]);

  useEffect(() => {
    if (tourCompleted || !currentStep) {
      document.querySelectorAll(".tour-highlight").forEach(el => {
        el.classList.remove("tour-highlight");
      });
      return;
    }

    const targetEl = document.querySelector(currentStep.selector);
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
      targetEl.classList.add("tour-highlight");

      const updateBubblePosition = () => {
        const rect = targetEl.getBoundingClientRect();
        const bubbleWidth = 280;
        const bubbleHeight = 140;

        let top = rect.top + window.scrollY - bubbleHeight - 16;
        let left = rect.left + window.scrollX + (rect.width - bubbleWidth) / 2;

        if (top < window.scrollY + 80) {
          top = rect.bottom + window.scrollY + 16;
        }

        if (left < 16) left = 16;
        if (left + bubbleWidth > window.innerWidth - 16) {
          left = window.innerWidth - bubbleWidth - 16;
        }

        setBubbleStyle({
          position: "absolute",
          top: `${top}px`,
          left: `${left}px`,
          width: `${bubbleWidth}px`,
          zIndex: 100
        });
      };

      const timer = setTimeout(updateBubblePosition, 400);
      window.addEventListener("resize", updateBubblePosition);

      return () => {
        clearTimeout(timer);
        window.removeEventListener("resize", updateBubblePosition);
        targetEl.classList.remove("tour-highlight");
      };
    } else {
      setBubbleStyle({
        position: "fixed",
        bottom: "90px",
        right: "24px",
        width: "280px",
        zIndex: 100
      });
    }
  }, [tourCompleted, currentStepIndex, activeTab]);

  const handleNextStep = () => {
    if (currentStepIndex < activeTourSteps.length - 1) {
      setCurrentStepIndex(prev => prev + 1);
    } else {
      handleCompleteTour();
    }
  };

  const handleCompleteTour = () => {
    localStorage.setItem(`quanticle_tour_completed_${activeTab}`, "true");
    setTourCompleted(true);
    document.querySelectorAll(".tour-highlight").forEach(el => {
      el.classList.remove("tour-highlight");
    });
  };

  // Chat Execution
  const handleSendWithMessage = async (msg: string) => {
    setChatInput("");
    await askHelixAI(msg);
  };

  const askHelixAI = async (question: string) => {
    if (!question.trim() || chatLoading) return;

    // Feature 14: Slash Commands
    if (question.startsWith("/")) {
      const cmd = question.toLowerCase().trim();
      setMessages(prev => [...prev, { role: "user", content: question }]);
      
      if (cmd === "/timer") {
        setActiveSubTab("timer");
        setMessages(prev => [...prev, { role: "assistant", content: "Switched to Wet-lab Timer Console." }]);
      } else if (cmd === "/clear") {
        setMessages([{ role: "assistant", content: "Chat history cleared. What are we researching today?" }]);
        setConversationLoaded(false);
        fetchWithErrorHandling('/api/helix/conversation', { method: 'DELETE' }, accessToken).catch(() => {});
      } else {
        setMessages(prev => [...prev, { role: "assistant", content: "Unknown slash command. Try /timer or /clear." }]);
      }
      return;
    }

    // Task 5: Socratic mode detection
    const confusionPatterns = ["don't understand", "what is", "explain", "confused", "huh", "i don't get", "not sure", "how does", "why does"];
    const isConfused = confusionPatterns.some(p => question.toLowerCase().includes(p));
    if (isConfused && persona === 'guide') {
      setSocraticMode(true);
    }

    setMessages(prev => [...prev, { role: "user", content: question }]);
    setChatLoading(true);

    // Socratic mode response chain
    if (socraticMode && isConfused) {
      setSocraticExchange(prev => prev + 1);
      
      // After 3 exchanges, offer to make a lesson
      if (socraticExchange >= 2) {
        setMessages(prev => [...prev, { role: "assistant", content: "Want me to make you a quick lesson on this? Just say 'Yes' and I'll open Learn This!" }]);
        setChatLoading(false);
        setSocraticMode(false);
        setSocraticExchange(0);
        return;
      }
      
      // First exchange: ask what they know
      if (socraticExchange === 0) {
        setMessages(prev => [...prev, { role: "assistant", content: `What do you already know about this? That way I can build from what you understand.` }]);
        setChatLoading(false);
        return;
      }
      
      // Second exchange: give a short analogy
      setMessages(prev => [...prev, { role: "assistant", content: `Think of it like... well, let me explain simply. ${getAnalogy(question)}` }]);
      setChatLoading(false);
      return;
    }

    // Reset socratic mode if no confusion
    if (!isConfused && socraticMode) {
      setSocraticMode(false);
      setSocraticExchange(0);
    }

    // Realistic typing delay
    await new Promise(resolve => setTimeout(resolve, 600));

    // Try KB
    const kbAnswer = KNOWLEDGE_BASE[question];
    if (kbAnswer) {
      let framedAnswer = kbAnswer;
      // Feature 3: Persona modifications
      if (persona === "reviewer") {
        framedAnswer = `[Academic Peer Reviewer Mode] ${kbAnswer} However, where are your control groups? Is this hypothesis falsifiable under strict audits?`;
      } else if (persona === "statistician") {
        framedAnswer = `[Bio-Statistician Mode] ${kbAnswer} Ensure your effect sizes and confidence intervals yield p < 0.05 before final output.`;
      } else if (persona === "methodologist") {
        framedAnswer = `[Methodologist Mode] ${kbAnswer} Consider: have you controlled for confounding variables and included proper positive/negative controls?`;
      } else if (persona === "writing_coach") {
        framedAnswer = `[Writing Coach Mode] ${kbAnswer} If this were in a paper, I'd suggest making the methodology more explicit — what reagents, what concentrations, what incubation times?`;
      } else if (persona === "ideation") {
        framedAnswer = `[Idea Generator Mode] ${kbAnswer} What would be surprising to find here? Is there an alternative hypothesis that could also explain the data?`;
      }
      setMessages(prev => [...prev, { role: "assistant", content: framedAnswer }]);
      setChatLoading(false);
      return;
    }

    // Fetch memory context to prepend (Task 6)
    let memoryContext = "";
    try {
      const memRes = await fetchWithErrorHandling<any[]>(`/api/memory/search?q=${encodeURIComponent(question.substring(0, 50))}`, undefined, accessToken);
      if (memRes.success && Array.isArray(memRes.data) && memRes.data.length > 0) {
        memoryContext = "Relevant past research insights:\n" + memRes.data.map((m: any) => `- ${m.content}`).join('\n') + "\n\n";
      }
    } catch {}

    // Build system prompt with persona and memory context
    const personaPrompt = persona !== 'guide' ? (PERSONA_PROMPTS[persona] || '') : '';
    const memorySystemContext = memoryContext ? `\n\n${memoryContext}` : '';
    const effectiveSystemPrompt = personaPrompt 
      ? personaPrompt + memorySystemContext 
      : undefined;

    // Call server AI route
    try {
      const result = await fetchWithErrorHandling<{ content: string; structured?: import("./AIResponseRenderer").StructuredAIResponse; citations?: Array<{ pmid: string; title: string; authors: string; year: number; url: string }>; follow_up_questions?: string[] }>("/api/ai/copilot/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [{ role: "user", content: question }],
          context: { activeTab, persona, system_prompt: effectiveSystemPrompt }
        })
      }, accessToken);

      if (!result.success) throw new Error(result.userMessage);
      const data = result.data;
      let text = data.content || "I am analyzing page metadata. Please verify variables directly.";
      const structured = data.structured;
      
      // Only add persona label prefix if persona is active
      if (persona === "reviewer") {
        text = `[Peer Reviewer Assessment] ${text}`;
      } else if (persona === "statistician") {
        text = `[Bio-Statistician Assessment] ${text}`;
      } else if (persona === "methodologist") {
        text = `[Methodologist Assessment] ${text}`;
      } else if (persona === "writing_coach") {
        text = `[Writing Coach Assessment] ${text}`;
      } else if (persona === "ideation") {
        text = `[Idea Generator] ${text}`;
      }const newMsg: Message = { role: 'assistant' as const, content: text, structured, citations: data.citations || [], follow_up_questions: data.follow_up_questions || [] };
      setMessages(prev => {
        const newMsgs = [...prev, newMsg];
        // Auto-save conversation after response (debounced)
        if (conversationSaveTimerRef.current) clearTimeout(conversationSaveTimerRef.current);
        conversationSaveTimerRef.current = setTimeout(async () => {
          try {
            await fetchWithErrorHandling('/api/helix/conversation', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ messages: newMsgs.slice(-20), project_id: null }),
            }, accessToken);
          } catch { /* silent */ }
        }, 2000);
        return newMsgs;
      });
      // XP is now awarded server-side, no need to double-fire
      
      // Auto-capture memory after response (Task 6)
      try {
        await fetchWithErrorHandling("/api/ai/memory/extract", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, source_tool: "helix", source_id: activeTab })
        }, accessToken);
      } catch {}
    } catch {
      setMessages(prev => [
        ...prev,
        { role: "assistant", content: "Analysis offline. Please reference the manual or launch standard simulations." }
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  // Socratic mode analogy generator
  const getAnalogy = (question: string): string => {
    const q = question.toLowerCase();
    if (q.includes('pcr') || q.includes('polymerase')) return "PCR is like a molecular photocopier — it makes millions of copies of a specific DNA region, just like making prints from a negative.";
    if (q.includes('p-value') || q.includes('statistical')) return "A p-value is like a lie detector test for your data — it tells you how likely it is that what you're seeing is real vs. just random noise.";
    if (q.includes('enzyme') || q.includes('kinetics')) return "Enzymes are like molecular assembly line workers — each one has a specific task and works at a specific speed (Vmax).";
    if (q.includes('cell') || q.includes('bacteria')) return "Bacteria are like tiny single-celled factories — they take in raw materials (nutrients) and produce useful products (proteins, energy).";
    if (q.includes('dna') || q.includes('gene')) return "DNA is like a cookbook for making you — each gene is a recipe for a specific protein, and your cells read these recipes every day.";
    if (q.includes('antibody') || q.includes('immune')) return "Antibodies are like highly trained bloodhounds — they sniff out specific targets (antigens) and sound the alarm for the immune system.";
    return "Here's a way to think about it: science is like detective work — you gather clues (data), form a theory (hypothesis), and test it with experiments.";
  };

  // Export Supplementary Report (Feature 12)
  const handleExportSupplementaryReport = () => {
    try {
      const transcript = messages.map(m => `### ${m.role.toUpperCase()}:\n${m.content}\n`).join("\n");
      const reportMarkdown = `# Supplementary Academic Report: Helix Co-Pilot Log
**Date**: ${new Date().toLocaleDateString()}
**Workspace Active**: ${activeTab.toUpperCase()}
**Persona Mode**: ${persona.toUpperCase()}

---

## Workspace Session Conversation History
${transcript}

---
## Supplementary Lab Notebook calculations
- Active DNA: ${dnaInput}
- Amino Translation sequence: ${translationResult}
- Simulated PCR Target Amplification Count: ${computedYield}
- Active Hypothesis under evaluation: ${hypothesis} (Grade: ${hypothesisEvaluation.grade})

*Document generated dynamically by Helix Co-Pilot on Quanticle.*`;

      const blob = new Blob([reportMarkdown], { type: "text/markdown;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `Supplementary_Helix_Report_${activeTab}.md`);
      link.style.visibility = "hidden";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error("Failed to export chat transcript", err);
    }
  };



  // Keyboard Shortcuts Database (Feature 15)
  const KEYBOARD_SHORTCUTS = [
    { keys: "Ctrl + S", action: "Save Active Lab Protocol" },
    { keys: "Ctrl + Alt + T", action: "Toggle Helix Copilot Console" },
    { keys: "Shift + P", action: "Trigger PRISMA Screen Step" },
    { keys: "Shift + S", action: "Start Kinetic Molecular Simulation" },
    { keys: "Alt + C", action: "Wipe uploaded DataHub dataset" }
  ];

  // Feature 4: Dynamic preparation checklist
  const preparationChecklist = useMemo(() => {
    switch (activeTab) {
      case "systematic":
        return [
          { name: "PICO variables initialized", done: true },
          { name: "MeSH syntax compiled", done: false },
          { name: "Screen at least 3 clinical trial papers", done: false }
        ];
      case "simulation":
        return [
          { name: "Adjust salt molarity concentration", done: true },
          { name: "Simulate melting temperature (Tm) curves", done: false },
          { name: "Export dataset coordinates", done: false }
        ];
      case "data":
        return [
          { name: "Import experimental CSV spreadsheet", done: false },
          { name: "Validate trend regression lines", done: false },
          { name: "Download generated Nature-grade summary", done: false }
        ];
      default:
        return [
          { name: "Check Daily Briefing items", done: true },
          { name: "Initialize new Research Project Board", done: false },
          { name: "Audit literature papers database", done: false }
        ];
    }
  }, [activeTab]);

  const prepScore = useMemo(() => {
    const doneCount = preparationChecklist.filter(c => c.done).length;
    return Math.round((doneCount / preparationChecklist.length) * 100);
  }, [preparationChecklist]);

  const activeQuestions = SUGGESTED_QUESTIONS[activeTab] || [];

  // Task 5: Idle timer for proactive pop-ups
  useEffect(() => {
    const resetIdle = () => {
      setLastActivity(Date.now());
      setShowProactiveTip(false);
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    };

    const events = ['mousedown', 'keydown', 'scroll', 'touchstart'];
    events.forEach(e => window.addEventListener(e, resetIdle));

    idleTimerRef.current = setInterval(() => {
      if (!panelOpen && !showProactiveTip && Date.now() - lastActivity > 45000) {
        const pageName = pageNames[activeTab] || activeTab;
        setProactiveTipText(`Need help with ${pageName}?`);
        setShowProactiveTip(true);
        setShowBadge(true);
        // Auto-dismiss after 5 seconds
        if (proactiveTimerRef.current) clearTimeout(proactiveTimerRef.current);
        proactiveTimerRef.current = setTimeout(() => {
          setShowProactiveTip(false);
        }, 5000);
      }
    }, 10000);

    return () => {
      events.forEach(e => window.removeEventListener(e, resetIdle));
      if (idleTimerRef.current) clearInterval(idleTimerRef.current);
      if (proactiveTimerRef.current) clearTimeout(proactiveTimerRef.current);
    };
  }, [panelOpen, lastActivity, activeTab, showProactiveTip]);

  // Collapsed Mascot Avatar with toggleable Animation Class
  const animationClass = useMemo(() => {
    if (animationMode === "orbit") return "animate-bounce duration-1000";
    if (animationMode === "pulse") return "animate-pulse duration-500";
    if (animationMode === "standby") return "";
    return "animate-bounce duration-3000"; // Float
  }, [animationMode]);

  // Double-helix SVG icon component
  const DoubleHelixIcon = ({ size = 24, spin = false, className = "" }: { size?: number; spin?: boolean; className?: string }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <style>{`.helix-spin { animation: helixSpin 8s linear infinite; } .helix-spin-fast { animation: helixSpin 0.8s linear infinite; }`}</style>
      <g className={spin ? 'helix-spin-fast' : 'helix-spin'}>
        {/* Strand 1 */}
        <path d="M4 2 C4 2 8 6 12 10 C16 14 20 18 20 22" stroke="#00C2A8" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        {/* Strand 2 */}
        <path d="M4 22 C4 22 8 18 12 14 C16 10 20 6 20 2" stroke="#14B8A6" strokeWidth="2.5" fill="none" strokeLinecap="round" opacity="0.7" />
        {/* Cross-links */}
        <line x1="8" y1="6" x2="12" y2="10" stroke="#00C2A8" strokeWidth="1" opacity="0.5" />
        <line x1="12" y1="10" x2="16" y2="14" stroke="#14B8A6" strokeWidth="1" opacity="0.5" />
        <line x1="10" y1="12" x2="14" y2="16" stroke="#00C2A8" strokeWidth="1" opacity="0.5" />
        <line x1="14" y1="8" x2="10" y2="12" stroke="#14B8A6" strokeWidth="1" opacity="0.5" />
      </g>
    </svg>
  );

  return (
    <>
      <style>{`
        .tour-highlight {
          outline: 2px solid ${skinStyles.glowHex} !important;
          box-shadow: 0 0 20px rgba(0, 194, 168, 0.9) !important;
          transition: all 0.3s ease-in-out !important;
          z-index: 50 !important;
        }
        @keyframes helixSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        @keyframes helixBounce { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-8px); } }
        @keyframes helixWiggle { 0%,100% { transform: rotate(0deg); } 25% { transform: rotate(-5deg); } 75% { transform: rotate(5deg); } }
        @keyframes helixSlideUp { from { transform: translateY(100%); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
        @keyframes helixSlideDown { from { transform: translateY(0); opacity: 1; } to { transform: translateY(100%); opacity: 0; } }
        .helix-bounce-idle { animation: helixBounce 2s ease-in-out infinite; }
        .helix-wiggle { animation: helixWiggle 0.5s ease-in-out; }
        .helix-panel-enter { animation: helixSlideUp 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
        .helix-panel-exit { animation: helixSlideDown 0.2s ease-in forwards; }
      `}</style>

      {/* Tab intro bubble — appears for 8s when switching tabs */}
      {introBubble && (
        <div
          style={{ position: 'fixed', bottom: '90px', right: '80px', zIndex: 9999, maxWidth: '260px' }}
          className="bg-[#071420] border border-[#00C2A8] rounded-lg px-4 py-3 shadow-lg animate-fade-in"
        >
          <div className="text-[11px] text-[#00C2A8] font-mono font-bold mb-1">HELIX</div>
          <p className="text-xs text-white leading-relaxed">{introBubble}</p>
          <button
            onClick={() => setIntroBubble(null)}
            className="absolute top-2 right-2 text-gray-500 hover:text-white text-xs cursor-pointer"
          >✕</button>
          {/* Triangle pointer pointing down-right toward Helix button */}
          <div style={{
            position: 'absolute', bottom: '-8px', right: '16px',
            width: 0, height: 0,
            borderLeft: '8px solid transparent',
            borderRight: '8px solid transparent',
            borderTop: '8px solid #00C2A8'
          }} />
        </div>
      )}

      {/* Proactive pop-up tooltip */}
      {showProactiveTip && !panelOpen && (
        <div className="fixed bottom-24 right-4 z-50 pointer-events-auto select-none">
          <div className="bg-slate-950 border border-[#00C2A8]/40 px-4 py-2 rounded-lg shadow-xl flex items-center gap-2 helix-wiggle">
            <Lightbulb className="w-4 h-4 text-[#C8963E]" />
            <span className="text-xs text-slate-200 font-sans">{proactiveTipText}</span>
            <button
              onClick={(e) => { e.stopPropagation(); setShowProactiveTip(false); }}
              className="text-slate-500 hover:text-white ml-1 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* 1. TOUR SPEECH BUBBLE */}
      {!tourCompleted && currentStep && (
        <div 
          className="bg-slate-950 border border-slate-800 p-4 rounded-xl shadow-2xl text-left select-none pointer-events-auto transition-all"
          style={bubbleStyle}
        >
          <div className="flex items-center justify-between border-b border-slate-850 pb-1.5 mb-2">
            <span className={`text-[10px] font-mono font-bold tracking-wider uppercase ${skinStyles.primary}`}>
              Helix Co-Pilot ({currentStepIndex + 1}/{activeTourSteps.length})
            </span>
            <button 
              onClick={handleCompleteTour} 
              className="text-slate-500 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed font-sans mb-3 font-medium">
            {currentStep.text}
          </p>

          <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-850">
            <button 
              onClick={handleCompleteTour} 
              className="text-[10px] text-slate-500 hover:text-slate-300 uppercase font-mono tracking-wider font-bold cursor-pointer"
            >
              Skip tour
            </button>
            <button
              onClick={handleNextStep}
              className={`px-3 py-1 text-[10px] font-mono font-bold uppercase rounded cursor-pointer ${skinStyles.btn}`}
            >
              {currentStepIndex === activeTourSteps.length - 1 ? "Finish" : "Next →"}
            </button>
          </div>
        </div>
      )}

      {/* 2. COLLAPSED FLOATING BUTTON — Task 5 */}
      {!panelOpen && (
        <div className="fixed bottom-4 right-4 z-50 pointer-events-auto select-none flex flex-col items-center cursor-pointer" onClick={() => { setPanelOpen(true); setShowProactiveTip(false); setShowBadge(false); }}>
          {/* Badge dot */}
          {showBadge && (
            <div style={{ borderRadius: '50%' }} className="absolute -top-1 -right-1 w-4 h-4 bg-[#00C2A8] flex items-center justify-center animate-pulse z-10">
              <span className="text-[7px] font-bold text-slate-950">!</span>
            </div>
          )}
          <div style={{ borderRadius: '50%' }} className={`w-14 h-14 border-2 bg-slate-950 flex items-center justify-center transition-all hover:scale-110 ${skinStyles.borderActive} shadow-[0_0_20px_rgba(0,194,168,0.4)] ${animationClass === 'animate-bounce duration-3000' ? 'helix-bounce-idle' : animationClass}`}>
            <DoubleHelixIcon size={32} spin={false} />
          </div>
          <div className="absolute -top-9 px-2 py-1 bg-slate-950 border border-slate-800 text-slate-400 text-[9px] uppercase font-mono font-bold tracking-widest opacity-0 group-hover:opacity-100 transition-opacity rounded whitespace-nowrap group">
            Ask Helix Co-Pilot
          </div>
        </div>
      )}

      {/* 3. OPEN EXPANDED HELIX CONSOLE — Task 5 floating panel */}
      {panelOpen && (
        <div 
          className={`fixed z-50 pointer-events-auto select-none bg-slate-950 border-2 shadow-2xl flex flex-col text-left overflow-hidden helix-panel-enter ${skinStyles.borderActive} ${isMobile ? 'inset-0 w-full h-full bottom-0 right-0 rounded-none' : 'bottom-20 right-4 rounded-xl'}`}
          style={isMobile ? {} : { width: "380px", height: "520px" }}
        >
          {/* Main Top Header */}
          <div className="p-3 border-b border-slate-850 flex items-center justify-between bg-slate-900/60">
            <div className="flex items-center gap-2">
              <DoubleHelixIcon size={28} spin={false} />
              <div>
                <span className="text-xs font-mono font-bold text-slate-200 uppercase tracking-wider block flex items-center gap-1.5">
                  Helix
                  <span className="text-[8px] font-normal text-slate-500 lowercase not-italic">— {persona === 'guide' ? 'Guide' : persona === 'reviewer' ? 'Reviewer' : persona === 'statistician' ? 'Statistician' : persona === 'methodologist' ? 'Methodologist' : persona === 'writing_coach' ? 'Writing Coach' : 'Idea Generator'}</span>
                </span>
                <span className="text-[9px] font-mono text-slate-500 block">
                  Scientific Research Assistant
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {/* Theme Selector Icon Toggle */}
              <button 
                onClick={() => {
                  const skins: ("teal"|"amber"|"green"|"silver")[] = ["teal", "amber", "green", "silver"];
                  const nextIdx = (skins.indexOf(helixSkin) + 1) % skins.length;
                  setHelixSkin(skins[nextIdx]);
                  playSynthesizedChime();
                }}
                className="p-1 bg-slate-950 hover:bg-slate-800 rounded border border-slate-800 text-slate-400 hover:text-white cursor-pointer"
                title="Change Hologram Skin Theme"
              >
                <Zap className="w-3.5 h-3.5 text-amber-400" />
              </button>

              <button 
                onClick={() => setPanelOpen(false)} 
                className="text-slate-500 hover:text-white cursor-pointer"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>
          </div>

          {/* Persona Chips — Task 5 */}
          <div className="flex items-center gap-1.5 px-3 py-2 border-b border-[#1a1f3a] overflow-x-auto scrollbar-none">
  {[
    { id: 'default', label: 'Helix', emoji: '🧬' },
    { id: 'statistician', label: 'Stats', emoji: '📊' },
    { id: 'methodologist', label: 'Methods', emoji: '🔬' },
    { id: 'writing_coach', label: 'Writing', emoji: '✍️' },
    { id: 'ideation', label: 'Ideas', emoji: '💡' },
  ].map(p => (
    <button
      key={p.id}
      onClick={() => {
        const personaMap: Record<string, any> = { 'default': 'guide', 'statistician': 'statistician', 'methodologist': 'methodologist', 'writing_coach': 'writing_coach', 'ideation': 'ideation' };
        setPersona(personaMap[p.id] as any);
        playSynthesizedChime();
        setMessages(prev => [...prev, { role: "assistant", content: `Hi! I'm your ${p.label}. Ready to help with your research today.` }]);
      }}
      className={`px-2.5 py-1 rounded-full text-[11px] font-mono whitespace-nowrap transition-all border cursor-pointer ${
        (persona === 'guide' && p.id === 'default') || persona === p.id
          ? 'bg-[#00C2A8] text-black border-[#00C2A8] font-bold'
          : 'bg-[#1a1f3a] text-gray-400 border-[#2a3050] hover:border-[#00C2A8] hover:text-[#00C2A8]'
      }`}
    >
      <span>{p.emoji}</span> {p.label}
    </button>
  ))}
</div>

          {/* Tabbed Navigation inside Helix Console */}
          <div className="flex bg-slate-900 border-b border-slate-850 p-1 gap-1">
            <button 
              onClick={() => setActiveSubTab("chat")}
              className={`flex-1 py-1 text-[9px] font-mono font-bold uppercase rounded transition-all cursor-pointer text-center truncate ${activeSubTab === "chat" ? "bg-slate-850 text-white" : "text-slate-500 hover:text-slate-300"}`}
            >
              💬 Copilot
            </button>
            <button 
              onClick={() => setActiveSubTab("timer")}
              className={`flex-1 py-1 text-[9px] font-mono font-bold uppercase rounded transition-all cursor-pointer text-center truncate ${activeSubTab === "timer" ? "bg-slate-850 text-white" : "text-slate-500 hover:text-slate-300"}`}
            >
              ⏱️ Timer
            </button>
            <button 
              onClick={() => setActiveSubTab("checklist")}
              className={`flex-1 py-1 text-[9px] font-mono font-bold uppercase rounded transition-all cursor-pointer text-center truncate ${activeSubTab === "checklist" ? "bg-slate-850 text-white" : "text-slate-500 hover:text-slate-300"}`}
            >
              📋 Prep
            </button>
          </div>

          {/* SUBTAB 1: AI COPILOT CHAT FEED */}
          {activeSubTab === "chat" && (
            <div className="flex-1 flex flex-col justify-between overflow-hidden">
              {/* Persona Engine / Active Personality (Feature 3) */}
              

              {/* Chat messages */}
              <div className="flex-1 p-3 overflow-y-auto flex flex-col gap-3 font-sans text-xs">
                {socraticMode && (
                  <div className="text-center text-[9px] text-amber-400 font-mono py-1 bg-amber-500/10 rounded">
                    🧠 Socratic mode active — Helix will guide you with questions
                  </div>
                )}                {conversationLoaded && messages.length > 1 && (
    <div className="text-center py-1">
      <span className="text-[10px] text-gray-600 font-mono bg-[#1a1f3a] px-2 py-0.5 rounded">
        \u2191 Previous conversation \u00b7 /clear to reset
      </span>
    </div>
  )}
  {messages.map((msg, idx) => (
                  <div 
                    key={idx} 
                    className={`max-w-[95%] flex gap-2 ${msg.role === "user" ? "ml-auto flex-row-reverse" : ""}`}
                  >
                    {msg.role === "assistant" && (
                      <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-1 ${skinStyles.avatarBg}`}>
                        <DoubleHelixIcon size={20} spin={false} />
                      </div>
                    )}
                    {msg.role === "user" ? (
                      <div className={`p-2.5 rounded-lg bg-[#14B8A6]/10 border border-[#14B8A6]/20 text-teal-400`}>
                        {msg.content}
                      </div>
                    ) : msg.structured ? (
                      <div className="bg-slate-900 border border-slate-850 rounded-lg p-3">
                        <AIResponseRenderer response={msg.structured} onNavigate={(tab, prefill) => {
                          setPanelOpen(false);
                          window.dispatchEvent(new CustomEvent('helix-navigate', { detail: { tab, prefill } }));
                        }} />
                        {/* TrustBadge for structured responses */}
                        {msg.structured.citations && msg.structured.citations.length > 0 && (
                          <div className="mt-2">
                            <TrustBadge
                              pmids={msg.structured.citations.map((c: any) => c.pmid).filter(Boolean)}
                              level={msg.structured.confidence === 'high' ? 'verified' : msg.structured.confidence === 'low' ? 'low' : 'partial'}
                              compact={true}
                            />
                          </div>
                        )}
                        {msg.citations && msg.citations.length > 0 && (
                          <CitationStrip citations={msg.citations} compact={true} />
                        )}
                        {msg.follow_up_questions && msg.follow_up_questions.length > 0 && (
                          <FollowUpChips
                            questions={msg.follow_up_questions}
                            onAsk={(q) => handleSendWithMessage(q)}
                          />
                        )}
                      </div>
                    ) : (
                      <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-850 text-slate-200 space-y-2">
                        <div className="text-slate-200 text-xs leading-relaxed"><MarkdownRenderer>{msg.content}</MarkdownRenderer></div>
                        {/* TrustBadge — always shown for every AI response */}
                        <div className="mt-2">
                          <TrustBadge
                            level={msg.citations && msg.citations.length > 0 ? 'partial' : 'unverified'}
                            pmids={msg.citations?.map(c => c.pmid).filter(Boolean) || []}
                            verifiedCount={msg.citations?.length || 0}
                            totalCount={Math.max(msg.citations?.length || 0, 1)}
                            compact={true}
                          />
                        </div>
                        {msg.citations && msg.citations.length > 0 && (
                          <CitationStrip citations={msg.citations} compact={true} />
                        )}
                        {msg.follow_up_questions && msg.follow_up_questions.length > 0 && (
                          <FollowUpChips
                            questions={msg.follow_up_questions}
                            onAsk={(q) => handleSendWithMessage(q)}
                          />
                        )}
                      </div>
                    )}
                  </div>
                ))}
                {chatLoading && (
                  <div className="flex gap-2 items-start max-w-[88%]">
                    <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 bg-teal-950/25">
                      <DoubleHelixIcon size={20} spin={true} />
                    </div>
                    <div className="bg-slate-900 border border-slate-850 text-slate-400 p-2.5 rounded-lg animate-pulse flex items-center gap-1">
                      Thinking<span className="animate-pulse">...</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Suggested Questions & Actions */}
              <div className="px-3 pb-2 flex flex-col gap-1 border-t border-slate-850/60 pt-2 bg-slate-950/80">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-mono font-bold text-slate-500 uppercase tracking-widest">
                    Context Prompts ({activeQuestions.length})
                  </span>
                  <button 
                    onClick={handleExportSupplementaryReport}
                    className="text-[9px] font-mono text-teal-400 hover:text-teal-300 flex items-center gap-1 cursor-pointer"
                    title="Export academic transcript"
                  >
                    <Download className="w-3 h-3" /> Report
                  </button>
                </div>
                <div className="flex flex-col gap-1 max-h-[80px] overflow-y-auto">
                  {activeQuestions.map((q, idx) => (
                    <button
                      key={idx}
                      onClick={() => askHelixAI(q)}
                      disabled={chatLoading}
                      className="w-full text-left p-1 text-[10px] text-slate-300 hover:text-teal-400 bg-slate-900/50 border border-slate-850 hover:border-teal-500/20 font-sans truncate transition-colors cursor-pointer"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              {/* Input Form */}
              <form 
                onSubmit={(e) => {
                  e.preventDefault();
                  if (chatInput.trim()) {
                    askHelixAI(chatInput);
                    setChatInput("");
                  }
                }}
                className="p-2 border-t border-slate-850 bg-slate-900/40 flex gap-1.5 pb-[env(safe-area-inset-bottom,16px)]"
              >
                <input 
                  type="text" 
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask Helix or try /timer, /translate..." 
                  disabled={chatLoading}
                  className="flex-1 bg-slate-950 border border-slate-800 text-xs text-white px-2.5 py-1.5 focus:border-teal-500 focus:outline-none placeholder-slate-500 font-sans rounded"
                />
                <button 
                  type="submit"
                  disabled={chatLoading || !chatInput.trim()}
                  className={`p-1.5 bg-teal-500 text-slate-950 hover:bg-teal-400 transition-colors flex items-center justify-center disabled:opacity-40 cursor-pointer rounded ${skinStyles.btn}`}
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          )}



          {/* SUBTAB 3: WET-LAB INCUBATION TIMER */}
          {activeSubTab === "timer" && (
            <div className="flex-1 p-3 overflow-y-auto space-y-4 text-xs font-sans text-slate-300">
              {/* Feature 2: Incubation Countdown Timer */}
              <div className="border border-slate-850 bg-slate-900/40 rounded-lg p-4 space-y-4 text-center">
                <span className="font-mono text-[10px] font-bold text-teal-400 uppercase tracking-wider block flex items-center justify-center gap-1">
                  <Clock className="w-3.5 h-3.5" /> Lab Incubation Countdown
                </span>

                <div className="font-mono text-3xl font-black text-white tracking-widest py-2 bg-slate-950 rounded border border-slate-900">
                  {Math.floor(timerSeconds / 60).toString().padStart(2, "0")}:
                  {(timerSeconds % 60).toString().padStart(2, "0")}
                </div>

                {totalTimerDuration > 0 && (
                  <div className="w-full bg-slate-900 h-1.5 rounded overflow-hidden">
                    <div 
                      className="bg-teal-500 h-full transition-all duration-300"
                      style={{ width: `${(timerSeconds / totalTimerDuration) * 100}%` }}
                    />
                  </div>
                )}

                <div className="flex justify-center gap-2">
                  {!timerActive ? (
                    <button
                      onClick={() => {
                        if (timerSeconds > 0) {
                          setTimerActive(true);
                          setTotalTimerDuration(timerSeconds);
                          playSynthesizedChime();
                        }
                      }}
                      disabled={timerSeconds === 0}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-mono font-bold text-[10px] rounded flex items-center gap-1 cursor-pointer disabled:opacity-40"
                    >
                      <Play className="w-3.5 h-3.5" /> START
                    </button>
                  ) : (
                    <button
                      onClick={() => setTimerActive(false)}
                      className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white font-mono font-bold text-[10px] rounded flex items-center gap-1 cursor-pointer"
                    >
                      <Square className="w-3.5 h-3.5" /> PAUSE
                    </button>
                  )}
                  <button
                    onClick={() => {
                      setTimerActive(false);
                      setTimerSeconds(0);
                      setTotalTimerDuration(0);
                      setTimerPresetName(null);
                    }}
                    className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-mono font-bold text-[10px] rounded flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> RESET
                  </button>
                </div>

                {/* Preset intervals */}
                <div className="space-y-1 text-left">
                  <span className="text-[9px] font-mono font-bold text-slate-500 uppercase tracking-widest block">Timer Presets</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { name: "PCR Denature", secs: 30 },
                      { name: "PCR Annealing", secs: 45 },
                      { name: "Enzyme Digest", secs: 900 },
                      { name: "Cell Lysis Block", secs: 300 }
                    ].map(p => (
                      <button
                        key={p.name}
                        onClick={() => {
                          setTimerSeconds(p.secs);
                          setTotalTimerDuration(p.secs);
                          setTimerPresetName(p.name);
                          setTimerActive(false);
                          playSynthesizedChime();
                        }}
                        className="p-1 bg-slate-950 hover:bg-slate-900 border border-slate-900 hover:border-slate-800 text-[9px] font-mono text-slate-300 truncate rounded transition-all text-left cursor-pointer"
                      >
                        ⏱️ {p.name} ({p.secs >= 60 ? `${p.secs / 60}m` : `${p.secs}s`})
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Feature 11: Ambient Sound Synthesizer */}
              <div className="border border-slate-850 bg-slate-900/40 rounded-lg p-3 space-y-2">
                <span className="font-mono text-[10px] font-bold text-teal-400 uppercase tracking-wider block flex items-center gap-1">
                  <Volume2 className="w-3.5 h-3.5" /> Ambient Wet-Lab Noise Generator
                </span>
                <p className="text-[10px] text-slate-500">
                  Synthesize high-frequency steady sound matching clinical devices to boost lab concentration.
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: "off", name: "🔈 OFF" },
                    { id: "centrifuge", name: "🌀 Centrifuge" },
                    { id: "flow", name: "💧 Fluid Flow" }
                  ].map(s => (
                    <button
                      key={s.id}
                      onClick={() => {
                        setAmbientSound(s.id as any);
                        playSynthesizedChime();
                      }}
                      className={`p-1.5 text-[9px] font-mono rounded cursor-pointer border transition-all text-center ${ambientSound === s.id ? "bg-teal-500/15 text-teal-400 border-teal-500/35 font-bold" : "bg-slate-950 border-slate-900 text-slate-400 hover:text-slate-200"}`}
                    >
                      {s.name}
                    </button>
                  ))}
                </div>
                {ambientSound !== "off" && (
                  <div className="flex items-center gap-2 pt-1.5">
                    <span className="text-[8px] text-slate-500 uppercase font-mono">Volume ({volume}%)</span>
                    <input 
                      type="range" 
                      min="0" 
                      max="100" 
                      value={volume}
                      onChange={(e) => setVolume(parseInt(e.target.value))}
                      className="flex-1 accent-teal-500 cursor-pointer h-1 rounded"
                    />
                  </div>
                )}
              </div>
            </div>
          )}



          {/* SUBTAB 5: ACTIVE PAGE PREPARATION CHECKLIST */}
          {activeSubTab === "checklist" && (
            <div className="flex-1 p-3 overflow-y-auto space-y-4 text-xs font-sans text-slate-300">
              
              {/* Feature 4: Tab Preparation checklist */}
              <div className="border border-slate-850 bg-slate-900/40 rounded-lg p-3 space-y-3">
                <div className="flex justify-between items-center">
                  <span className="font-mono text-[10px] font-bold text-teal-400 uppercase tracking-wider block flex items-center gap-1">
                    <ListChecks className="w-3.5 h-3.5" /> Workspace Preparation Audit
                  </span>
                  <span className="text-[10px] font-mono font-bold text-amber-400">{prepScore}%</span>
                </div>
                <div className="w-full bg-slate-900 h-1.5 rounded overflow-hidden">
                  <div className="bg-amber-400 h-full transition-all duration-300" style={{ width: `${prepScore}%` }} />
                </div>
                <div className="space-y-1.5">
                  {preparationChecklist.map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between text-[10px] bg-slate-950/60 p-1.5 rounded border border-slate-900">
                      <span className="text-slate-300">{item.name}</span>
                      {item.done ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : (
                        <span className="text-[8px] text-slate-500 uppercase font-mono">Pending</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Feature 15: Shortcuts guide */}
              <div className="border border-slate-850 bg-slate-900/40 rounded-lg p-3 space-y-2">
                <span className="font-mono text-[10px] font-bold text-teal-400 uppercase tracking-wider block flex items-center gap-1">
                  <Keyboard className="w-3.5 h-3.5" /> Lab Shortcuts Cheat Sheet
                </span>
                <p className="text-[10px] text-slate-500">
                  Global active hotkeys to quickly toggle analysis metrics and rescue compromised experimental trials.
                </p>
                <div className="space-y-1">
                  {KEYBOARD_SHORTCUTS.map(k => (
                    <div key={k.keys} className="flex justify-between items-center p-1.5 bg-slate-950 rounded border border-slate-900 text-[9px] font-mono">
                      <span className="text-amber-500">{k.keys}</span>
                      <span className="text-slate-400">{k.action}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Feature 13: Floating Animation state config */}
              <div className="border border-slate-850 bg-slate-900/40 rounded-lg p-3 space-y-2">
                <span className="font-mono text-[10px] font-bold text-teal-400 uppercase tracking-wider block flex items-center gap-1">
                  <Cpu className="w-3.5 h-3.5" /> Co-Pilot Idle Animation Behavior
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: "float", name: "🛸 Float Loop" },
                    { id: "orbit", name: "🌀 DNA Orbit" },
                    { id: "pulse", name: "💓 Pulse Aura" },
                    { id: "standby", name: "🛑 Standby" }
                  ].map(a => (
                    <button
                      key={a.id}
                      onClick={() => {
                        setAnimationMode(a.id as any);
                        playSynthesizedChime();
                      }}
                      className={`p-1.5 text-[9px] font-mono rounded cursor-pointer border transition-all text-center ${animationMode === a.id ? "bg-teal-500/15 text-teal-400 border-teal-500/35 font-bold" : "bg-slate-950 border-slate-900 text-slate-400 hover:text-slate-200"}`}
                    >
                      {a.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Simple Compact Footer */}
          <div className="p-2 border-t border-slate-850 bg-slate-900/40 text-[9px] font-mono text-slate-500 flex justify-between items-center">
            <span>Core Node Online</span>
            <span>v4.11.0</span>
          </div>
        </div>
      )}
    </>
  );
}
