import React, { useState, useEffect, useRef } from "react";
import { 
  Sparkles, Layers, Activity, TrendingUp, ListPlus, BookOpen, 
  FolderGit, Database, Lock, Key, Check, CheckSquare, 
  HelpCircle, Send, X, Flame, ExternalLink, RefreshCw, BarChart2, ShieldCheck, Milestone,
  Brain, FlaskConical, Wrench, Home, Moon, Sun, Anchor, Compass, Dna, Cpu, LogOut, Search,
  ChevronDown, ChevronRight, Calculator, TestTube, FileText, ScrollText, Scan, Lightbulb,
  Trophy, BookMarked, Target, Archive, Zap
} from "lucide-react";

import { fetchWithErrorHandling } from "./utils/fetchWithErrorHandling";
import { apiFetch } from "./lib/apiFetch";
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
import XPToast from "./components/XPToast";
import Onboarding from "./components/Onboarding";
import CommandPalette from "./components/CommandPalette";

import PaperReview from "./components/PaperReview";
import AchievementWall from "./components/AchievementWall";
import HypothesisTracker from "./components/HypothesisTracker";
import ExportCenter from "./components/ExportCenter";
import ResearchQuestionGenerator from "./components/ResearchQuestionGenerator";
export default function App() {
  const { session, accessToken, loading: authLoading, signOut } = useAuth();
  const isLoggedIn = !!session;

  const [showLogin, setShowLogin] = useState(false);
  const [activeTab, setActiveTab] = useState<"home" | "literature_review" | "systematic" | "simulation" | "meta" | "protocols" | "papers" | "projects" | "data" | "synthesis" | "hypothesis" | "experimental_design" | "troubleshooting" | "sequence_editor" | "admin" | "timeline" | "writing_assistant" | "protocol_calculator" | "inventory" | "manuscript" | "review" | "achievements" | "export" | "research_questions">("home");
  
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
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);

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

  // XP Toast state
  const [xpToast, setXpToast] = useState<{xpGained: number; newLevel: number; leveledUp: boolean; streakDays: number; streakBroken: boolean} | null>(null);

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
  const [phaseCollapsed, setPhaseCollapsed] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem("quanticle_sidebar_phases");
      return saved ? JSON.parse(saved) : { phase1: false, phase2: false, phase3: false, phase4: false };
    } catch {
      return { phase1: false, phase2: false, phase3: false, phase4: false };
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

  // Global XP event listener
  useEffect(() => {
    const handler = async (e: Event) => {
      const { action } = (e as CustomEvent).detail;
      try {
        const resp = await apiFetch('/api/xp/award', {
          method: 'POST',
          body: JSON.stringify({ action }),
        }, accessToken);
        if (resp.ok) {
          const data = await resp.json();
          setXpToast({
            xpGained: data.xp_gained,
            newLevel: data.new_level,
            leveledUp: data.leveled_up,
            streakDays: data.streak_days,
            streakBroken: data.streak_broken,
          });
          setProfile(prev => ({ ...prev, xp: data.new_total, level: data.new_level, streak_days: data.streak_days }));
          setTimeout(() => setXpToast(null), 3000);
        }
      } catch { /* silently ignore XP errors */ }
    };
    window.addEventListener('quanticle-xp', handler);
    return () => window.removeEventListener('quanticle-xp', handler);
  }, [accessToken]);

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
        setRedeemStatus(`Success: Active ${data?.profile?.tier?.toUpperCase() ?? 'UPGRADED'} Account!`);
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
                <span className="p-1 px-2.5 font-black text-xs text-slate-950 bg-nt-primary border border-nt-primary/45 font-mono tracking-tight uppercase">Q</span>
                <span className="text-xl font-bold tracking-tight text-white font-display">Quanticle</span>
              </div>
              <nav className="hidden md:flex items-center gap-8 text-xs font-mono font-bold uppercase tracking-wider text-nt-text-sec">
                <a href="#features" className="hover:text-nt-primary transition-colors">Features</a>
                <a href="#pricing" className="hover:text-nt-primary transition-colors">Pricing Plans</a>
                <a href="#waitlist-row" className="hover:text-nt-primary transition-colors">Join Us</a>
              </nav>
              <div className="flex items-center gap-3.5">
                <button onClick={handleToggleTheme} className="p-1.5 border border-nt-border hover:border-nt-primary text-nt-text-sec hover:text-nt-primary transition-all cursor-pointer" title="Toggle Theme">
                  {themeMode === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </button>
                <button onClick={() => setShowLogin(true)} className="px-4.5 py-2 text-xs font-mono font-bold uppercase text-slate-950 bg-nt-primary border border-nt-primary hover:bg-nt-primary/80 transition-all cursor-pointer flex items-center gap-2">
                  Open Workspace <Compass className="w-3.5 h-3.5 text-slate-950" />
                </button>
              </div>
            </header>

            {/* Hero */}
            <section className="px-6 pt-24 pb-16 text-center max-w-5xl mx-auto space-y-8 flex-1 flex flex-col justify-center relative min-h-[500px]">
              <BioluminescentParticles />
              <div className="space-y-4 relative z-10 max-w-3xl mx-auto">
                <span className="inline-flex py-1 px-3 border border-nt-brass/40 bg-nt-brass/5 text-[#C8963E] text-[9px] font-black uppercase tracking-widest font-mono">⚓ Created for student researchers and curious minds</span>
                <h1 className="text-4xl md:text-6xl font-black text-white tracking-tighter leading-none font-display uppercase">Your AI Assistant for Student Science & Research</h1>
                <p className="text-nt-text-sec text-xs sm:text-sm leading-relaxed max-w-2xl mx-auto">We make it easy to design experiments, read scientific papers, and run simulations. Perfect for high school and undergraduate students who want to do real science but don't know where to start.</p>
              </div>
              <div className="pt-4 flex flex-wrap justify-center gap-4 relative z-10 select-none">
                <a href="#waitlist-row" className="px-6 py-3 bg-nt-primary text-slate-950 text-xs font-black font-mono uppercase tracking-wider hover:bg-nt-primary/80 transition-all">Sign Up for Free</a>
                <button onClick={() => setShowLogin(true)} className="px-6 py-3 bg-transparent border border-nt-border hover:border-nt-primary text-white text-xs font-bold font-mono uppercase tracking-wider transition-all cursor-pointer">Open Free Workspace</button>
              </div>
              <div className="pt-12 border-t border-nt-border/60 max-w-2xl mx-auto relative z-10">
                <div className="text-[9px] uppercase font-bold text-nt-text-muted tracking-widest font-mono">USED BY STUDENTS FROM</div>
                <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 mt-3 text-xs text-[#C8963E] font-bold font-mono tracking-wide">
                  <span>⚓ BROAD INSTITUTE FELLOWS</span><span className="text-nt-border">•</span>
                  <span>NSRI PARTNERSHIP</span><span className="text-nt-border">•</span>
                  <span>YRI SCHOLARS GUILD</span><span className="text-nt-border">•</span>
                  <span>HEIDELBERG MICRO-BIOTICS</span>
                </div>
              </div>
            </section>

            {/* Features */}
            <section id="features" className="bg-nt-surface border-t border-b border-nt-border py-20 px-6">
              <div className="max-w-7xl mx-auto space-y-14">
                <div className="text-center space-y-2 select-none">
                  <span className="text-[10px] uppercase font-extrabold tracking-widest text-[#C8963E] block font-mono">Features</span>
                  <h2 className="text-2xl font-bold tracking-tight text-white uppercase font-display">All-in-One Science Toolbox</h2>
                  <p className="text-nt-text-sec text-xs max-w-lg mx-auto leading-relaxed">Everything you need to find a research question, design your study, test your ideas with simulators, and write it all up.</p>
                </div>
                <div id="module-1-grid" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 text-left">
                  {[
                    { icon: <Layers className="w-5 h-5" />, color: "#00C2A8", title: "Explore Literature", desc: "Search, sort, and save papers", items: ["Find gaps in current research", "Build easy-to-use search strings", "Map out your papers checklist", "Auto-summarize academic studies"] },
                    { icon: <Activity className="w-5 h-5" />, color: "#4A9EBF", title: "Run Simulations", desc: "Test your ideas with virtual models", items: ["Model enzyme speeds", "Simulate how diseases spread", "Calculate how many tests you need", "Interactive sliders & graphs"] },
                    { icon: <TrendingUp className="w-5 h-5" />, color: "#C8963E", title: "Combine Results", desc: "Group multiple studies together", items: ["Auto-calculate overall trends", "Beautiful study comparison charts", "Check for publication bias", "Clear, simple explanations"] },
                    { icon: <ListPlus className="w-5 h-5" />, color: "#00C2A8", title: "Step-by-Step Protocols", desc: "Get clear instructions for lab tests", items: ["Easy volume calculators", 'Clear "Explain Why" sections', "DNA and protein copying plans", "Print or download guides"] },
                  ].map((card, i) => (
                    <div key={i} onMouseMove={handleCardMouseMove} className="glow-card scroll-reveal-card p-6 flex flex-col justify-between space-y-5">
                      <div className="space-y-4">
                        <div className="inline-flex p-2" style={{ backgroundColor: `${card.color}10`, color: card.color }}>{card.icon}</div>
                        <div className="space-y-1">
                          <h3 className="text-xs uppercase font-extrabold tracking-wider text-white font-mono">{card.title}</h3>
                          <p className="text-[10px] text-nt-text-muted">{card.desc}</p>
                        </div>
                        <ul className="space-y-1.5 text-[11px] text-nt-text-sec font-mono">
                          {card.items.map((item, j) => (
                            <li key={j} className="flex items-center gap-2"><span style={{ color: card.color }}>⚓</span> {item}</li>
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
                <span className="text-[10px] uppercase font-extrabold tracking-widest text-[#C8963E] block font-mono">Module 02</span>
                <h2 className="text-2xl font-bold tracking-tight text-white uppercase font-display">Data Assembly & Analysis Hub</h2>
                <p className="text-nt-text-sec text-xs max-w-md mx-auto leading-relaxed">Log observations, catalog research papers, parse spreadsheets, and write clean project reports.</p>
              </div>
              <div id="module-2-grid" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 text-left">
                {["Research Logging", "Paper Cataloging", "File Organizer", "Easy Filtering", "Data Visualization", "AI-Powered Synthesis"].map((title, i) => (
                  <div key={i} className="bg-nt-surface border border-nt-border p-5 space-y-2 hover:border-[#4A9EBF]/30 transition-all select-none">
                    <h3 className="text-[11px] font-bold text-[#4A9EBF] uppercase tracking-widest font-mono">{title}</h3>
                    <p className="text-[11px] text-nt-text-sec leading-relaxed">Powerful tools to manage your research data efficiently.</p>
                  </div>
                ))}
              </div>
              <div className="p-7 bg-[#071420] border-l-4 border-2 border-l-[#C8963E] border-nt-border max-w-3xl mx-auto py-5 relative select-none">
                <span className="text-white font-bold block text-sm leading-snug font-display uppercase tracking-tight text-center">"Our platform gets smarter as you log findings, helping you design even better follow-up tests."</span>
              </div>
            </section>

            {/* Pricing */}
            <section id="pricing" className="bg-nt-surface border-t border-nt-border py-20 px-6">
              <div className="max-w-7xl mx-auto space-y-12">
                <div className="text-center space-y-2 select-none">
                  <span className="text-[10px] uppercase font-extrabold tracking-widest text-[#C8963E] block font-mono">Pricing Plans</span>
                  <h2 className="text-2xl font-bold tracking-tight text-white uppercase font-display">Affordable Plans for Students</h2>
                  <p className="text-nt-text-sec text-xs max-w-sm mx-auto leading-relaxed">Select a plan that fits your goals.</p>
                </div>
                <div id="pricing-matrix-cabins" className="grid grid-cols-1 lg:grid-cols-4 border-2 border-[#1A3347] divide-y lg:divide-y-0 lg:divide-x divide-[#1A3347] bg-[#020B12] text-left">
                  {[
                    { name: "Private", price: "$0", tag: "FREE FOR INDIVIDUAL STUDENTS", color: "#7BA3B8", features: ["1 Active Research Project", "3 Saved Papers Limit", "Standard PCR guides", "Basic Simulators"], featured: false },
                    { name: "Personal", price: "$10", tag: "FOR ACTIVE STUDENTS & ADVISORS", color: "#00C2A8", features: ["5 Active Projects", "25 Saved Research Papers", '"Explain Why" AI Guides', "Complete Data Charts"], featured: true },
                    { name: "Pod", price: "$30", tag: "FOR SMALL LAB TEAMS", color: "#7BA3B8", features: ["15 Shared Team Projects", "Unlimited Saved Papers", "Full-Text PDF Reader", "24/7 Priority AI Help"], featured: false },
                    { name: "Professional", price: "$100", tag: "FOR SCHOOLS & INSTITUTIONS", color: "#7BA3B8", features: ["Unlimited Projects", "Multi-School Accounts", "Direct API Integration", "Teacher/Advisor Portals"], featured: false },
                  ].map((plan, i) => (
                    <div key={i} className={`p-6 space-y-6 flex flex-col justify-between ${plan.featured ? 'bg-[#0C1F30]/30 relative' : ''} hover:bg-[#071420]/35 transition-colors`}>
                      {plan.featured && <div className="absolute top-0 right-0 bg-[#00C2A8] text-[#020B12] px-3 py-1 text-[8px] font-black uppercase font-mono tracking-wider">RECOMMENDED PLAN</div>}
                      <div className="space-y-4">
                        <div>
                          <h4 className={`font-bold text-[10px] uppercase font-mono tracking-widest`} style={{ color: plan.color }}>{plan.name}</h4>
                          <div className="text-2xl font-bold font-display text-white mt-1">{plan.price}</div>
                          <span className="text-[10px] text-nt-text-muted block font-mono">{plan.tag}</span>
                        </div>
                        <ul className="text-[11px] text-nt-text-sec space-y-2 font-mono">
                          {plan.features.map((f, j) => (
                            <li key={j} className="flex items-center gap-2"><span className={plan.featured ? 'text-[#00C2A8]' : ''}>✔</span> {f}</li>
                          ))}
                        </ul>
                      </div>
                      <button onClick={() => setShowLogin(true)} className={`w-full py-2 text-xs font-bold font-mono uppercase tracking-wider transition-all cursor-pointer ${
                        plan.featured ? 'bg-[#00C2A8] text-slate-950 hover:bg-[#00C2A8]/85' : 'bg-transparent border border-[#1A3347] text-white hover:border-[#00C2A8]'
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
                <span className="text-[9px] text-nt-primary font-bold font-mono uppercase tracking-widest">STAY UPDATED</span>
                <h3 className="text-lg font-bold font-display uppercase tracking-tight text-white">Join Our Launch List</h3>
                <p className="text-xs text-nt-text-sec max-w-sm mx-auto">Get notified immediately when we add new features, guides, and simulators.</p>
              </div>
              <form onSubmit={handleWaitlistSubmit} className="max-w-md mx-auto flex gap-2">
                <input type="email" required value={waitlistEmail} onChange={(e) => setWaitlistEmail(e.target.value)} placeholder="Enter your email address..." className="flex-1 bg-nt-surface border border-nt-border px-4 py-2.5 text-xs text-white placeholder-nt-text-muted focus:border-nt-primary focus:outline-none font-mono" />
                <button type="submit" disabled={submittingWaitlist} className="px-6 py-2.5 bg-nt-primary text-slate-950 font-black text-xs font-mono uppercase tracking-wider hover:bg-nt-primary/90 cursor-pointer disabled:opacity-40">{submittingWaitlist ? "Sending..." : "Subscribe"}</button>
              </form>
              {waitlistError && <div className="p-3 bg-rose-950/40 border border-rose-500/30 max-w-md mx-auto text-[11px] font-mono text-rose-300">⚠ {waitlistError}</div>}
              {waitlistSuccess && <div className="p-3 bg-nt-surface border border-nt-primary max-w-md mx-auto text-[11px] font-mono text-nt-primary">✔ Subscribed! We will keep you updated.</div>}
              <div className="pt-8 border-t border-nt-border max-w-md mx-auto text-center text-[10px] text-nt-text-muted font-mono uppercase tracking-wide">
                <span>DESIGNED FOR HIGH SCHOOL & UNDERGRADUATE RESEARCHERS</span>
              </div>
            </section>

            {/* Footer */}
            <footer className="border-t border-nt-border bg-nt-surface py-8 px-6 text-center select-none font-mono text-[10px] text-[#3D6478]">
              <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
                <div className="flex items-center gap-1.5 font-sans font-bold text-white text-xs">
                  <Anchor className="w-4 h-4 text-nt-primary" /> QUANTICLE INC.
                </div>
                <div className="flex gap-6">
                  <a href="#features" className="hover:text-white transition-colors">FEATURES</a>
                  <a href="#pricing" className="hover:text-white transition-colors">PLANS</a>
                  <a href="#waitlist-row" className="hover:text-white transition-colors">SUBSCRIBE</a>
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
    return <Onboarding profile={profile} onComplete={handleOnboardingComplete} />;
  }


  const togglePhase = (phase: string) => {
    setPhaseCollapsed(prev => {
      const next = { ...prev, [phase]: !prev[phase] };
      localStorage.setItem("quanticle_sidebar_phases", JSON.stringify(next));
      return next;
    });
  };

  return (
    <div className="min-h-screen bg-nt-bg font-sans text-nt-text flex flex-col antialiased selection:bg-nt-primary/20 transition-colors duration-300">
      <div id="dashboard-wrapper" className="flex-1 flex min-h-screen">
        {/* Mobile top bar */}
        <div className="md:hidden fixed top-0 left-0 right-0 h-12 z-50 bg-[#020B12] border-b border-[#1A3347] flex items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <span className="p-1 px-2 font-black text-[10px] text-slate-950 bg-[#00C2A8] font-mono tracking-tight uppercase">Q</span>
            <span className="text-sm font-bold tracking-tight text-white font-display uppercase">Quanticle</span>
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
                <span className="p-1 px-2 font-black text-[10px] text-slate-950 bg-nt-primary font-mono tracking-tight uppercase">Q</span>
                <span className="text-sm font-bold tracking-tight text-white font-display uppercase">Quanticle</span>
              </div>
              <button onClick={() => signOut()} className="text-[9px] border border-nt-border px-1.5 py-0.5 hover:border-rose-500 hover:text-rose-400 uppercase tracking-tight font-mono cursor-pointer flex items-center gap-1">
                <LogOut className="w-3 h-3" /> Sign Out
              </button>
            </div>
            <div className="bg-nt-bg p-2 flex items-center justify-between border border-nt-border">
              <div className="flex items-center gap-2">
                <div className="w-5 h-5 bg-[#C8963E]/20 border border-[#C8963E] text-[#C8963E] flex items-center justify-center text-[10px] font-bold">A</div>
                <div className="text-left">
                  <p className="text-[10px] font-black leading-none text-white max-w-[100px] truncate">{profile?.full_name ?? 'Dev User'}</p>
                  <span className="text-[8px] text-[#7BA3B8] font-mono leading-none uppercase">{profile?.tier ?? 'free'} license</span>
                </div>
              </div>
              <div className="w-2 h-2 rounded-full bg-nt-primary animate-ping" />
            </div>
          </div>
          
          {/* Gamification sidebar XP bar — always shown */}
          <div className="px-3 py-3 mb-1 border-b border-[#2a3050]">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-orange-400 text-base">🔥</span>
                  <span className="text-white font-bold text-sm">{profile.streak_days || 0}</span>
                  <span className="text-gray-500 text-xs">day streak</span>
                </div>
                <div className="bg-[#00C2A8]/20 border border-[#00C2A8]/40 rounded-full px-2.5 py-0.5">
                  <span className="text-[#00C2A8] text-xs font-bold">Lv {profile.level || 1}</span>
                </div>
              </div>
              {(() => {
                const lv = profile.level || 1;
                const calcLvXp = (l: number) => Math.pow(Math.max(0, l - 1), 2) * 100;
                const curLvXp = calcLvXp(lv);
                const nextLvXp = calcLvXp(lv + 1);
                const xp = profile.xp ?? 0;
                const pct = nextLvXp > curLvXp ? Math.min(100, ((xp - curLvXp) / (nextLvXp - curLvXp)) * 100) : 100;
                return (
                  <>
                    <div className="w-full h-1.5 bg-[#2a3050] rounded-full overflow-hidden">
                      <div className="h-full bg-gradient-to-r from-[#00C2A8] to-teal-300 rounded-full transition-all duration-700"
                           style={{ width: `${pct}%` }} />
                    </div>
                    <p className="text-[10px] text-gray-500 mt-0.5 text-right">{profile.xp || 0} XP</p>
                  </>
                );
              })()}
            </div>
          <nav className="flex-1 p-2 space-y-0.5 overflow-y-auto scrollbar-none text-left" aria-label="Research tool navigation">
            {/* Home & Timeline — always visible */}
            <button onClick={() => setActiveTab("home")} aria-current={activeTab === "home" ? "page" : undefined} className={`w-full flex items-center gap-3 px-3 py-2 text-xs font-bold uppercase transition-all duration-300 sweep-nav-item border-l-2 cursor-pointer ${activeTab === "home" ? "bg-nt-bg border-l-nt-primary text-nt-primary" : "border-l-transparent text-nt-text-sec hover:text-white"}`}>
              <Home className="w-4 h-4 flex-shrink-0" aria-hidden="true" /><span className="font-mono text-[10px] tracking-wider uppercase">Workspace Home</span>
            </button>
            <button onClick={() => setActiveTab("timeline")} aria-current={activeTab === "timeline" ? "page" : undefined} className={`w-full flex items-center gap-3 px-3 py-2 text-xs font-bold uppercase transition-all duration-300 sweep-nav-item border-l-2 cursor-pointer ${activeTab === "timeline" ? "bg-nt-bg border-l-nt-primary text-nt-primary" : "border-l-transparent text-nt-text-sec hover:text-white"}`}>
              <Milestone className="w-4 h-4 flex-shrink-0 text-teal-400" aria-hidden="true" /><span className="font-mono text-[10px] tracking-wider uppercase text-teal-400">My Timeline</span>
            </button>

            {/* PHASE 1 — DISCOVER */}
            <div className="pt-3 pb-0.5">
              <button onClick={() => togglePhase('phase1')} className="w-full flex items-center justify-between px-3 py-1 text-[9px] font-mono font-bold uppercase tracking-widest text-[#3D6478] hover:text-[#00C2A8] transition-colors cursor-pointer border-l-2 border-transparent hover:border-l-[#00C2A8]">
                <span className="flex items-center gap-1.5">
                  <Scan className="w-3 h-3" />
                  PHASE 1 — DISCOVER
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
                  <button key={item.tab} onClick={() => setActiveTab(item.tab as any)} aria-current={activeTab === item.tab ? "page" : undefined} className={`w-full flex items-center gap-3 px-3 py-1.5 text-xs font-bold uppercase transition-all duration-300 sweep-nav-item border-l-2 cursor-pointer ${item.hoverBg} ${activeTab === item.tab ? "bg-nt-bg border-l-nt-primary text-nt-primary" : "border-l-transparent text-nt-text-sec hover:text-white"}`}>
                    {item.icon}<span className="font-mono text-[10px] tracking-wider uppercase">{item.label}</span>
                  </button>
                ))}
              </div>
            )}

            {/* PHASE 2 — DESIGN */}
            <div className="pt-3 pb-0.5">
              <button onClick={() => togglePhase('phase2')} className="w-full flex items-center justify-between px-3 py-1 text-[9px] font-mono font-bold uppercase tracking-widest text-[#3D6478] hover:text-[#C8963E] transition-colors cursor-pointer border-l-2 border-transparent hover:border-l-[#C8963E]">
                <span className="flex items-center gap-1.5">
                  <TestTube className="w-3 h-3" />
                  PHASE 2 — DESIGN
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
                  <button key={item.tab} onClick={() => setActiveTab(item.tab as any)} aria-current={activeTab === item.tab ? "page" : undefined} className={`w-full flex items-center gap-3 px-3 py-1.5 text-xs font-bold uppercase transition-all duration-300 sweep-nav-item border-l-2 cursor-pointer ${item.hoverBg} ${activeTab === item.tab ? "bg-nt-bg border-l-nt-primary text-nt-primary" : "border-l-transparent text-nt-text-sec hover:text-white"}`}>
                    {item.icon}<span className="font-mono text-[10px] tracking-wider uppercase">{item.label}</span>
                  </button>
                ))}
              </div>
            )}

            {/* PHASE 3 — ANALYZE */}
            <div className="pt-3 pb-0.5">
              <button onClick={() => togglePhase('phase3')} className="w-full flex items-center justify-between px-3 py-1 text-[9px] font-mono font-bold uppercase tracking-widest text-[#3D6478] hover:text-[#4A9EBF] transition-colors cursor-pointer border-l-2 border-transparent hover:border-l-[#4A9EBF]">
                <span className="flex items-center gap-1.5">
                  <BarChart2 className="w-3 h-3" />
                  PHASE 3 — ANALYZE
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
                  { tab: "writing_assistant", icon: <Sparkles className="w-4 h-4 flex-shrink-0 text-teal-400 animate-pulse" aria-hidden="true" />, label: "Writing Assistant", hoverBg: "hover:bg-[#071a0f]/60" },
                ].map((item) => (
                  <button key={item.tab} onClick={() => setActiveTab(item.tab as any)} aria-current={activeTab === item.tab ? "page" : undefined} className={`w-full flex items-center gap-3 px-3 py-1.5 text-xs font-bold uppercase transition-all duration-300 sweep-nav-item border-l-2 cursor-pointer ${item.hoverBg} ${activeTab === item.tab ? "bg-nt-bg border-l-nt-primary text-nt-primary" : "border-l-transparent text-nt-text-sec hover:text-white"}`}>
                    {item.icon}<span className="font-mono text-[10px] tracking-wider uppercase">{item.label}</span>
                  </button>
                ))}
              </div>
            )}

            {/* SYNTHESIZE group (always visible, no collapse) */}
            <div className="pt-3 pb-0.5">
              <div className="flex items-center gap-1.5 px-3 py-1 text-[9px] font-mono font-bold uppercase tracking-widest text-[#3D6478] border-l-2 border-transparent">
                <Brain className="w-3 h-3" />
                SYNTHESIZE
              </div>
            </div>
            <div className="space-y-0.5">
              {[
                { tab: "synthesis", icon: <Lightbulb className="w-4 h-4 flex-shrink-0" aria-hidden="true" />, label: "Research Gaps", hoverBg: "hover:bg-[#071420]/80" },
                { tab: "hypothesis", icon: <Target className="w-4 h-4 flex-shrink-0" aria-hidden="true" />, label: "Hypothesis Tracker", hoverBg: "hover:bg-[#071420]/80" },
                { tab: "projects", icon: <FolderGit className="w-4 h-4 flex-shrink-0" aria-hidden="true" />, label: "Research Projects", hoverBg: "hover:bg-[#071420]/80" },
                { tab: "troubleshooting", icon: <Wrench className="w-4 h-4 flex-shrink-0" aria-hidden="true" />, label: "Troubleshooting", hoverBg: "hover:bg-[#071420]/80" },
                { tab: "manuscript", icon: <ScrollText className="w-4 h-4 flex-shrink-0" aria-hidden="true" />, label: "Draft My Paper", hoverBg: "hover:bg-[#071420]/80" },
                { tab: "admin", icon: <Cpu className="w-4 h-4 flex-shrink-0" aria-hidden="true" />, label: "Admin", hoverBg: "hover:bg-[#071420]/80" },
              ].map((item) => (
                <button key={item.tab} onClick={() => setActiveTab(item.tab as any)} role="menuitem" aria-current={activeTab === item.tab ? "page" : undefined} className={`w-full flex items-center gap-3 px-3 py-1.5 text-xs font-bold uppercase transition-all duration-300 sweep-nav-item border-l-2 cursor-pointer ${item.hoverBg} ${activeTab === item.tab ? "bg-nt-bg border-l-nt-primary text-nt-primary" : "border-l-transparent text-nt-text-sec hover:text-white"}`}>
                  {item.icon}<span className="font-mono text-[10px] tracking-wider uppercase">{item.label}</span>
                </button>
              ))}
            </div>

            {/* LEARN group */}
            <div className="pt-3 pb-0.5">
              <div className="flex items-center gap-1.5 px-3 py-1 text-[9px] font-mono font-bold uppercase tracking-widest text-[#3D6478] border-l-2 border-transparent">
                <Trophy className="w-3 h-3" />
                LEARN
              </div>
            </div>
            <div className="space-y-0.5">
              {[
                { tab: "export", icon: <Archive className="w-4 h-4 flex-shrink-0" aria-hidden="true" />, label: "Export Center", hoverBg: "hover:bg-[#1a0f2e]/60" },
                { tab: "review", icon: <BookMarked className="w-4 h-4 flex-shrink-0" aria-hidden="true" />, label: "Daily Review", hoverBg: "hover:bg-[#1a0f2e]/60" },
                { tab: "achievements", icon: <Trophy className="w-4 h-4 flex-shrink-0" aria-hidden="true" />, label: "Achievements", hoverBg: "hover:bg-[#1a0f2e]/60" },
              ].map((item) => (
                <button key={item.tab} onClick={() => setActiveTab(item.tab as any)} role="menuitem" aria-current={activeTab === item.tab ? "page" : undefined} className={`w-full flex items-center gap-3 px-3 py-1.5 text-xs font-bold uppercase transition-all duration-300 sweep-nav-item border-l-2 cursor-pointer ${item.hoverBg} ${activeTab === item.tab ? "bg-nt-bg border-l-nt-primary text-nt-primary" : "border-l-transparent text-nt-text-sec hover:text-white"}`}>
                  {item.icon}<span className="font-mono text-[10px] tracking-wider uppercase">{item.label}</span>
                </button>
              ))}
            </div>
          </nav>

          <div className="p-4 border-t border-nt-border bg-nt-bg font-mono text-[9px] text-nt-text-muted select-none text-left space-y-1.5">
            <div className="flex justify-between items-center">
              <span>LICENSE CLASSIFY:</span>
              <span className="text-[#00C2A8] font-bold">{profile.tier.toUpperCase()}</span>
            </div>
            <div className="w-full bg-[#1A3347] h-1.5">
              <div className="bg-nt-primary h-full transition-all" style={{ width: profile.tier === "private" ? "15%" : profile.tier === "personal" ? "50%" : "100%" }} />
            </div>
            <div className="flex justify-between items-center pt-1">
              <span className="block text-[8px]">ACADEMIC SANDBOX INSTANCE ACTIVE</span>
              <button onClick={signOut} className="text-[8px] text-rose-400 hover:text-rose-300 transition-colors flex items-center gap-1 cursor-pointer">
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
                <Brain className="w-4.5 h-4.5 text-[#00C2A8]" />
                <h1 className="text-lg font-black font-display text-white uppercase tracking-tight">Quanticle AI Research Console</h1>
              </div>
              <p className="text-[11px] text-nt-text-muted mt-0.5">
                Analytical Node: <span className="text-white font-mono font-bold">Main Server</span> · Active Database: <span className="text-[#C8963E] font-mono font-bold">PubMed & SantaLucia Core</span>
                {isOffline && (
                  <span className="ml-3 inline-flex items-center gap-1 px-2 py-0.5 bg-rose-500/10 border border-rose-500/30 text-rose-400 text-[9px] font-mono font-bold uppercase tracking-wider">
                    ⚠ Offline — Limited functionality
                  </span>
                )}
              </p>
            </div>
            <div className="flex items-center flex-wrap gap-3">
              <button onClick={() => setCommandPaletteOpen(true)} className="px-3 py-1.5 border border-nt-border hover:border-nt-primary hover:text-nt-primary text-[#7BA3B8] transition-all flex items-center gap-1.5 text-xs font-mono font-bold uppercase cursor-pointer">
                <Search className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Search</span> <kbd className="px-1 py-0.5 bg-[#1A3347] rounded text-[8px]">⌘K</kbd>
              </button>
              <button
                onClick={toggleDataLightMode}
                className={`px-3 py-1.5 border transition-all flex items-center gap-1.5 text-xs font-mono font-bold uppercase cursor-pointer ${
                  dataLightMode
                    ? "bg-amber-500/10 border-amber-500/30 text-amber-400"
                    : "border-nt-border hover:border-nt-primary text-[#7BA3B8] hover:text-white"
                }`}
                title={dataLightMode ? "Disable data-light mode" : "Enable data-light mode (reduce animations)"}
              >
                <Zap className="w-3.5 h-3.5" />{dataLightMode ? "Data-Light: ON" : "Data-Light: OFF"}
              </button>
              <div className="flex items-center gap-1.5 border border-nt-border px-2 py-1.5 bg-nt-surface">
                <span className="text-[10px] text-nt-text-muted font-mono uppercase font-bold">Reading Level:</span>
                <select value={profile.reading_level || "high_school"} onChange={(e) => handleSetReadingLevel(e.target.value as any)} className="bg-transparent text-xs text-white border-none focus:outline-none font-mono font-bold uppercase cursor-pointer">
                  <option value="high_school" className="bg-nt-bg text-white">High School</option>
                  <option value="undergraduate" className="bg-nt-bg text-white">Undergraduate</option>
                  <option value="graduate" className="bg-nt-bg text-white">Graduate</option>
                </select>
              </div>
              <button onClick={handleToggleGuidedMode} className={`px-3 py-1.5 border transition-all flex items-center gap-1.5 text-xs font-mono font-bold uppercase cursor-pointer ${guidedMode ? "bg-nt-primary/10 border-nt-primary text-nt-primary" : "border-nt-border hover:border-[#C8963E] text-[#7BA3B8] hover:text-white"}`}>
                <Compass className="w-3.5 h-3.5" />{guidedMode ? "Guided Mentor: ON" : "Toolbox Mode: OFF"}
              </button>
              <button onClick={handleToggleTheme} className="px-3 py-1.5 border border-nt-border hover:border-nt-primary hover:text-nt-primary text-[#7BA3B8] transition-all flex items-center gap-1.5 text-xs font-mono font-bold uppercase cursor-pointer">
                {themeMode === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />} Style Glass
              </button>
              <form onSubmit={handleRedeemLicense} className="flex gap-1.5">
                <input type="text" placeholder="Redeem License Key..." value={licenseKey} onChange={(e) => setLicenseKey(e.target.value)} className="bg-nt-surface border border-nt-border text-[10px] text-white py-1.5 px-3.5 font-mono focus:border-nt-primary focus:outline-none" />
                <button type="submit" className="px-3.5 py-1.5 bg-nt-primary text-[#020B12] font-black text-[10px] uppercase tracking-wide hover:bg-nt-primary/90 transition-all cursor-pointer">Activate Key</button>
              </form>
            </div>
          </header>

          {redeemStatus && (
            <div className="w-full text-[10px] bg-[#0C1F30] py-2 px-3.5 border border-[#1A3347] font-mono text-nt-primary text-left">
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
            {activeTab === "achievements" && <AchievementWall />}
          </div>
        </main>

        {showOnboarding && !showOnboardingQuiz && <OnboardingGuide onComplete={(steps) => setRoadmap(steps)} onClose={() => setShowOnboarding(false)} />}
      </div>

      {xpToast && <XPToast xpGained={xpToast.xpGained} newLevel={xpToast.newLevel} leveledUp={xpToast.leveledUp} streakDays={xpToast.streakDays} streakBroken={xpToast.streakBroken} />}

      {isLoggedIn && <HelixMascot activeTab={activeTab} />}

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
          setRedeemStatus(`License updated successfully! Quanticle ${upgradedTier.toUpperCase()} Premium Suite activated.`);
          setTimeout(() => setRedeemStatus(null), 6000);
        }}
      />
    </div>
  );
}
