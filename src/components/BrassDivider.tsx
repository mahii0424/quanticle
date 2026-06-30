import React from "react";

interface BrassDividerProps {
  label?: string;
  pressurePercent?: number;
}

export default function BrassDivider({ label = "Nautilus Gauge · Depth bar", pressurePercent = 68 }: BrassDividerProps) {
  return (
    <div className="flex items-center justify-center py-10 max-w-5xl mx-auto px-6 font-mono select-none">
      
      {/* Left Steel pipe line */}
      <div className="flex-1 h-[2px] bg-gradient-to-r from-transparent via-[#1A3347] to-[#C8963E]/40" />

      {/* Brass Gauge Unit */}
      <div className="flex items-center gap-4 px-4">
        
        {/* Pressure Pointer Gauge */}
        <div className="relative w-14 h-14 bg-gradient-to-b from-[#0C1F30] to-[#020B12] border-2 border-[#C8963E] flex items-center justify-center p-1 shadow-md">
          {/* Internal Tick lines */}
          <div className="absolute inset-0.5 border border-[#C8963E]/20" />
          <div className="absolute top-1 text-[7px] text-[#C8963E] font-bold tracking-tighter">PSI</div>
          
          {/* Left / Right Gauge Labels */}
          <div className="absolute bottom-1.5 left-1 text-[6px] text-nt-text-muted">MIN</div>
          <div className="absolute bottom-1.5 right-1 text-[6px] text-[#00C2A8]">CRIT</div>

          {/* Glowing Bioluminescent needle indicator */}
          <div 
            className="absolute bottom-1/2 left-1/2 w-0.5 h-5 bg-[#00C2A8] origin-bottom transition-transform duration-1000 shadow-[0_0_4px_#00C2A8]" 
            style={{ 
              transform: `translateX(-50%) rotate(${(pressurePercent * 2.4) - 120}deg)` 
            }} 
          />

          {/* Central brass bolt */}
          <div className="absolute w-2 h-2 bg-[#C8963E] rounded-full top-[calc(50%-4px)] left-[calc(50%-4px)] shadow" />
        </div>

        {/* Text indicators */}
        <div className="flex flex-col text-left">
          <span className="text-[9px] text-[#C8963E] font-extrabold tracking-widest uppercase">{label}</span>
          <span className="text-[11px] text-nt-text font-bold font-mono tracking-tight flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 bg-[#00C2A8] inline-block animate-ping" />
            {pressurePercent * 10} hPa DEPTH PRESSURE ACTIVE
          </span>
        </div>

      </div>

      {/* Right Steel pipe line */}
      <div className="flex-1 h-[2px] bg-gradient-to-l from-transparent via-[#1A3347] to-[#C8963E]/40" />

    </div>
  );
}
