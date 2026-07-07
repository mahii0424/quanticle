import React, { useState } from "react";
import { Compass, BookOpen, Layers, Activity, TrendingUp, CheckSquare, X, ChevronRight, HelpCircle, ArrowRight } from "lucide-react";

interface OnboardingGuideProps {
  onComplete: (roadmap: any[]) => void;
  onClose: () => void;
}

export default function OnboardingGuide({ onComplete, onClose }: OnboardingGuideProps) {
  const [step, setStep] = useState(1);
  const [discipline, setDiscipline] = useState("Biochemistry");
  const [experience, setExperience] = useState("beginner");
  const [stage, setStage] = useState("literature_search");

  const disciplines = [
    { name: "Biochemistry & Enzyme Kinetics", value: "Biochemistry", desc: "Chemical reactions, enzyme targets, protein assays" },
    { name: "Epidemiology & General Biology", value: "Epidemiology", desc: "Population health patterns, disease models, genetics" },
    { name: "Computer Science & Environmental Science", value: "CS_Environmental", desc: "Data processing, aerosol grids, sensors, simulations" }
  ];

  const experienceLevels = [
    { label: "Junior Investigator", value: "beginner", desc: "New to scientific meta-analysis or modeling parameters" },
    { label: "Fellowship Contender", value: "advanced", desc: "Experienced, aiming for ISEF, NSRI, or the YRI Fellowship" }
  ];

  const projectStages = [
    { label: "Literature Search & Framing", value: "literature_search", desc: "Formulating queries, review matrices, identifying gaps" },
    { label: "Active Experimental Trials", value: "experiments", desc: "Drafting wet-protocols, logging observations, running tests" },
    { label: "Data Synthesis & Plotting", value: "data_analysis", desc: "Effect sizes, drawing forest charts, plotting CSV trendlines" }
  ];

  const buildRoadmap = () => {
    const roadmapSteps = [];

    // Step 1 based on stage/discipline
    if (stage === "literature_search") {
      roadmapSteps.push({
        id: "step-1",
        title: "Identify Research Gaps",
        desc: "Use the Systematic Review or AI Synthesis Engine to discover novel, unaddressed literature questions in your domain.",
        tool: "systematic",
        icon: "Layers"
      });
      roadmapSteps.push({
        id: "step-2",
        title: "Extract Paper Evidence & Bias Risks",
        desc: "Add your candidate publications into the Papers module and draft structural summary matrices.",
        tool: "papers",
        icon: "BookOpen"
      });
    } else if (stage === "experiments") {
      roadmapSteps.push({
        id: "step-1",
        title: "Refine Wet-Lab Protocols",
        desc: "Generate PCR, ELISA, or enzyme assays with 'Explain Why' callouts tailored to your reagents.",
        tool: "protocols",
        icon: "ListPlus"
      });
      roadmapSteps.push({
        id: "step-2",
        title: "Simulate Kinetic or Population Controls",
        desc: "Iterate model parameters in the Simulation Center to forecast experimental curves.",
        tool: "simulation",
        icon: "Activity"
      });
    } else {
      roadmapSteps.push({
        id: "step-1",
        title: "Import Your CSV Laboratory Data",
        desc: "Bypass manual table plotting. Load spreadsheet columns directly inside the Data Hub.",
        tool: "data",
        icon: "Database"
      });
      roadmapSteps.push({
        id: "step-2",
        title: "Run Biostatistical Forest Calculations",
        desc: "Pool trial studies and write a comprehensive analysis paragraph in our Meta-Analysis helper.",
        tool: "meta",
        icon: "TrendingUp"
      });
    }

    // Step 3 based on discipline
    if (discipline === "Biochemistry") {
      roadmapSteps.push({
        id: "step-3",
        title: "Optimize Enzyme Michaelis-Menten Curves",
        desc: "Run MM substrate parameters to calculate maximum velocity and inhibit constants.",
        tool: "simulation",
        icon: "Activity"
      });
    } else if (discipline === "Epidemiology") {
      roadmapSteps.push({
        id: "step-3",
        title: "Track Pathogen SIR Dynamics",
        desc: "Forecast active spread margins versus HVAC filtering or HEPA protection.",
        tool: "simulation",
        icon: "Activity"
      });
    } else {
      roadmapSteps.push({
        id: "step-3",
        title: "Troubleshoot Reagent Errors",
        desc: "Consult the Troubleshooting Lab for specific assay deviations or PCR gel failures.",
        tool: "troubleshooting",
        icon: "Wrench"
      });
    }

    // Wrap up: Final Paper Checklist
    roadmapSteps.push({
      id: "step-4",
      title: "Synthesize Publication Draft",
      desc: "Assemble all methodology blocks, forest datasets, and experimental designs into a single PDF / LaTeX outline.",
      tool: "projects",
      icon: "FolderGit"
    });

    localStorage.setItem("quanticle_roadmap", JSON.stringify(roadmapSteps));
    localStorage.setItem("quanticle_onboarding_completed", "true");
    onComplete(roadmapSteps);
    onClose();
  };

  const nextStep = () => {
    if (step < 3) {
      setStep(step + 1);
    } else {
      buildRoadmap();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-slate-950/80 backdrop-blur-md animate-fade-in font-sans">
      
      {/* Container */}
      <div className="w-full max-w-lg bg-[#1f1634] border-2 border-[#322154] text-[#c4b5fd] p-7 space-y-6 relative flex flex-col justify-between shadow-2xl">
        
        {/* Decorative corner brackets or pings */}
        <div className="absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-[#8b5cf6]" />
        <div className="absolute top-0 right-0 w-3 h-3 border-t-2 border-r-2 border-[#8b5cf6]" />
        <div className="absolute bottom-0 left-0 w-3 h-3 border-b-2 border-l-2 border-[#8b5cf6]" />
        <div className="absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 border-[#8b5cf6]" />

        {/* Header indicator */}
        <div className="flex items-center justify-between border-b border-[#322154] pb-3">
          <div className="flex items-center gap-2">
            <Compass className="w-5 h-5 text-[#8b5cf6] animate-spin-slow" />
            <span className="text-[13px] font-black tracking-widest font-mono text-[#8b5cf6]">
              Nautilus Onboarding · Step {step} of 3
            </span>
          </div>
          <button 
            type="button" 
            onClick={onClose}
            className="text-[#8b5cf6] hover:text-[#8b5cf6] p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Question content */}
        <div className="space-y-4">
          
          {step === 1 && (
            <div className="space-y-4 animate-fade-in text-left">
              <h3 className="text-base font-bold font-display tracking-tight text-[#c4b5fd]">
                What scientific discipline defines your active investigation?
              </h3>
              <p className="text-sm text-[#8b5cf6] leading-relaxed">
                This configures the pre-settings inside the simulation dials and the context loaded by the AI Research Mentor.
              </p>
              
              <div className="space-y-3.5 pt-2">
                {disciplines.map((d) => (
                  <button
                    key={d.value}
                    onClick={() => setDiscipline(d.value)}
                    className={`w-full text-left p-3.5 border transition-all cursor-pointer block ${
                      discipline === d.value
                        ? "bg-[#8b5cf6]/10 border-[#8b5cf6] text-white"
                        : "bg-[#322154]/40 border-[#322154] text-[#8b5cf6] hover:border-[#c4b5fd]"
                    }`}
                  >
                    <div className="font-bold text-sm font-display">{d.name}</div>
                    <div className="text-[13px] mt-1 opacity-85 font-sans leading-tight">{d.desc}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4 animate-fade-in text-left">
              <h3 className="text-base font-bold font-display tracking-tight text-[#c4b5fd]">
                How would you self-rank your current research experience?
              </h3>
              <p className="text-sm text-[#8b5cf6] leading-relaxed">
                We calibrate mathematical notations, error margins, and explanation vocabularies according to your comfort.
              </p>

              <div className="space-y-3.5 pt-2">
                {experienceLevels.map((lvl) => (
                  <button
                    key={lvl.value}
                    onClick={() => setExperience(lvl.value)}
                    className={`w-full text-left p-3.5 border transition-all cursor-pointer block ${
                      experience === lvl.value
                        ? "bg-[#8b5cf6]/10 border-[#8b5cf6] text-white"
                        : "bg-[#322154]/40 border-[#322154] text-[#8b5cf6] hover:border-[#c4b5fd]"
                    }`}
                  >
                    <div className="font-bold text-sm font-display">{lvl.label}</div>
                    <div className="text-[13px] mt-1 opacity-85 font-sans leading-tight">{lvl.desc}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4 animate-fade-in text-left">
              <h3 className="text-base font-bold font-display tracking-tight text-[#c4b5fd]">
                What is your immediate, primary research objective?
              </h3>
              <p className="text-sm text-[#8b5cf6] leading-relaxed">
                We organize your workflow path to directly deliver outcomes for literature screening, protocols, or CSV datasets.
              </p>

              <div className="space-y-3.5 pt-2">
                {projectStages.map((stg) => (
                  <button
                    key={stg.value}
                    onClick={() => setStage(stg.value)}
                    className={`w-full text-left p-3.5 border transition-all cursor-pointer block ${
                      stage === stg.value
                        ? "bg-[#8b5cf6]/10 border-[#8b5cf6] text-white"
                        : "bg-[#322154]/40 border-[#322154] text-[#8b5cf6] hover:border-[#c4b5fd]"
                    }`}
                  >
                    <div className="font-bold text-sm font-display">{stg.label}</div>
                    <div className="text-[13px] mt-1 opacity-85 font-sans leading-tight">{stg.desc}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

        </div>

        {/* Footer controls */}
        <div className="border-t border-[#322154] pt-4 flex justify-between items-center bg-[#1f1634]">
          <span className="text-[12px] text-[rgba(196,181,253,0.5)] font-mono">Calibration Capability Active</span>
          <button
            onClick={nextStep}
            className="px-5 py-2.5 bg-[#8b5cf6] text-[#0a080f] font-black text-sm tracking-wider hover:bg-[#8b5cf6]/80 cursor-pointer flex items-center gap-1.5 focus:outline-none"
          >
            {step === 3 ? "Compile Blueprint" : "Next Protocol"} <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

      </div>
    </div>
  );
}
