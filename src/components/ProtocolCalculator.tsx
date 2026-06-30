import React, { useState } from "react";
import { Calculator, Pipette, HelpCircle, AlertCircle, Compass, RefreshCw } from "lucide-react";

export default function ProtocolCalculator() {
  const [activeSubTab, setActiveSubTab] = useState<"pcr" | "gel" | "elisa">("pcr");

  // PCR states
  const [pcrReactions, setPcrReactions] = useState<number>(10);
  const [pcrExcessPercent, setPcrExcessPercent] = useState<number>(10); // 10% safety margin
  const [pcrMasterMixConc, setPcrMasterMixConc] = useState<number>(2); // 2X

  // Gel states
  const [gelPercentage, setGelPercentage] = useState<number>(1.2); // 1.2%
  const [gelVolume, setGelVolume] = useState<number>(50); // 50 mL

  // ELISA states
  const [elisaWells, setElisaWells] = useState<number>(96);
  const [elisaCoatingVolume, setElisaCoatingVolume] = useState<number>(100); // 100 µL per well
  const [elisaDilutionRatio, setElisaDilutionRatio] = useState<number>(1000); // 1:1000

  // PCR Calculations
  const totalPcrReactions = pcrReactions * (1 + pcrExcessPercent / 100);
  const pcrMixVolumePerRxn = 25 / pcrMasterMixConc; // assuming 25µL total rxn
  const pcrForwardPrimerVol = 1.0; // µL
  const pcrReversePrimerVol = 1.0; // µL
  const pcrTemplateVol = 2.0; // µL
  const pcrWaterVol = 25.0 - pcrMixVolumePerRxn - pcrForwardPrimerVol - pcrReversePrimerVol - pcrTemplateVol;

  const pcrResults = {
    water: pcrWaterVol * totalPcrReactions,
    masterMix: pcrMixVolumePerRxn * totalPcrReactions,
    fPrimer: pcrForwardPrimerVol * totalPcrReactions,
    rPrimer: pcrReversePrimerVol * totalPcrReactions,
    template: pcrTemplateVol * totalPcrReactions,
    total: 25.0 * totalPcrReactions
  };

  // Gel Calculations
  const gelAgaroseMass = (gelPercentage / 100) * gelVolume; // grams

  // ELISA Calculations
  const elisaTotalBufferVolMl = (elisaWells * elisaCoatingVolume) / 1000 * 1.1; // with 10% safety margin mL
  const elisaAntibodyVolUl = (elisaTotalBufferVolMl * 1000) / elisaDilutionRatio;

  return (
    <div className="space-y-6 text-left">
      {/* Header Panel */}
      <div className="p-6 bg-slate-900/50 border border-slate-800 rounded-xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <Calculator className="w-5 h-5 text-teal-400" />
            Assay Volume Calculator
          </h2>
          <p className="text-slate-400 text-sm mt-1">
            Pre-calibrate exact reagent volume mixtures with step-by-step chemical stoichiometry and educational tooltips.
          </p>
        </div>

        {/* Tab triggers */}
        <div className="flex gap-2">
          {[
            { id: "pcr", label: "PCR Amplification" },
            { id: "gel", label: "Gel Electrophoresis" },
            { id: "elisa", label: "ELISA Sandwich Assay" }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveSubTab(tab.id as any)}
              className={`px-3 py-1.5 text-[10px] font-mono font-bold uppercase border transition-all cursor-pointer ${
                activeSubTab === tab.id
                  ? "bg-teal-500/10 border-teal-500 text-teal-400"
                  : "border-slate-800 text-slate-400 hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-fade-in">
        {/* Left inputs panel */}
        <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <span className="text-[9px] uppercase font-bold text-teal-400 font-mono tracking-wider block border-b border-slate-800 pb-1.5">
            Configure Assay Variables
          </span>

          {activeSubTab === "pcr" && (
            <div className="space-y-3 text-xs">
              <div>
                <label className="text-[10px] text-slate-500 uppercase font-bold">Number of Target Reactions</label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={pcrReactions}
                  onChange={(e) => setPcrReactions(Math.max(1, parseInt(e.target.value) || 1))}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-200 mt-1 focus:border-teal-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="text-[10px] text-slate-500 uppercase font-bold">Safety Margin Excess (%)</label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={pcrExcessPercent}
                  onChange={(e) => setPcrExcessPercent(Math.max(0, parseInt(e.target.value) || 0))}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-200 mt-1 focus:border-teal-500 focus:outline-none"
                />
                <p className="text-[9px] text-slate-500 mt-1">Compensates for pipetting dead volume error loss.</p>
              </div>

              <div>
                <label className="text-[10px] text-slate-500 uppercase font-bold">Taq Master Mix Concentration</label>
                <select
                  value={pcrMasterMixConc}
                  onChange={(e) => setPcrMasterMixConc(parseFloat(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-200 mt-1 focus:border-teal-500 focus:outline-none"
                >
                  <option value={2}>2X Concentration (Standard)</option>
                  <option value={5}>5X Concentration (High Density)</option>
                </select>
              </div>
            </div>
          )}

          {activeSubTab === "gel" && (
            <div className="space-y-3 text-xs">
              <div>
                <label className="text-[10px] text-slate-500 uppercase font-bold">Agarose Gel Percentage (%)</label>
                <input
                  type="number"
                  step={0.1}
                  min={0.5}
                  max={5.0}
                  value={gelPercentage}
                  onChange={(e) => setGelPercentage(Math.max(0.5, parseFloat(e.target.value) || 0.5))}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-200 mt-1 focus:border-teal-500 focus:outline-none"
                />
                <p className="text-[9px] text-slate-500 mt-1">Controls molecular pore sieving size. Higher % for smaller DNA fragments.</p>
              </div>

              <div>
                <label className="text-[10px] text-slate-500 uppercase font-bold">Total Gel Buffer Volume (mL)</label>
                <input
                  type="number"
                  min={10}
                  max={500}
                  value={gelVolume}
                  onChange={(e) => setGelVolume(Math.max(10, parseInt(e.target.value) || 10))}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-200 mt-1 focus:border-teal-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          {activeSubTab === "elisa" && (
            <div className="space-y-3 text-xs">
              <div>
                <label className="text-[10px] text-slate-500 uppercase font-bold">Number of Assay Wells</label>
                <input
                  type="number"
                  min={1}
                  max={384}
                  value={elisaWells}
                  onChange={(e) => setElisaWells(Math.max(1, parseInt(e.target.value) || 1))}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-200 mt-1 focus:border-teal-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="text-[10px] text-slate-500 uppercase font-bold">Coating Buffer Volume per Well (µL)</label>
                <input
                  type="number"
                  min={10}
                  max={500}
                  value={elisaCoatingVolume}
                  onChange={(e) => setElisaCoatingVolume(Math.max(10, parseInt(e.target.value) || 10))}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-200 mt-1 focus:border-teal-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="text-[10px] text-slate-500 uppercase font-bold">Antibody Dilution Factor (1:X)</label>
                <input
                  type="number"
                  min={50}
                  max={50000}
                  value={elisaDilutionRatio}
                  onChange={(e) => setElisaDilutionRatio(Math.max(50, parseInt(e.target.value) || 50))}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-200 mt-1 focus:border-teal-500 focus:outline-none"
                />
              </div>
            </div>
          )}
        </div>

        {/* Right outputs panel with step-by-step math and explanations */}
        <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-5">
          <span className="text-[9px] uppercase font-bold text-teal-400 font-mono tracking-wider block border-b border-slate-800 pb-1.5">
            Mixture Calculations & Scientific Literacy
          </span>

          {activeSubTab === "pcr" && (
            <div className="space-y-4">
              <div className="bg-slate-950 p-4 border border-slate-800 rounded-lg text-xs space-y-3">
                <div className="flex justify-between items-center text-slate-400 font-mono text-[10px] border-b border-slate-900 pb-1.5">
                  <span>PCR Ingredient (Total Volume: {pcrResults.total.toFixed(1)} µL)</span>
                  <span>Volume Needed (for {totalPcrReactions.toFixed(1)} rxns)</span>
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-300 font-semibold">Nuclease-Free Water</span>
                    <span className="text-teal-400 font-mono font-bold">{pcrResults.water.toFixed(1)} µL</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-300 font-semibold">Taq Master Mix ({pcrMasterMixConc}X)</span>
                    <span className="text-teal-400 font-mono font-bold">{pcrResults.masterMix.toFixed(1)} µL</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-300 font-semibold">Forward Primer</span>
                    <span className="text-teal-400 font-mono font-bold">{pcrResults.fPrimer.toFixed(1)} µL</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-300 font-semibold">Reverse Primer</span>
                    <span className="text-teal-400 font-mono font-bold">{pcrResults.rPrimer.toFixed(1)} µL</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-300 font-semibold">Template DNA</span>
                    <span className="text-teal-400 font-mono font-bold">{pcrResults.template.toFixed(1)} µL</span>
                  </div>
                </div>
              </div>

              {/* Step by step math */}
              <div className="bg-teal-500/5 p-4 border border-teal-500/10 rounded-lg text-xs space-y-2 leading-relaxed">
                <span className="text-[9px] uppercase font-bold text-teal-400 font-mono block">Step-By-Step Math</span>
                <p className="text-slate-300 font-mono">
                  1. Reaction multiplier calculated with safety margin: {pcrReactions} rxns × 1.{pcrExcessPercent} = {totalPcrReactions.toFixed(1)} rxns.<br />
                  2. Master mix volume per reaction: 25 µL / {pcrMasterMixConc}X = {pcrMixVolumePerRxn.toFixed(1)} µL.<br />
                  3. Water volume per reaction: 25 µL - {pcrMixVolumePerRxn.toFixed(1)} µL (Mix) - 1.0 µL (F-Primer) - 1.0 µL (R-Primer) - 2.0 µL (Template) = {pcrWaterVol.toFixed(1)} µL.
                </p>
              </div>

              {/* Ingredient Descriptions */}
              <div className="space-y-3 pt-1 text-xs">
                <span className="text-[9px] uppercase font-bold text-slate-500 font-mono block">Chemical Ingredient Literacy</span>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="bg-slate-950 p-3 rounded border border-slate-850 space-y-1">
                    <span className="font-bold text-slate-200">Taq Master Mix</span>
                    <p className="text-slate-400 text-[11px] leading-normal">
                      Contains Taq DNA polymerase (the heat-stable enzyme that copies DNA), free dNTP bases, and MgCl₂ co-factors in an optimized buffer.
                    </p>
                  </div>
                  <div className="bg-slate-950 p-3 rounded border border-slate-850 space-y-1">
                    <span className="font-bold text-slate-200">Forward & Reverse Primers</span>
                    <p className="text-slate-400 text-[11px] leading-normal">
                      Short synthetic single-stranded DNA sequences (usually 18-25 bp) that flank and hybridize to your target gene sequence to initiate polymerase synthesis.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeSubTab === "gel" && (
            <div className="space-y-4">
              <div className="bg-slate-950 p-4 border border-slate-800 rounded-lg text-xs space-y-3 text-left">
                <div className="flex justify-between items-center text-slate-400 font-mono text-[10px] border-b border-slate-900 pb-1.5">
                  <span>Agarose Gel Component</span>
                  <span>Required Quantity</span>
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-300 font-semibold">Agarose Powder Mass</span>
                    <span className="text-teal-400 font-mono font-bold">{gelAgaroseMass.toFixed(3)} g</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-300 font-semibold">TAE or TBE Running Buffer</span>
                    <span className="text-teal-400 font-mono font-bold">{gelVolume.toFixed(1)} mL</span>
                  </div>
                </div>
              </div>

              {/* Step by step math */}
              <div className="bg-teal-500/5 p-4 border border-teal-500/10 rounded-lg text-xs space-y-2 leading-relaxed">
                <span className="text-[9px] uppercase font-bold text-teal-400 font-mono block">Step-By-Step Math</span>
                <p className="text-slate-300 font-mono">
                  1. Agarose Mass calculated as weight-to-volume ratio: ({gelPercentage}% / 100) × {gelVolume} mL buffer = {gelAgaroseMass.toFixed(3)} grams.<br />
                  2. Dissolve the powder in running buffer, heat until fully clear, then add fluorescent dye (e.g., SYBR Safe) before casting the gel.
                </p>
              </div>

              {/* Ingredient Descriptions */}
              <div className="space-y-3 pt-1 text-xs">
                <span className="text-[9px] uppercase font-bold text-slate-500 font-mono block">Chemical Ingredient Literacy</span>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="bg-slate-950 p-3 rounded border border-slate-850 space-y-1">
                    <span className="font-bold text-slate-200">Agarose</span>
                    <p className="text-slate-400 text-[11px] leading-normal">
                      A polysaccharide extracted from seaweed. When dissolved and cooled, it forms a porous gelatinous matrix that physically filters DNA by size under an electric field.
                    </p>
                  </div>
                  <div className="bg-slate-950 p-3 rounded border border-slate-850 space-y-1">
                    <span className="font-bold text-slate-200">TAE vs TBE Buffer</span>
                    <p className="text-slate-400 text-[11px] leading-normal">
                      Tris-Acetate-EDTA or Tris-Borate-EDTA buffers maintain a constant pH and provide the ions necessary to conduct electricity, allowing DNA to migrate towards the positive anode.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeSubTab === "elisa" && (
            <div className="space-y-4">
              <div className="bg-slate-950 p-4 border border-slate-800 rounded-lg text-xs space-y-3 text-left">
                <div className="flex justify-between items-center text-slate-400 font-mono text-[10px] border-b border-slate-900 pb-1.5">
                  <span>ELISA Mixture Reagent</span>
                  <span>Required Quantity</span>
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-300 font-semibold">Total Coating Buffer (with 10% safety excess)</span>
                    <span className="text-teal-400 font-mono font-bold">{elisaTotalBufferVolMl.toFixed(2)} mL</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-300 font-semibold">Coating Antibody (Stock concentration 1:X dilution)</span>
                    <span className="text-teal-400 font-mono font-bold">{elisaAntibodyVolUl.toFixed(2)} µL</span>
                  </div>
                </div>
              </div>

              {/* Step by step math */}
              <div className="bg-teal-500/5 p-4 border border-teal-500/10 rounded-lg text-xs space-y-2 leading-relaxed">
                <span className="text-[9px] uppercase font-bold text-teal-400 font-mono block">Step-By-Step Math</span>
                <p className="text-slate-300 font-mono">
                  1. Total physical volume required: {elisaWells} wells × {elisaCoatingVolume} µL/well = {(elisaWells * elisaCoatingVolume / 1000).toFixed(2)} mL.<br />
                  2. Adjusted with 10% excess safety volume: {(elisaWells * elisaCoatingVolume / 1000).toFixed(2)} mL × 1.1 = {elisaTotalBufferVolMl.toFixed(2)} mL.<br />
                  3. Antibody micro-volume needed: ({elisaTotalBufferVolMl.toFixed(2)} mL × 1000 µL/mL) / {elisaDilutionRatio} (dilution ratio) = {elisaAntibodyVolUl.toFixed(2)} µL.
                </p>
              </div>

              {/* Ingredient Descriptions */}
              <div className="space-y-3 pt-1 text-xs">
                <span className="text-[9px] uppercase font-bold text-slate-500 font-mono block">Chemical Ingredient Literacy</span>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="bg-slate-950 p-3 rounded border border-slate-850 space-y-1">
                    <span className="font-bold text-slate-200">Coating Antibody</span>
                    <p className="text-slate-400 text-[11px] leading-normal">
                      The primary capture antibody that adsorbs to the plastic surface of the 96-well plate to specifically immobilize your target antigen of interest.
                    </p>
                  </div>
                  <div className="bg-slate-950 p-3 rounded border border-slate-850 space-y-1">
                    <span className="font-bold text-slate-200">Coating Buffer</span>
                    <p className="text-slate-400 text-[11px] leading-normal">
                      Usually a basic sodium carbonate/bicarbonate buffer (pH 9.6) that optimizes the passive hydrophobic adsorption of proteins onto multi-well polystyrene plates.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
