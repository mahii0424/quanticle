import React, { useState } from "react";
import { Waves, Radar, Gauge, TrendingUp, ScrollText, Anchor, ChevronRight } from "lucide-react";
import BioluminescentParticles from "./BioluminescentParticles";

interface NautilusVoyageProps {
  onComplete: () => void;
}

const INSTRUMENTS = [
  { icon: Radar, code: "SONAR ARRAY", feature: "Explore Literature", desc: "Search, sort, and save papers most vessels never surface." },
  { icon: Gauge, code: "BALLAST TRIM", feature: "Run Simulations", desc: "Test an idea against virtual pressure before risking the real dive." },
  { icon: TrendingUp, code: "CHART TABLE", feature: "Combine Results", desc: "Read the true depth of the evidence, not just one reading." },
  { icon: ScrollText, code: "ENGINE LOG", feature: "Step-by-Step Protocols", desc: "Clear procedures, so nothing is lost to the current." },
];

const SLIDES = [
  {
    zone: "0m · SURFACE",
    icon: Waves,
    eyebrow: "QUANTICLE RESEARCH VESSEL · EMBARKATION",
    headline: "Welcome aboard, Researcher.",
    body: "Somewhere above you, the surface world is still asking questions the old way — one guess at a time. Down here, we do it differently. You've just been granted passage on the Nautilus, a vessel built for those who chase a hypothesis further than most are willing to descend.",
    cta: "CAST OFF",
  },
  {
    zone: "180m · TWILIGHT ZONE",
    icon: Radar,
    eyebrow: "DIVE STATIONS · SYSTEMS ONLINE",
    headline: "Every instrument has a purpose.",
    body: "The Nautilus reads the ocean the way you'll read a field of research — completely, before committing to a direction.",
    cta: "CONTINUE DESCENT",
    instruments: true,
  },
  {
    zone: "460m · MIDNIGHT ZONE",
    icon: Anchor,
    eyebrow: "CREW MANIFEST · ONE ADDITIONAL SOUL ABOARD",
    headline: "You are not diving alone.",
    body: "Helix has swum through more literature than any single mind could hold — every paper, every dataset, every failed hypothesis that came before yours. Ask it anything. It doesn't tire, and it doesn't judge a rough draft.",
    cta: "GO DEEPER",
  },
  {
    zone: "620m · THE TRENCH",
    icon: ScrollText,
    eyebrow: "CAPTAIN'S LOG · AWAITING ENTRY",
    headline: "Before we chart your course...",
    body: "The Nautilus needs a few readings on who's aboard. It only takes a moment, Captain.",
    cta: "OPEN THE LOG",
  },
];

export default function NautilusVoyage({ onComplete }: NautilusVoyageProps) {
  const [step, setStep] = useState(0);
  const slide = SLIDES[step];
  const Icon = slide.icon;
  const isLast = step === SLIDES.length - 1;

  const advance = () => {
    if (isLast) onComplete();
    else setStep(s => s + 1);
  };

  return (
    <div className="fixed inset-0 z-50 bg-nt-bg overflow-hidden select-none">
      <div className="absolute inset-0">
        <BioluminescentParticles />
      </div>

      {/* Ambient sonar rings behind content */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[1px] h-[1px] pointer-events-none">
        <div className="absolute inset-0 w-40 h-40 -translate-x-1/2 -translate-y-1/2 border border-nt-primary/30 sonar-ring" />
        <div className="absolute inset-0 w-40 h-40 -translate-x-1/2 -translate-y-1/2 border border-nt-secondary/20 sonar-ring" style={{ animationDelay: "0.7s" }} />
      </div>

      {/* Depth HUD */}
      <div className="absolute top-0 left-0 right-0 z-10 flex items-center justify-between px-6 py-5 font-mono">
        <div className="flex items-center gap-2">
          <span className="w-1.5 h-1.5 bg-nt-primary inline-block animate-pulse" />
          <span className="text-[14px] text-nt-text font-bold tracking-tight">{slide.zone}</span>
        </div>
        <button
          onClick={onComplete}
          className="text-[13px] text-nt-text-muted hover:text-nt-brass tracking-widest transition-colors"
        >
          Skip Intro &rarr;
        </button>
      </div>

      {/* Depth progress bar */}
      <div className="absolute top-14 left-0 right-0 h-[2px] bg-nt-elevated z-10">
        <div
          className="h-full bg-gradient-to-r from-nt-primary to-nt-brass transition-all duration-700"
          style={{ width: `${((step + 1) / SLIDES.length) * 100}%` }}
        />
      </div>

      {/* Slide content */}
      <div className="relative z-10 h-full flex items-center justify-center px-6">
        <div key={step} className="w-full max-w-2xl mx-auto text-center animate-fade-in space-y-8">
          <div className="w-20 h-20 mx-auto bg-gradient-to-b from-nt-elevated to-nt-bg border-2 border-nt-brass flex items-center justify-center shadow-lg">
            <Icon className="w-9 h-9 text-nt-primary" strokeWidth={1.5} />
          </div>

          <div className="space-y-3">
            <p className="text-[14px] text-nt-brass font-bold tracking-widest font-mono">{slide.eyebrow}</p>
            <h1 className="text-4xl md:text-5xl font-black text-nt-text font-display leading-tight">{slide.headline}</h1>
            <p className="text-base md:text-lg text-nt-text-sec leading-relaxed max-w-xl mx-auto">{slide.body}</p>
          </div>

          {slide.instruments && (
            <div className="grid grid-cols-2 gap-3 max-w-xl mx-auto pt-2">
              {INSTRUMENTS.map(inst => {
                const InstIcon = inst.icon;
                return (
                  <div key={inst.code} className="p-4 bg-nt-surface border border-nt-border text-left">
                    <InstIcon className="w-5 h-5 text-nt-primary mb-2" strokeWidth={1.5} />
                    <p className="text-[12px] text-nt-brass font-bold tracking-widest font-mono">{inst.code}</p>
                    <p className="text-base font-bold text-nt-text mt-1">{inst.feature}</p>
                    <p className="text-[14px] text-nt-text-muted mt-1 leading-snug">{inst.desc}</p>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex flex-col items-center gap-6 pt-2">
            <button
              onClick={advance}
              className="px-8 py-3 bg-nt-primary hover:bg-nt-secondary text-black font-bold text-base tracking-wider transition-colors flex items-center gap-2"
            >
              {slide.cta} <ChevronRight className="w-4 h-4" />
            </button>

            {/* Porthole step indicators — square, not round, per the sharp-corner house style */}
            <div className="flex items-center gap-2">
              {SLIDES.map((_, i) => (
                <span
                  key={i}
                  className={`w-2.5 h-2.5 border transition-colors ${
                    i === step ? "bg-nt-brass border-nt-brass" : i < step ? "bg-nt-primary/50 border-nt-primary/50" : "border-nt-border"
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
