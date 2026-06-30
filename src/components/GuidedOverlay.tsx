import React, { useState, useEffect } from "react";
import { HelpCircle, ChevronRight } from "lucide-react";

interface GuidedOverlayProps {
  toolKey: string;
  title: string;
  description: string;
  steps: string[]; // Must be exactly 3 steps
  onDismiss: () => void;
  iconSvg: React.ReactNode;
}

export default function GuidedOverlay({
  toolKey,
  title,
  description,
  steps,
  onDismiss,
  iconSvg,
}: GuidedOverlayProps) {
  const [isVisible, setIsVisible] = useState(false);
  const [dontShowAgain, setDontShowAgain] = useState(false);

  useEffect(() => {
    // Check if the user opted out or if it's already visited
    const optOut = localStorage.getItem(`dont_show_overlay_${toolKey}`);
    const visited = localStorage.getItem(`visited_tool_${toolKey}`);
    
    if (optOut !== "true" && visited !== "true") {
      setIsVisible(true);
    } else {
      // Still mark as visited
      localStorage.setItem(`visited_tool_${toolKey}`, "true");
    }
  }, [toolKey]);

  const handleStartOnOwn = () => {
    if (dontShowAgain) {
      localStorage.setItem(`dont_show_overlay_${toolKey}`, "true");
    }
    localStorage.setItem(`visited_tool_${toolKey}`, "true");
    setIsVisible(false);
    onDismiss();
  };

  if (!isVisible) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in select-none">
      <div className="w-full max-w-lg bg-[#0C1F30] border border-[#1A3347] rounded-none shadow-2xl overflow-hidden p-6 text-left relative flex flex-col space-y-6">
        
        {/* Header with Custom Drawn SVG Icon */}
        <div className="flex items-center gap-4">
          <div className="p-3 bg-teal-500/10 border border-teal-500/20 text-teal-400 rounded-none w-14 h-14 flex items-center justify-center">
            {iconSvg}
          </div>
          <div>
            <span className="text-[10px] font-mono font-bold text-amber-500 uppercase tracking-widest block mb-0.5">
              NEW TOOL PROTOCOL
            </span>
            <h2 className="text-xl font-display font-bold text-slate-100 uppercase tracking-tight">
              {title}
            </h2>
          </div>
        </div>

        {/* Dynamic Tool Overview Description */}
        <p className="text-sm font-serif italic text-slate-300 leading-relaxed">
          {description}
        </p>

        {/* 3 Step How It Works Map */}
        <div className="space-y-3.5 pt-2">
          <h3 className="text-[10px] uppercase font-mono font-black text-amber-500 tracking-wider">
            Operational Roadmap (3 Steps)
          </h3>
          <div className="space-y-2.5">
            {steps.slice(0, 3).map((stepText, idx) => (
              <div key={idx} className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-amber-550 flex items-center justify-center font-mono text-[10px] font-bold text-slate-950 flex-shrink-0 border border-amber-400/40">
                  {idx + 1}
                </span>
                <p className="text-xs text-slate-300 leading-relaxed font-sans">{stepText}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Form Controls Footer */}
        <div className="pt-4 border-t border-[#1A3347] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <label className="flex items-center gap-2 cursor-pointer group text-xs text-slate-400 hover:text-slate-250 select-none">
            <input
              type="checkbox"
              checked={dontShowAgain}
              onChange={(e) => setDontShowAgain(e.target.checked)}
              className="accent-teal-555 rounded-none outline-none border-[#1A3347] bg-slate-900 cursor-pointer"
            />
            <span>Skip this welcome guide next time</span>
          </label>

          <div className="flex gap-2.5 w-full sm:w-auto">
            <button
              onClick={handleStartOnOwn}
              type="button"
              className="w-full sm:w-auto px-5 py-2 bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-mono font-bold uppercase tracking-wider cursor-pointer transition-colors shadow-lg"
            >
              Start Using Tool
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
