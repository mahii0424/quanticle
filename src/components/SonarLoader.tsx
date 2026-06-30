import React from "react";

interface SonarLoaderProps {
  message?: string;
}

export default function SonarLoader({ message = "AI sonar scanning marine databases..." }: SonarLoaderProps) {
  return (
    <div className="flex flex-col items-center justify-center p-8 py-14 bg-nt-surface border border-nt-border text-center space-y-8 select-none">
      
      {/* Dynamic Sonar Rings */}
      <div className="relative w-24 h-24 flex items-center justify-center">
        {/* Expanding rings */}
        <div className="absolute inset-0 rounded-full border border-nt-primary/40 sonar-ring" style={{ animationDelay: "0s" }}></div>
        <div className="absolute inset-0 rounded-full border border-nt-primary/30 sonar-ring" style={{ animationDelay: "0.6s" }}></div>
        <div className="absolute inset-0 rounded-full border border-nt-secondary/20 sonar-ring" style={{ animationDelay: "1.2s" }}></div>
        
        {/* Pressurized core porthole */}
        <div className="w-8 h-8 bg-nt-surface border-2 border-nt-brass flex items-center justify-center shadow-lg z-10 animate-pulse">
          <div className="w-2.5 h-2.5 bg-nt-primary"></div>
        </div>
      </div>

      <div className="space-y-1.5 max-w-sm">
        <p className="text-[10px] text-nt-brass font-bold uppercase tracking-widest font-mono">Pressure System Active</p>
        <p className="text-xs text-nt-text font-medium leading-relaxed">{message}</p>
        <span className="text-[9px] text-nt-text-muted font-mono bg-nt-bg px-2 py-0.5 border border-nt-border inline-block uppercase">
          Transmission Port 3000
        </span>
      </div>

    </div>
  );
}
