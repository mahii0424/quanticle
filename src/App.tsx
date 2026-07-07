import React, { useState, useEffect, useRef } from "react";
import { 
  Sparkles, Layers, Activity, TrendingUp, ListPlus, BookOpen, 
  FolderGit, Database, Lock, Key, Check, CheckSquare, 
  HelpCircle, Send, X, ExternalLink, RefreshCw, BarChart2, ShieldCheck, Milestone,
  Brain, FlaskConical, Wrench, Home, Moon, Sun, Anchor, Compass, Dna, Cpu, LogOut, Search,
  ChevronDown, ChevronRight, Calculator, TestTube, FileText, ScrollText, Scan, Lightbulb,
  Trophy, BookMarked, Target, Archive, Zap, Settings
} from "lucide-react";

import { fetchWithErrorHandling } from "./utils/fetchWithErrorHandling";
import { apiFetch } from "./lib/apiFetch";
import quanticleIcon from "./assets/quanticle-logo-icon.png";
import { Profile, Project, ExperimentLog, Paper } from "./types";
import { useAuth } from "./contexts/AuthContext";
import AuthGate from "./components/AuthGate";
import PaywallModal from "./components/PaywallModal";
import SystematicAssistant from "./components/SystematicAssistant";
import SimulationModels from "./components/SimulationModels";
import MetaAnalysis from "./components/MetaAnalysis";
import LiteratureReview from "./components/LiteratureReview";
import ProtocolGenerator from "./components/ProtocolGenerator";
import PaperManagement from "./components/PaperManagement";
import ProjectLogger from "./components/ProjectLogger";
import DataHub from "./components/DataHub";
import HelixMascot from "./components/HelixMascot";
import SynthesisEngine from "./components/SynthesisEngine";
import ExperimentalDesign from "./components/ExperimentalDesign";
import TroubleshootingMaterials from "./components/TroubleshootingMaterials";
import SequenceEditor from "./components/SequenceEditor";
import Inventory from "./components/Inventory";
import AdminConsole from "./components/AdminConsole";
import ResearchTimeline from "./components/ResearchTimeline";
import WritingAssistant from "./components/WritingAssistant";
import ProtocolCalculator from "./components/ProtocolCalculator";

// Custom Nautilus components
import BioluminescentParticles from "./components/BioluminescentParticles";
import SonarLoader from "./components/SonarLoader";
import OnboardingGuide from "./components/OnboardingGuide";
import BrassDivider from "./components/BrassDivider";
import DashboardHome from "./components/DashboardHome";
import ManuscriptGenerator from "./components/ManuscriptGenerator";
import Onboarding from "./components/Onboarding";
import NautilusVoyage from "./components/NautilusVoyage";
import CommandPalette from "./components/CommandPalette";
import ThemeLab from "./components/ThemeLab";

import PaperReview from "./components/PaperReview";
import HypothesisTracker from "./components/HypothesisTracker";
import ExportCenter from "./components/ExportCenter";
import ResearchQuestionGenerator from "./components/ResearchQuestionGenerator";
export default function App() {
  const { session, accessToken, loading: authLoading, signOut } = useAuth();
  const isLoggedIn = !!session;

  const [showLogin, setShowLogin] = useState(false);
  const [activeTab, setActiveTab] = useState<"home" | "literature_review" | "systematic" | "simulation" | "meta" | "protocols" | "papers" | "projects" | "data" | "synthesis" | "hypothesis" | "experimental_design" | "troubleshooting" | "sequence_editor" | "admin" | "timeline" | "writing_assistant" | "protocol_calculator" | "inventory" | "manuscript" | "review" | "export" | "research_questions">("home");
  
  // Custom theme mode
  const [themeMode, setThemeMode] = useState<"dark" | "light">("dark");
  
  // Guided mentorship state (guided vs toolbox mode)
  const [guidedMode, setGuidedMode] = useState<boolean>(() => {
    const saved = localStorage.getItem("quanticle_guided_mode");
    return saved !== null ? JSON.parse(saved) : true;
  });

  const handleToggleGuidedMode = () => {
    const nextGuided = !guidedMode;
    setGuidedMode(nextGuided);
    localStorage.setItem("quanticle_guided_mode", JSON.stringify(nextGuided));
  };
  
  // Adaptive Onboarding roadmap
  const [roadmap, setRoadmap] = useState<any[]>(() => {
    const saved = localStorage.getItem("quanticle_roadmap");
    return saved ? JSON.parse(saved) : [];
  });
  const [showOnboarding, setShowOnboarding] = useState(() => {
    return !localStorage.getItem("quanticle_onboarding_completed");
  });
  const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState(false);
  const [hasSeenVoyageStory, setHasSeenVoyageStory] = useState(() => {
    return !!localStorage.getItem("quanticle_story_seen");
  });
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Global Session Profile State
  const [profile, setProfile] = useState<Profile>({
    id: "",
    email: "",
    full_name: "",
    tier: "private",
    storage_used_mb: 0.0,
    reading_level: "high_school",
  });

  // Global Project & Papers state
  const [projects, setProjects] = useState<Project[]>([]);
  const [logs, setLogs] = useState<ExperimentLog[]>([]);
  const [papers, setPapers] = useState<Paper[]>([]);

  // Paywall Modal Trigger State
  const [paywallOpen, setPaywallOpen] = useState(false);

  // Waitlist email form states
  const [waitlistEmail, setWaitlistEmail] = useState("");
  const [submittingWaitlist, setSubmittingWaitlist] = useState(false);
  const [waitlistSuccess, setWaitlistSuccess] = useState(false);
  const [waitlistError, setWaitlistError] = useState<string | null>(null);

  // Active project for manuscript generation
  const activeProject = projects.length > 0 ? projects[0] : null;


  // License Key Redeemer States
  const [licenseKey, setLicenseKey] = useState("");
  const [redeemStatus, setRedeemStatus] = useState<string | null>(null);

  // Synchronize profile changes from server
  const fetchProfile = async () => {
    try {
      const result = await fetchWithErrorHandling<Profile>("/api/profile", undefined, accessToken || undefined);
      if (result.success && result.data) {
        setProfile(result.data);
        // Check if user has completed onboarding
        if (result.data.onboarding_json) {
          setHasCompletedOnboarding(true);
          localStorage.setItem("quanticle_onboarding_completed", "true");
        }
      }
    } catch (err) {
      console.warn("Failed retrieving profile sync, keeping client state:", err);
    }
  };

  const handleSetReadingLevel = async (level: "high_school" | "undergraduate" | "graduate") => {
    setProfile(prev => ({ ...prev, reading_level: level }));
    try {
      await fetchWithErrorHandling<{ success: boolean }>("/api/profile/reading-level", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reading_level: level })
      }, accessToken || undefined);
      // optimistic update already applied above; no need to re-fetch
    } catch (err) {
      console.error("Failed to update reading level on server:", err);
    }
  };

  const syncAllData = async () => {
    try {
      const projResult = await fetchWithErrorHandling<Project[]>("/api/projects", undefined, accessToken || undefined);
      if (projResult.success) {
        const projData = projResult.data;
        setProjects(projData);
        
        if (projData.length > 0) {
          const activeProjId = projData[0].id;
          const logResult = await fetchWithErrorHandling<ExperimentLog[]>(`/api/projects/${activeProjId}/logs`, undefined, accessToken || undefined);
          if (logResult.success) {
            setLogs(logResult.data);
          }
        }
      }
      
      const papersResult = await fetchWithErrorHandling<Paper[]>("/api/papers", undefined, accessToken || undefined);
      if (papersResult.success) {
        setPapers(papersResult.data);
      }
    } catch (err) {
      console.warn("Failed syncing backend data, staying with local state:", err);
    }
  };

  useEffect(() => {
    if (!accessToken) return;
    fetchProfile();
    syncAllData();
  }, [accessToken]);

  // Set up Scroll Reveal Intersection Observer for landing page
  useEffect(() => {
    if (isLoggedIn) return;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("visible");
          }
        });
      },
      { threshold: 0.1 }
    );

    const cards = document.querySelectorAll(".scroll-reveal-card");
    cards.forEach((card) => observer.observe(card));

    return () => {
      cards.forEach((card) => observer.unobserve(card));
    };
  }, [isLoggedIn]);

  // Sync structural theme updates to DOM
  useEffect(() => {
    const savedTheme = localStorage.getItem("quanticle_theme") as "dark" | "light" | null;
    if (savedTheme) {
      setThemeMode(savedTheme);
      document.documentElement.classList.toggle("light", savedTheme === "light");
    } else {
      document.documentElement.classList.remove("light");
    }
  }, []);

  // Offline detection and data-light mode
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  
  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Data-light mode toggle
  const [dataLightMode, setDataLightMode] = useState(() => {
    return localStorage.getItem('quanticle_data_light') === 'true';
  });

  // Sidebar phase group collapse/expand state (must be before any conditional returns)
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const SIDEBAR_GROUPS = ["phase1", "phase2", "phase3", "synthesize", "learn"];
  const [phaseCollapsed, setPhaseCollapsed] = useState<Record<string, boolean>>(() => {
    const defaults = { phase1: false, phase2: true, phase3: true, synthesize: true, learn: true };
    try {
      const saved = localStorage.getItem("quanticle_sidebar_phases");
      return saved ? JSON.parse(saved) : defaults;
    } catch {
      return defaults;
    }
  });
  
  const toggleDataLightMode = () => {
    const next = !dataLightMode;
    setDataLightMode(next);
    localStorage.setItem('quanticle_data_light', String(next));
    if (next) {
      document.documentElement.classList.add('data-light');
    } else {
      document.documentElement.classList.remove('data-light');
    }
  };
  
  useEffect(() => {
    if (dataLightMode) {
      document.documentElement.classList.add('data-light');
    } else {
      document.documentElement.classList.remove('data-light');
    }
  }, [dataLightMode]);

// Keyboard shortcut for command palette (Cmd+K / Ctrl+K)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setCommandPaletteOpen(true);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleToggleTheme = () => {
    const nextTheme = themeMode === "dark" ? "light" : "dark";
    setThemeMode(nextTheme);
    localStorage.setItem("quanticle_theme", nextTheme);
    
    const root = document.documentElement;
    root.classList.add("porthole-reveal-active");
    root.classList.toggle("light", nextTheme === "light");
    
    setTimeout(() => {
      root.classList.remove("porthole-reveal-active");
    }, 850);
  };

  const handleRedeemLicense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!licenseKey.trim()) return;

    setRedeemStatus("Verifying license key coordinates...");
    try {
      const result = await fetchWithErrorHandling<{ profile: Profile, error?: string }>("/api/license/redeem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: licenseKey })
      }, accessToken || undefined);
      if (result.success) {
        const data = result.data;
        if (data?.profile) setProfile(data.profile);
        setRedeemStatus(`Success: Active ${data?.profile?.tier ?? 'Upgraded'} Account!`);
        setTimeout(() => setRedeemStatus(null), 3000);
        setLicenseKey("");
      } else {
        setRedeemStatus(`Error: ${result.userMessage}`);
        setTimeout(() => setRedeemStatus(null), 3000);
      }
    } catch (err) {
      setRedeemStatus("Network validation failure.");
      setTimeout(() => setRedeemStatus(null), 3000);
    }
  };

  const handleWaitlistSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!waitlistEmail.trim() || !waitlistEmail.includes("@")) {
      setWaitlistError("Please specify a valid email address.");
      return;
    }
    setWaitlistError(null);

    setSubmittingWaitlist(true);
    try {
      const result = await fetchWithErrorHandling<any>("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: waitlistEmail, source: "App Landing Page" })
      });
      if (result.success) {
        setWaitlistSuccess(true);
        setWaitlistEmail("");
      } else {
        setWaitlistError(result.userMessage || "Submission failed.");
      }
    } catch (err) {
      console.error(err);
      setWaitlistError("Network connection issue. Please try again.");
    } finally {
      setSubmittingWaitlist(false);
    }
  };

  const handleCardMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const card = e.currentTarget;
    const rect = card.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    card.style.setProperty("--mouse-x", `${x}px`);
    card.style.setProperty("--mouse-y", `${y}px`);
  };

  // ─── AUTH LOADING STATE ───────────────────────────────────────
  if (authLoading) {
    return (
      <div className="min-h-screen bg-nt-bg font-sans text-nt-text flex items-center justify-center">
        <SonarLoader />
      </div>
    );
  }

  // ─── NOT LOGGED IN: SHOW LANDING PAGE ─────────────────────────
  if (!session) {
    return (
      <>
        {showLogin ? (
          <AuthGate />
        ) : (
          <div id="landing-page" className="min-h-screen bg-nt-bg font-sans text-nt-text flex flex-col antialiased selection:bg-nt-primary/20 transition-colors duration-300">
            {/* Navigation Header */}
            <header className="sticky top-0 z-40 bg-nt-bg/85 backdrop-blur-md border-b border-nt-border px-6 py-4 flex justify-between items-center max-w-7xl w-full mx-auto select-none">
              <div className="flex items-center gap-2">
                <img src={quanticleIcon} alt="Quanticle" className="h-7 w-auto" />
                <span className="text-2xl font-bold tracking-tight text-white font-display">Quanticle</span>
              </div>
              <nav className="hidden md:flex items-center gap-8 text-sm font-mono font-bold tracking-wider text-nt-text-sec">
                <a href="#features" className="hover:text-nt-primary transition-colors">Features</a>
                <a href="#pricing" className="hover:text-nt-primary transition-colors">Pricing Plans</a>
                <a href="#waitlist-row" className="hover:text-nt-primary transition-colors">Join Us</a>
              </nav>
              <div className="flex items-center gap-3.5">
                <button onClick={handleToggleTheme} className="p-1.5 border border-nt-border hover:border-nt-primary text-nt-text-sec hover:text-nt-primary transition-all cursor-pointer" title="Toggle Theme">
                  {themeMode === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </button>
                <button onClick={() => setShowLogin(true)} className="px-4.5 py-2 text-sm font-mono font-bold text-slate-950 bg-nt-primary border border-nt-primary hover:bg-nt-primary/80 transition-all cursor-pointer flex items-center gap-2">
                  Open Workspace <Compass className="w-3.5 h-3.5 text-slate-950" />
                </button>
              </div>
            </header>

            {/* Hero */}
            <section className="px-6 pt-24 pb-16 text-center max-w-5xl mx-auto space-y-8 flex-1 flex flex-col justify-center relative min-h-[500px]">
              <BioluminescentParticles />
              <div className="space-y-4 relative z-10 max-w-3xl mx-auto">
                <span className="inline-flex py-1 px-3 border border-nt-brass/40 bg-nt-brass/5 text-[#a3e635] text-[12px] font-black tracking-widest font-mono">Created for student researchers and curious minds</span>
                <h1 className="text-5xl md:text-7xl font-black text-white tracking-tighter leading-none font-display ">Your AI Assistant for Student Science & Research</h1>
                <p className="text-nt-text-sec text-sm sm:text-base leading-relaxed max-w-2xl mx-auto">We make it easy to design experiments, read scientific papers, and run simulations. Perfect for high school and undergraduate students who want to do real science but don't know where to start.</p>
              </div>
              <div className="pt-4 flex flex-wrap justify-center gap-4 relative z-10 select-none">
                <a href="#waitlist-row" className="px-6 py-3 bg-nt-primary text-slate-950 text-sm font-black font-mono tracking-wider hover:bg-nt-primary/80 transition-all">Sign Up for Free</a>
                <button onClick={() => setShowLogin(true)} className="px-6 py-3 bg-transparent border border-nt-border hover:border-nt-primary text-white text-sm font-bold font-mono tracking-wider transition-all cursor-pointer">Open Free Workspace</button>
              </div>
              <div className="pt-12 border-t border-nt-border/60 max-w-2xl mx-auto relative z-10">
                <div className="text-[12px] font-bold text-nt-text-muted tracking-widest font-mono">Used by students from</div>
                <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 mt-3 text-sm text-[#a3e635] font-bold font-mono tracking-wide">
                  <span>Broad Institute Fellows</span><span className="text-nt-border">•</span>
                  <span>NSRI Partnership</span><span className="text-nt-border">•</span>
                  <span>YRI Scholars Guild</span><span className="text-nt-border">•</span>
                  <span>Heidelberg Micro-Biotics</span>
                </div>
              </div>
            </section>

            {/* Features */}
            <section id="features" className="bg-nt-surface border-t border-b border-nt-border py-20 px-6">
              <div className="max-w-7xl mx-auto space-y-14">
                <div className="text-center space-y-2 select-none">
                  <span className="text-[13px] font-extrabold tracking-widest text-[#a3e635] block font-mono">Features</span>
                  <h2 className="text-3xl font-bold tracking-tight text-white font-display">All-in-One Science Toolbox</h2>
                  <p className="text-nt-text-sec text-sm max-w-lg mx-auto leading-relaxed">Everything you need to find a research question, design your study, test your ideas with simulators, and write it all up.</p>
                </div>
                <div id="module-1-grid" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 text-left">
                  {[
                    { icon: <Layers className="w-5 h-5" />, color: "#8b5cf6", title: "Explore Literature", desc: "Search, sort, and save papers", items: ["Find gaps in current research", "Build easy-to-use search strings", "Map out your papers checklist", "Auto-summarize academic studies"] },
                    { icon: <Activity className="w-5 h-5" />, color: "#c4b5fd", title: "Run Simulations", desc: "Test your ideas with virtual models", items: ["Model enzyme speeds", "Simulate how diseases spread", "Calculate how many tests you need", "Interactive sliders & graphs"] },
                    { icon: <TrendingUp className="w-5 h-5" />, color: "#a3e635", title: "Combine Results", desc: "Group multiple studies together", items: ["Auto-calculate overall trends", "Beautiful study comparison charts", "Check for publication bias", "Clear, simple explanations"] },
                    { icon: <ListPlus className="w-5 h-5" />, color: "#8b5cf6", title: "Step-by-Step Protocols", desc: "Get clear instructions for lab tests", items: ["Easy volume calculators", 'Clear "Explain Why" sections', "DNA and protein copying plans", "Print or download guides"] },
                  ].map((card, i) => (
                    <div key={i} onMouseMove={handleCardMouseMove} className="glow-card scroll-reveal-card p-6 flex flex-col justify-between space-y-5">
                      <div className="space-y-4">
                        <div className="inline-flex p-2" style={{ backgroundColor: `${card.color}10`, color: card.color }}>{card.icon}</div>
                        <div className="space-y-1">
                          <h3 className="text-sm font-extrabold tracking-wider text-white font-mono">{card.title}</h3>
                          <p className="text-[13px] text-nt-text-muted">{card.desc}</p>
                        </div>
                        <ul className="space-y-1.5 text-[14px] text-nt-text-sec font-mono">
                          {card.items.map((item, j) => (
                            <li key={j} className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full inline-block shrink-0" style={{ backgroundColor: card.color }} /> {item}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            <BrassDivider label="Workspace Calibrations · Section 1" pressurePercent={72} />

            {/* Data Hub Section */}
            <section id="architecture" className="py-20 px-6 max-w-7xl mx-auto space-y-14">
              <div className="text-center space-y-2 select-none">
                <span className="text-[13px] font-extrabold tracking-widest text-[#a3e635] block font-mono">Module 02</span>
                <h2 className="text-3xl font-bold tracking-tight text-white font-display">Data Assembly & Analysis Hub</h2>
                <p className="text-nt-text-sec text-sm max-w-md mx-auto leading-relaxed">Log observations, catalog research papers, parse spreadsheets, and write clean project reports.</p>
              </div>
              <div id="module-2-grid" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 text-left">
                {["Research Logging", "Paper Cataloging", "File Organizer", "Easy Filtering", "Data Visualization", "AI-Powered Synthesis"].map((title, i) => (
                  <div key={i} className="bg-nt-surface border border-nt-border p-5 space-y-2 hover:border-[#c4b5fd]/30 transition-all select-none">
                    <h3 className="text-[14px] font-bold text-[#c4b5fd] tracking-widest font-mono">{title}</h3>
                    <p className="text-[14px] text-nt-text-sec leading-relaxed">Powerful tools to manage your research data efficiently.</p>
                  </div>
                ))}
              </div>
              <div className="p-7 bg-[#1f1634] border-l-4 border-2 border-l-[#a3e635] border-nt-border max-w-3xl mx-auto py-5 relative select-none">
                <span className="text-white font-bold block text-base leading-snug font-display tracking-tight text-center">"Our platform gets smarter as you log findings, helping you design even better follow-up tests."</span>
              </div>
            </section>

            {/* Pricing */}
            <section id="pricing" className="bg-nt-surface border-t border-nt-border py-20 px-6">
              <div className="max-w-7xl mx-auto space-y-12">
                <div className="text-center space-y-2 select-none">
                  <span className="text-[13px] font-extrabold tracking-widest text-[#a3e635] block font-mono">Pricing Plans</span>
                  <h2 className="text-3xl font-bold tracking-tight text-white font-display">Affordable Plans for Students</h2>
                  <p className="text-nt-text-sec text-sm max-w-sm mx-auto leading-relaxed">Select a plan that fits your goals.</p>
                </div>
                <div id="pricing-matrix-cabins" className="grid grid-cols-1 lg:grid-cols-4 border-2 border-[#322154] divide-y lg:divide-y-0 lg:divide-x divide-[#322154] bg-[#0a080f] text-left">
                  {[
                    { name: "Private", price: "$0", tag: "FREE FOR INDIVIDUAL STUDENTS", color: "#8b5cf6", features: ["1 Active Research Project", "3 Saved Papers Limit", "Standard PCR guides", "Basic Simulators"], featured: false },
                    { name: "Personal", price: "$10", tag: "FOR ACTIVE STUDENTS & ADVISORS", color: "#8b5cf6", features: ["5 Active Projects", "25 Saved Research Papers", '"Explain Why" AI Guides', "Complete Data Charts"], featured: true },
                    { name: "Pod", price: "$30", tag: "FOR SMALL LAB TEAMS", color: "#8b5cf6", features: ["15 Shared Team Projects", "Unlimited Saved Papers", "Full-Text PDF Reader", "24/7 Priority AI Help"], featured: false },
                    { name: "Professional", price: "$100", tag: "FOR SCHOOLS & INSTITUTIONS", color: "#8b5cf6", features: ["Unlimited Projects", "Multi-School Accounts", "Direct API Integration", "Teacher/Advisor Portals"], featured: false },
                  ].map((plan, i) => (
                    <div key={i} className={`p-6 space-y-6 flex flex-col justify-between ${plan.featured ? 'bg-[#322154]/30 relative' : ''} hover:bg-[#1f1634]/35 transition-colors`}>
                      {plan.featured && <div className="absolute top-0 right-0 bg-[#8b5cf6] text-[#0a080f] px-3 py-1 text-[11px] font-black font-mono tracking-wider">Recommended Plan</div>}
                      <div className="space-y-4">
                        <div>
                          <h4 className={`font-bold text-[13px] font-mono tracking-widest`} style={{ color: plan.color }}>{plan.name}</h4>
                          <div className="text-3xl font-bold font-display text-white mt-1">{plan.price}</div>
                          <span className="text-[13px] text-nt-text-muted block font-mono">{plan.tag}</span>
                        </div>
                        <ul className="text-[14px] text-nt-text-sec space-y-2 font-mono">
                          {plan.features.map((f, j) => (
                            <li key={j} className="flex items-center gap-2"><Check className={`w-3 h-3 shrink-0 ${plan.featured ? 'text-[#8b5cf6]' : 'text-nt-text-muted'}`} /> {f}</li>
                          ))}
                        </ul>
                      </div>
                      <button onClick={() => setShowLogin(true)} className={`w-full py-2 text-sm font-bold font-mono tracking-wider transition-all cursor-pointer ${
                        plan.featured ? 'bg-[#8b5cf6] text-slate-950 hover:bg-[#8b5cf6]/85' : 'bg-transparent border border-[#322154] text-white hover:border-[#8b5cf6]'
                      }`}>
                        {plan.featured ? "Get Personal Plan" : `Select ${plan.name} Plan`}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Waitlist */}
            <section id="waitlist-row" className="py-16 px-6 max-w-4xl mx-auto space-y-8 select-none text-center">
              <div className="space-y-2">
                <span className="text-[12px] text-nt-primary font-bold font-mono tracking-widest">Stay Updated</span>
                <h3 className="text-xl font-bold font-display tracking-tight text-white">Join Our Launch List</h3>
                <p className="text-sm text-nt-text-sec max-w-sm mx-auto">Get notified immediately when we add new features, guides, and simulators.</p>
              </div>
              <form onSubmit={handleWaitlistSubmit} className="max-w-md mx-auto flex gap-2">
                <input type="email" required value={waitlistEmail} onChange={(e) => setWaitlistEmail(e.target.value)} placeholder="Enter your email address..." className="flex-1 bg-nt-surface border border-nt-border px-4 py-2.5 text-sm text-white placeholder-nt-text-muted focus:border-nt-primary focus:outline-none font-mono" />
                <button type="submit" disabled={submittingWaitlist} className="px-6 py-2.5 bg-nt-primary text-slate-950 font-black text-sm font-mono tracking-wider hover:bg-nt-primary/90 cursor-pointer disabled:opacity-40">{submittingWaitlist ? "Sending..." : "Subscribe"}</button>
              </form>
              {waitlistError && <div className="p-3 bg-rose-950/40 border border-rose-500/30 max-w-md mx-auto text-[14px] font-mono text-rose-300">{waitlistError}</div>}
              {waitlistSuccess && <div className="p-3 bg-nt-surface border border-nt-primary max-w-md mx-auto text-[14px] font-mono text-nt-primary">Subscribed! We will keep you updated.</div>}
              <div className="pt-8 border-t border-nt-border max-w-md mx-auto text-center text-[13px] text-nt-text-muted font-mono tracking-wide">
                <span>Designed for high school & undergraduate researchers</span>
              </div>
            </section>

            {/* Footer */}
            <footer className="border-t border-nt-border bg-nt-surface py-8 px-6 text-center select-none font-mono text-[13px] text-[rgba(196,181,253,0.5)]">
              <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
                <div className="flex items-center gap-1.5 font-sans font-bold text-white text-sm">
                  <Anchor className="w-4 h-4 text-nt-primary" /> QUANTICLE INC.
                </div>
                <div className="flex gap-6">
                  <a href="#features" className="hover:text-white transition-colors">Features</a>
                  <a href="#pricing" className="hover:text-white transition-colors">Plans</a>
                  <a href="#waitlist-row" className="hover:text-white transition-colors">Subscribe</a>
                </div>
                <div>© 2026 QUANTICLE · STUDENT SCIENCE PLATFORM</div>
              </div>
            </footer>
          </div>
        )}
      </>
    );
  }

  // ─── LOGGED IN: SHOW DASHBOARD ────────────────────────────────
  // Check if first-time user (no projects, papers, logs, and no onboarding_json)
  const showOnboardingQuiz = profile && ((profile as any).onboarding_step === undefined || (profile as any).onboarding_step < 4);

  const handleOnboardingComplete = (updatedProfile: Profile) => {
    setShowOnboarding(false);
    setHasCompletedOnboarding(true);
    setProfile(updatedProfile);
    localStorage.setItem("quanticle_onboarding_completed", "true");
  };

  if (showOnboardingQuiz) {
    if (!hasSeenVoyageStory) {
      return (
        <NautilusVoyage
          onComplete={() => {
            localStorage.setItem("quanticle_story_seen", "true");
            setHasSeenVoyageStory(true);
          }}
        />
      );
    }
    return <Onboarding profile={profile} onComplete={handleOnboardingComplete} />;
  }


  // Accordion behavior: opening one nav group collapses the others, so the
  // sidebar only ever shows one group's items at a time.
  const togglePhase = (phase: string) => {
    setPhaseCollapsed(prev => {
      const wasOpen = !prev[phase];
      const next: Record<string, boolean> = {};
      SIDEBAR_GROUPS.forEach(p => { next[p] = true; });
      if (!wasOpen) next[phase] = false;
      localStorage.setItem("quanticle_sidebar_phases", JSON.stringify(next));
      return next;
    });
  };

  return (
    <div className="min-h-screen bg-nt-bg font-sans text-nt-text flex flex-col antialiased selection:bg-nt-primary/20 transition-colors duration-300">
      <div id="dashboard-wrapper" className="flex-1 flex min-h-screen">
        {/* Mobile top bar */}
        <div className="md:hidden fixed top-0 left-0 right-0 h-12 z-50 bg-[#0a080f] border-b border-[#322154] flex items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <img src={quanticleIcon} alt="Quanticle" className="h-5 w-auto" />
            <span className="text-base font-bold tracking-tight text-white font-display ">Quanticle</span>
          </div>
          <button onClick={() => setSidebarOpen(true)} className="text-white p-2 cursor-pointer" aria-label="Open menu">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
          </button>
        </div>

        {/* Mobile sidebar backdrop */}
        {sidebarOpen && (
          <div
            className="md:hidden fixed inset-0 z-30 bg-black/50"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* SIDEBAR */}
        <aside onClick={(e) => { if ((e.target as HTMLElement).closest('button')) setSidebarOpen(false); }} className={`w-60 bg-nt-surface border-r border-nt-border flex flex-col justify-between h-screen sticky top-0 flex-shrink-0 z-40 select-none md:translate-x-0 transition-transform duration-200 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} md:block`} role="navigation" aria-label="Main sidebar navigation">
          <div className="p-5 border-b border-nt-border space-y-3.5">
            <div className="flex justify-between items-center">
              <div className="flex items-center gap-2">
                <img src={quanticleIcon} alt="Quanticle" className="h-5 w-auto" />
                <span className="text-base font-bold tracking-tight text-white font-display ">Quanticle</span>
              </div>
              <button onClick={() => signOut()} className="text-[12px] border border-nt-border px-1.5 py-0.5 hover:border-rose-500 hover:text-rose-400 tracking-tight font-mono cursor-pointer flex items-center gap-1">
                <LogOut className="w-3 h-3" /> Sign Out
              </button>
            </div>
            <div className="bg-nt-bg p-2 flex items-center justify-between border border-nt-border">
              <div className="flex items-center gap-2">
                <div className="w-5 h-5 bg-[#a3e635]/20 border border-[#a3e635] text-[#a3e635] flex items-center justify-center text-[13px] font-bold">A</div>
                <div className="text-left">
                  <p className="text-[13px] font-black leading-none text-white max-w-[100px] truncate">{profile?.full_name ?? 'Dev User'}</p>
                  <span className="text-[11px] text-[#8b5cf6] font-mono leading-none ">{profile?.tier ?? 'free'} license</span>
                </div>
              </div>
              <div className="w-2 h-2 rounded-full bg-nt-primary animate-ping" />
            </div>
          </div>
          
          <nav className="flex-1 p-2 space-y-0.5 overflow-y-auto scrollbar-none text-left" aria-label="Research tool navigation">
            {/* Home & Timeline — always visible */}
            <button onClick={() => setActiveTab("home")} aria-current={activeTab === "home" ? "page" : undefined} className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-bold transition-all duration-300 sweep-nav-item border-l-2 cursor-pointer ${activeTab === "home" ? "bg-nt-bg border-l-nt-primary text-nt-primary" : "border-l-transparent text-nt-text-sec hover:text-white"}`}>
              <Home className="w-4 h-4 flex-shrink-0" aria-hidden="true" /><span className="font-mono text-[13px] tracking-wider ">Workspace Home</span>
            </button>
            <button onClick={() => setActiveTab("timeline")} aria-current={activeTab === "timeline" ? "page" : undefined} className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-bold transition-all duration-300 sweep-nav-item border-l-2 cursor-pointer ${activeTab === "timeline" ? "bg-nt-bg border-l-nt-primary text-nt-primary" : "border-l-transparent text-nt-text-sec hover:text-white"}`}>
              <Milestone className="w-4 h-4 flex-shrink-0 text-[#8b5cf6]" aria-hidden="true" /><span className="font-mono text-[13px] tracking-wider text-[#8b5cf6]">My Timeline</span>
            </button>

            {/* PHASE 1 — DISCOVER */}
            <div className="pt-3 pb-0.5">
              <button onClick={() => togglePhase('phase1')} className="w-full flex items-center justify-between px-3 py-1 text-[12px] font-mono font-bold tracking-widest text-[rgba(196,181,253,0.5)] hover:text-[#8b5cf6] transition-colors cursor-pointer border-l-2 border-transparent hover:border-l-[#8b5cf6]">
                <span className="flex items-center gap-1.5">
                  <Scan className="w-3 h-3" />
                  Phase 1 — Discover
                </span>
                {phaseCollapsed.phase1 ? <ChevronRight className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
            </div>
            {!phaseCollapsed.phase1 && (
              <div className="space-y-0.5">
                {[
                  { tab: "research_questions", icon: <Lightbulb className="w-4 h-4 flex-shrink-0" aria-hidden="true" />, label: "Research Questions", hoverBg: "hover:bg-[#071c2c]/60" },
                  { tab: "papers", icon: <BookOpen className="w-4 h-4 flex-shrink-0" aria-hidden="true" />, label: "My Papers", hoverBg: "hover:bg-[#071c2c]/60" },
                  { tab: "systematic", icon: <Search className="w-4 h-4 flex-shrink-0" aria-hidden="true" />, label: "Search Literature", hoverBg: "hover:bg-[#071c2c]/60" },
                  { tab: "literature_review", icon: <Layers className="w-4 h-4 flex-shrink-0" aria-hidden="true" />, label: "Literature Review", hoverBg: "hover:bg-[#071c2c]/60" },
                  { tab: "sequence_editor", icon: <Dna className="w-4 h-4 flex-shrink-0" aria-hidden="true" />, label: "DNA Sequence", hoverBg: "hover:bg-[#071c2c]/60" },
                ].map((item) => (
                  <button key={item.tab} onClick={() => setActiveTab(item.tab as any)} aria-current={activeTab === item.tab ? "page" : undefined} className={`w-full flex items-center gap-3 px-3 py-1.5 text-sm font-bold transition-all duration-300 sweep-nav-item border-l-2 cursor-pointer ${item.hoverBg} ${activeTab === item.tab ? "bg-nt-bg border-l-nt-primary text-nt-primary" : "border-l-transparent text-nt-text-sec hover:text-white"}`}>
                    {item.icon}<span className="font-mono text-[13px] tracking-wider ">{item.label}</span>
                  </button>
                ))}
              </div>
            )}

            {/* PHASE 2 — DESIGN */}
            <div className="pt-3 pb-0.5">
              <button onClick={() => togglePhase('phase2')} className="w-full flex items-center justify-between px-3 py-1 text-[12px] font-mono font-bold tracking-widest text-[rgba(196,181,253,0.5)] hover:text-[#a3e635] transition-colors cursor-pointer border-l-2 border-transparent hover:border-l-[#a3e635]">
                <span className="flex items-center gap-1.5">
                  <TestTube className="w-3 h-3" />
                  Phase 2 — Design
                </span>
                {phaseCollapsed.phase2 ? <ChevronRight className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
            </div>
            {!phaseCollapsed.phase2 && (
              <div className="space-y-0.5">
                {[
                  { tab: "experimental_design", icon: <FlaskConical className="w-4 h-4 flex-shrink-0" aria-hidden="true" />, label: "Experiment Design", hoverBg: "hover:bg-[#1a1200]/60" },
                  { tab: "protocols", icon: <ListPlus className="w-4 h-4 flex-shrink-0" aria-hidden="true" />, label: "Protocol Builder", hoverBg: "hover:bg-[#1a1200]/60" },
                  { tab: "protocol_calculator", icon: <Calculator className="w-4 h-4 flex-shrink-0" aria-hidden="true" />, label: "Lab Calculator", hoverBg: "hover:bg-[#1a1200]/60" },
                  { tab: "inventory", icon: <Database className="w-4 h-4 flex-shrink-0" aria-hidden="true" />, label: "Inventory", hoverBg: "hover:bg-[#1a1200]/60" },
                ].map((item) => (
                  <button key={item.tab} onClick={() => setActiveTab(item.tab as any)} aria-current={activeTab === item.tab ? "page" : undefined} className={`w-full flex items-center gap-3 px-3 py-1.5 text-sm font-bold transition-all duration-300 sweep-nav-item border-l-2 cursor-pointer ${item.hoverBg} ${activeTab === item.tab ? "bg-nt-bg border-l-nt-primary text-nt-primary" : "border-l-transparent text-nt-text-sec hover:text-white"}`}>
                    {item.icon}<span className="font-mono text-[13px] tracking-wider ">{item.label}</span>
                  </button>
                ))}
              </div>
            )}

            {/* PHASE 3 — ANALYZE */}
            <div className="pt-3 pb-0.5">
              <button onClick={() => togglePhase('phase3')} className="w-full flex items-center justify-between px-3 py-1 text-[12px] font-mono font-bold tracking-widest text-[rgba(196,181,253,0.5)] hover:text-[#c4b5fd] transition-colors cursor-pointer border-l-2 border-transparent hover:border-l-[#c4b5fd]">
                <span className="flex items-center gap-1.5">
                  <BarChart2 className="w-3 h-3" />
                  Phase 3 — Analyze
                </span>
                {phaseCollapsed.phase3 ? <ChevronRight className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
            </div>
            {!phaseCollapsed.phase3 && (
              <div className="space-y-0.5">
                {[
                  { tab: "simulation", icon: <Activity className="w-4 h-4 flex-shrink-0" aria-hidden="true" />, label: "Simulations", hoverBg: "hover:bg-[#071a0f]/60" },
                  { tab: "meta", icon: <TrendingUp className="w-4 h-4 flex-shrink-0" aria-hidden="true" />, label: "Meta-Analysis", hoverBg: "hover:bg-[#071a0f]/60" },
                  { tab: "data", icon: <FileText className="w-4 h-4 flex-shrink-0" aria-hidden="true" />, label: "Data & Charts", hoverBg: "hover:bg-[#071a0f]/60" },
                  { tab: "writing_assistant", icon: <Sparkles className="w-4 h-4 flex-shrink-0 text-[#8b5cf6] animate-pulse" aria-hidden="true" />, label: "Writing Assistant", hoverBg: "hover:bg-[#071a0f]/60" },
                ].map((item) => (
                  <button key={item.tab} onClick={() => setActiveTab(item.tab as any)} aria-current={activeTab === item.tab ? "page" : undefined} className={`w-full flex items-center gap-3 px-3 py-1.5 text-sm font-bold transition-all duration-300 sweep-nav-item border-l-2 cursor-pointer ${item.hoverBg} ${activeTab === item.tab ? "bg-nt-bg border-l-nt-primary text-nt-primary" : "border-l-transparent text-nt-text-sec hover:text-white"}`}>
                    {item.icon}<span className="font-mono text-[13px] tracking-wider ">{item.label}</span>
                  </button>
                ))}
              </div>
            )}

            {/* SYNTHESIZE group */}
            <div className="pt-3 pb-0.5">
              <button onClick={() => togglePhase('synthesize')} className="w-full flex items-center justify-between px-3 py-1 text-[12px] font-mono font-bold tracking-widest text-[rgba(196,181,253,0.5)] hover:text-[#8b5cf6] transition-colors cursor-pointer border-l-2 border-transparent hover:border-l-[#8b5cf6]">
                <span className="flex items-center gap-1.5">
                  <Brain className="w-3 h-3" />
                  Synthesize
                </span>
                {phaseCollapsed.synthesize ? <ChevronRight className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
            </div>
            {!phaseCollapsed.synthesize && (
              <div className="space-y-0.5">
                {[
                  { tab: "synthesis", icon: <Lightbulb className="w-4 h-4 flex-shrink-0" aria-hidden="true" />, label: "Research Gaps", hoverBg: "hover:bg-[#1f1634]/80" },
                  { tab: "hypothesis", icon: <Target className="w-4 h-4 flex-shrink-0" aria-hidden="true" />, label: "Hypothesis Tracker", hoverBg: "hover:bg-[#1f1634]/80" },
                  { tab: "projects", icon: <FolderGit className="w-4 h-4 flex-shrink-0" aria-hidden="true" />, label: "Research Projects", hoverBg: "hover:bg-[#1f1634]/80" },
                  { tab: "troubleshooting", icon: <Wrench className="w-4 h-4 flex-shrink-0" aria-hidden="true" />, label: "Troubleshooting", hoverBg: "hover:bg-[#1f1634]/80" },
                  { tab: "manuscript", icon: <ScrollText className="w-4 h-4 flex-shrink-0" aria-hidden="true" />, label: "Draft My Paper", hoverBg: "hover:bg-[#1f1634]/80" },
                  { tab: "admin", icon: <Cpu className="w-4 h-4 flex-shrink-0" aria-hidden="true" />, label: "Admin", hoverBg: "hover:bg-[#1f1634]/80" },
                ].map((item) => (
                  <button key={item.tab} onClick={() => setActiveTab(item.tab as any)} role="menuitem" aria-current={activeTab === item.tab ? "page" : undefined} className={`w-full flex items-center gap-3 px-3 py-1.5 text-sm font-bold transition-all duration-300 sweep-nav-item border-l-2 cursor-pointer ${item.hoverBg} ${activeTab === item.tab ? "bg-nt-bg border-l-nt-primary text-nt-primary" : "border-l-transparent text-nt-text-sec hover:text-white"}`}>
                    {item.icon}<span className="font-mono text-[13px] tracking-wider ">{item.label}</span>
                  </button>
                ))}
              </div>
            )}

            {/* LEARN group */}
            <div className="pt-3 pb-0.5">
              <button onClick={() => togglePhase('learn')} className="w-full flex items-center justify-between px-3 py-1 text-[12px] font-mono font-bold tracking-widest text-[rgba(196,181,253,0.5)] hover:text-[#a3e635] transition-colors cursor-pointer border-l-2 border-transparent hover:border-l-[#a3e635]">
                <span className="flex items-center gap-1.5">
                  <Trophy className="w-3 h-3" />
                  Learn
                </span>
                {phaseCollapsed.learn ? <ChevronRight className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
            </div>
            {!phaseCollapsed.learn && (
              <div className="space-y-0.5">
                {[
                  { tab: "export", icon: <Archive className="w-4 h-4 flex-shrink-0" aria-hidden="true" />, label: "Export Center", hoverBg: "hover:bg-[#1a0f2e]/60" },
                  { tab: "review", icon: <BookMarked className="w-4 h-4 flex-shrink-0" aria-hidden="true" />, label: "Daily Review", hoverBg: "hover:bg-[#1a0f2e]/60" },
                ].map((item) => (
                  <button key={item.tab} onClick={() => setActiveTab(item.tab as any)} role="menuitem" aria-current={activeTab === item.tab ? "page" : undefined} className={`w-full flex items-center gap-3 px-3 py-1.5 text-sm font-bold transition-all duration-300 sweep-nav-item border-l-2 cursor-pointer ${item.hoverBg} ${activeTab === item.tab ? "bg-nt-bg border-l-nt-primary text-nt-primary" : "border-l-transparent text-nt-text-sec hover:text-white"}`}>
                    {item.icon}<span className="font-mono text-[13px] tracking-wider ">{item.label}</span>
                  </button>
                ))}
              </div>
            )}
          </nav>

          <div className="p-4 border-t border-nt-border bg-nt-bg font-mono text-[12px] text-nt-text-muted select-none text-left space-y-1.5">
            <div className="flex justify-between items-center">
              <span>License Classify:</span>
              <span className="text-[#8b5cf6] font-bold">{profile.tier}</span>
            </div>
            <div className="w-full bg-[#322154] h-1.5">
              <div className="bg-nt-primary h-full transition-all" style={{ width: profile.tier === "private" ? "15%" : profile.tier === "personal" ? "50%" : "100%" }} />
            </div>
            <div className="flex justify-between items-center pt-1">
              <span className="block text-[11px]">Academic Sandbox Instance Active</span>
              <button onClick={signOut} className="text-[11px] text-rose-400 hover:text-rose-300 transition-colors flex items-center gap-1 cursor-pointer">
                <LogOut className="w-2.5 h-2.5" /> Logout
              </button>
            </div>
          </div>
        </aside>

        {/* MAIN CONTENT */}
        <main className="flex-1 bg-nt-bg p-8 pt-16 md:pt-8 overflow-y-auto space-y-6 flex flex-col justify-between max-w-7xl mx-auto">
          <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-nt-border pb-5 gap-4 select-none">
            <div className="text-left">
              <div className="flex items-center gap-2">
                <Brain className="w-4.5 h-4.5 text-[#8b5cf6]" />
                <h1 className="text-xl font-black font-display text-white tracking-tight">Quanticle AI Research Console</h1>
              </div>
              <p className="text-[14px] text-nt-text-muted mt-0.5">
                Analytical Node: <span className="text-white font-mono font-bold">Main Server</span> · Active Database: <span className="text-[#a3e635] font-mono font-bold">PubMed & SantaLucia Core</span>
                {isOffline && (
                  <span className="ml-3 inline-flex items-center gap-1 px-2 py-0.5 bg-rose-500/10 border border-rose-500/30 text-rose-400 text-[12px] font-mono font-bold tracking-wider">
                    Offline — Limited functionality
                  </span>
                )}
              </p>
            </div>
            <div className="flex items-center flex-wrap gap-3">
              <button onClick={() => setCommandPaletteOpen(true)} className="px-3 py-1.5 border border-nt-border hover:border-nt-primary hover:text-nt-primary text-[#8b5cf6] transition-all flex items-center gap-1.5 text-sm font-mono font-bold cursor-pointer">
                <Search className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Search</span> <kbd className="px-1 py-0.5 bg-[#322154] rounded text-[11px]">⌘K</kbd>
              </button>

              <div className="relative">
                <button
                  onClick={() => setSettingsOpen(o => !o)}
                  className={`px-3 py-1.5 border transition-all flex items-center gap-1.5 text-sm font-mono font-bold cursor-pointer ${settingsOpen ? "bg-nt-primary/10 border-nt-primary text-nt-primary" : "border-nt-border hover:border-nt-primary text-[#8b5cf6] hover:text-white"}`}
                >
                  <Settings className="w-3.5 h-3.5" /> Settings {settingsOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                </button>

                {settingsOpen && (
                  <>
                    {/* Click-outside-to-close backdrop */}
                    <div className="fixed inset-0 z-40" onClick={() => setSettingsOpen(false)} />
                    <div className="absolute right-0 top-full mt-2 w-72 z-50 bg-nt-surface border border-nt-border shadow-xl p-3 space-y-3">
                      <button
                        onClick={toggleDataLightMode}
                        className={`w-full px-3 py-2 border transition-all flex items-center justify-between gap-1.5 text-sm font-mono font-bold cursor-pointer ${
                          dataLightMode
                            ? "bg-amber-500/10 border-amber-500/30 text-amber-400"
                            : "border-nt-border hover:border-nt-primary text-[#8b5cf6] hover:text-white"
                        }`}
                        title={dataLightMode ? "Disable data-light mode" : "Enable data-light mode (reduce animations)"}
                      >
                        <span className="flex items-center gap-1.5"><Zap className="w-3.5 h-3.5" />Data-Light Mode</span>
                        <span>{dataLightMode ? "ON" : "OFF"}</span>
                      </button>

                      <div className="flex items-center justify-between gap-1.5 border border-nt-border px-2 py-2 bg-nt-bg">
                        <span className="text-[13px] text-nt-text-muted font-mono font-bold">Reading Level:</span>
                        <select value={profile.reading_level || "high_school"} onChange={(e) => handleSetReadingLevel(e.target.value as any)} className="bg-transparent text-sm text-white border-none focus:outline-none font-mono font-bold cursor-pointer">
                          <option value="high_school" className="bg-nt-bg text-white">High School</option>
                          <option value="undergraduate" className="bg-nt-bg text-white">Undergraduate</option>
                          <option value="graduate" className="bg-nt-bg text-white">Graduate</option>
                        </select>
                      </div>

                      <button onClick={handleToggleGuidedMode} className={`w-full px-3 py-2 border transition-all flex items-center justify-between gap-1.5 text-sm font-mono font-bold cursor-pointer ${guidedMode ? "bg-nt-primary/10 border-nt-primary text-nt-primary" : "border-nt-border hover:border-[#a3e635] text-[#8b5cf6] hover:text-white"}`}>
                        <span className="flex items-center gap-1.5"><Compass className="w-3.5 h-3.5" />Guided Mentor</span>
                        <span>{guidedMode ? "ON" : "OFF"}</span>
                      </button>

                      <button onClick={handleToggleTheme} className="w-full px-3 py-2 border border-nt-border hover:border-nt-primary hover:text-nt-primary text-[#8b5cf6] transition-all flex items-center justify-between gap-1.5 text-sm font-mono font-bold cursor-pointer">
                        <span className="flex items-center gap-1.5">{themeMode === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}Style Glass</span>
                        <span>{themeMode === "dark" ? "DARK" : "LIGHT"}</span>
                      </button>

                      <form onSubmit={handleRedeemLicense} className="flex gap-1.5 pt-1 border-t border-nt-border">
                        <input type="text" placeholder="Redeem License Key..." value={licenseKey} onChange={(e) => setLicenseKey(e.target.value)} className="flex-1 min-w-0 bg-nt-bg border border-nt-border text-[13px] text-white py-1.5 px-3.5 font-mono focus:border-nt-primary focus:outline-none" />
                        <button type="submit" className="px-3.5 py-1.5 bg-nt-primary text-[#0a080f] font-black text-[13px] tracking-wide hover:bg-nt-primary/90 transition-all cursor-pointer flex-shrink-0">Activate</button>
                      </form>
                    </div>
                  </>
                )}
              </div>
            </div>
          </header>

          {redeemStatus && (
            <div className="w-full text-[13px] bg-[#322154] py-2 px-3.5 border border-[#322154] font-mono text-nt-primary text-left">
              System telemetry update: {redeemStatus}
            </div>
          )}

          <div id="tab-viewport" className="min-h-[500px]">
            {activeTab === "home" && <DashboardHome projects={projects} papers={papers} protocolsCount={profile.tier === "private" ? 2 : profile.tier === "personal" ? 8 : 15} onSelectTab={setActiveTab} recentLogs={logs} />}
            {activeTab === "research_questions" && <ResearchQuestionGenerator />}
            {activeTab === "literature_review" && <LiteratureReview />}
            {activeTab === "systematic" && <SystematicAssistant guidedMode={guidedMode} />}
            {activeTab === "simulation" && <SimulationModels guidedMode={guidedMode} />}
            {activeTab === "meta" && <MetaAnalysis guidedMode={guidedMode} papers={papers} />}
            {activeTab === "protocols" && <ProtocolGenerator profile={profile} onPaywallTrigger={() => setPaywallOpen(true)} guidedMode={guidedMode} papers={papers} />}
            {activeTab === "papers" && <PaperManagement profile={profile} papers={papers} onPapersUpdate={setPapers} onProfileUpdate={setProfile} onPaywallTrigger={() => setPaywallOpen(true)} />}
            {activeTab === "projects" && <ProjectLogger profile={profile} projects={projects} logs={logs} onProjectsUpdate={setProjects} onLogsUpdate={setLogs} onPaywallTrigger={() => setPaywallOpen(true)} />}
            {activeTab === "data" && <DataHub />}
            {activeTab === "synthesis" && <SynthesisEngine papers={papers} onSelectTab={(tab: string) => setActiveTab(tab as any)} />}
            {activeTab === "hypothesis" && <HypothesisTracker onSelectTab={(tab: string) => setActiveTab(tab as any)} />}
            {activeTab === "experimental_design" && <ExperimentalDesign profile={profile} onPaywallTrigger={() => setPaywallOpen(true)} />}
            {activeTab === "troubleshooting" && <TroubleshootingMaterials />}
            {activeTab === "sequence_editor" && <SequenceEditor />}
            {activeTab === "admin" && <AdminConsole />}
            {activeTab === "timeline" && <ResearchTimeline projects={projects} activeTab={activeTab} onSelectTab={setActiveTab} profile={profile} />}
            {activeTab === "writing_assistant" && <WritingAssistant profile={profile} projects={projects} papers={papers} onPaywallTrigger={() => setPaywallOpen(true)} />}
            {activeTab === "protocol_calculator" && <ProtocolCalculator />}
            {activeTab === "inventory" && <Inventory />}
            {activeTab === "manuscript" && <ManuscriptGenerator accessToken={accessToken} activeProjectId={activeProject?.id} />}
            {activeTab === "export" && <ExportCenter />}
            {activeTab === "review" && <PaperReview />}
          </div>
        </main>

        {showOnboarding && !showOnboardingQuiz && <OnboardingGuide onComplete={(steps) => setRoadmap(steps)} onClose={() => setShowOnboarding(false)} />}
      </div>

      {isLoggedIn && <HelixMascot activeTab={activeTab} />}
      {isLoggedIn && <ThemeLab />}

      <CommandPalette
        isOpen={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        onNavigate={(tab, itemId) => {
          setActiveTab(tab as any);
          // If itemId is provided, we could navigate to that specific item
          // For now, just navigate to the tab
        }}
      />

      <PaywallModal
        isOpen={paywallOpen}
        onClose={() => setPaywallOpen(false)}
        onUpgradeSuccess={(upgradedTier) => {
          setProfile(prev => ({ ...prev, tier: upgradedTier }));
          setRedeemStatus(`License updated successfully! Quanticle ${upgradedTier} Premium Suite activated.`);
          setTimeout(() => setRedeemStatus(null), 6000);
        }}
      />
    </div>
  );
}
