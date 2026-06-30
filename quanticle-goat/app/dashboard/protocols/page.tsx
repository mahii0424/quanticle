'use client';

import { useState, useCallback, useMemo } from 'react';
import {
  Loader2, Download, Copy, Check, ChevronLeft,
  FlaskConical, Dna, Scissors, Pipette, Activity,
  Shield, Layers, Heart, Beaker, Calculator, Clock, Trash2,
  RotateCcw, FileText, ArrowRight, Zap, ChevronDown, ChevronUp,
  Info, FlaskRound,
} from 'lucide-react';

type ProtocolTypeId =
  | 'pcr' | 'gel' | 'ligation' | 'cloning' | 'transformation'
  | 'kinetics' | 'elisa' | 'western' | 'cellculture' | 'purification';

interface ProtocolTypeDef {
  id: ProtocolTypeId;
  name: string;
  description: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  color: string;
  accentBg: string;
}

interface FormField {
  key: string;
  label: string;
  placeholder: string;
  type?: 'text' | 'number' | 'select' | 'sequence';
  options?: string[];
  unit?: string;
  helpText?: string;
}

interface ProtocolHistoryEntry {
  id: string;
  type: ProtocolTypeId;
  typeName: string;
  inputs: Record<string, string>;
  protocol: string;
  timestamp: number;
}

interface TmResult {
  tm: number;
  dH: number;
  dS: number;
  gcContent: number;
  steps: string[];
}

const PROTOCOL_TYPES: ProtocolTypeDef[] = [
  { id: 'pcr', name: 'PCR', description: 'Polymerase Chain Reaction with SantaLucia 1998 Tm calculation', icon: Dna, color: 'text-amber-400', accentBg: 'bg-amber-500/10' },
  { id: 'gel', name: 'Gel Electrophoresis', description: 'Agarose or polyacrylamide gel separation of nucleic acids', icon: Layers, color: 'text-orange-400', accentBg: 'bg-orange-500/10' },
  { id: 'ligation', name: 'Ligation', description: 'DNA fragment joining with T4 DNA ligase', icon: Scissors, color: 'text-yellow-400', accentBg: 'bg-yellow-500/10' },
  { id: 'cloning', name: 'Cloning', description: 'Molecular cloning into expression vectors', icon: FlaskConical, color: 'text-amber-400', accentBg: 'bg-amber-500/10' },
  { id: 'transformation', name: 'Transformation', description: 'Chemical or electroporation-mediated cell transformation', icon: Zap, color: 'text-orange-400', accentBg: 'bg-orange-500/10' },
  { id: 'kinetics', name: 'Enzyme Kinetics', description: 'Michaelis-Menten and inhibition kinetic assays', icon: Activity, color: 'text-yellow-400', accentBg: 'bg-yellow-500/10' },
  { id: 'elisa', name: 'ELISA', description: 'Enzyme-linked immunosorbent assay for protein quantification', icon: Shield, color: 'text-amber-400', accentBg: 'bg-amber-500/10' },
  { id: 'western', name: 'Western Blot', description: 'Protein detection via SDS-PAGE and immunoblotting', icon: Pipette, color: 'text-orange-400', accentBg: 'bg-orange-500/10' },
  { id: 'cellculture', name: 'Cell Culture', description: 'Mammalian cell maintenance, passaging, and transfection', icon: Heart, color: 'text-yellow-400', accentBg: 'bg-yellow-500/10' },
  { id: 'purification', name: 'Protein Purification', description: 'Affinity, ion-exchange, and size-exclusion chromatography', icon: Beaker, color: 'text-amber-400', accentBg: 'bg-amber-500/10' },
];

const FORM_FIELDS: Record<ProtocolTypeId, FormField[]> = {
  pcr: [
    { key: 'templateType', label: 'Template DNA Type', placeholder: 'e.g., Human genomic DNA', type: 'select', options: ['Genomic DNA', 'Plasmid DNA', 'cDNA', 'PCR Product'] },
    { key: 'templateConc', label: 'Template Concentration', placeholder: 'e.g., 100', type: 'number', unit: 'ng/μL' },
    { key: 'fwdPrimer', label: 'Forward Primer (5′→3′)', placeholder: 'e.g., ATGCGTACGATCGATCGA', type: 'sequence', helpText: 'Enter sequence without 5\'/3\' labels' },
    { key: 'revPrimer', label: 'Reverse Primer (5′→3′)', placeholder: 'e.g., TACGCATGCTAGCTAGCT', type: 'sequence', helpText: 'Enter sequence without 5\'/3\' labels' },
    { key: 'ampliconSize', label: 'Target Amplicon Size', placeholder: 'e.g., 500', type: 'number', unit: 'bp' },
    { key: 'polymerase', label: 'Polymerase', placeholder: 'Select polymerase', type: 'select', options: ['Q5 High-Fidelity', 'Taq DNA Polymerase', 'Phusion HF', 'Phusion GC', 'KOD DNA Polymerase', 'Pfu Ultra II', 'PrimeSTAR GXL'] },
    { key: 'annealingTemp', label: 'Annealing Temperature', placeholder: 'Auto-calculated from Tm', type: 'number', unit: '°C', helpText: 'Leave blank for automatic Tm-based calculation' },
    { key: 'cycles', label: 'Number of Cycles', placeholder: 'e.g., 30', type: 'number' },
    { key: 'primerConc', label: 'Primer Concentration', placeholder: '250', type: 'number', unit: 'nM', helpText: 'For Tm calculation (default: 250 nM)' },
  ],
  gel: [
    { key: 'gelType', label: 'Gel Type', placeholder: 'Select gel type', type: 'select', options: ['Agarose', 'Polyacrylamide (PAGE)', 'Agarose (Low-Melt)'] },
    { key: 'gelConc', label: 'Gel Concentration', placeholder: 'e.g., 1.5', type: 'number', unit: '%' },
    { key: 'sampleVol', label: 'Sample Volume', placeholder: 'e.g., 10', type: 'number', unit: 'μL' },
    { key: 'sizeRange', label: 'DNA/RNA Size Range', placeholder: 'e.g., 100-3000', type: 'text', unit: 'bp', helpText: 'Enter as min-max' },
    { key: 'stain', label: 'Nucleic Acid Stain', placeholder: 'Select stain', type: 'select', options: ['Ethidium Bromide (EtBr)', 'SYBR Safe', 'GelRed', 'GelGreen', 'SYBR Gold'] },
    { key: 'voltage', label: 'Voltage', placeholder: 'e.g., 120', type: 'number', unit: 'V' },
    { key: 'runTime', label: 'Run Time', placeholder: 'e.g., 45', type: 'number', unit: 'min' },
    { key: 'buffer', label: 'Running Buffer', placeholder: 'Select buffer', type: 'select', options: ['TAE (1×)', 'TBE (1×)', 'TBE (0.5×)'] },
  ],
  ligation: [
    { key: 'vectorName', label: 'Vector Name', placeholder: 'e.g., pUC19, pET-28a' },
    { key: 'vectorSize', label: 'Vector Size', placeholder: 'e.g., 2700', type: 'number', unit: 'bp' },
    { key: 'insertName', label: 'Insert Name', placeholder: 'e.g., GFP coding sequence' },
    { key: 'insertSize', label: 'Insert Size', placeholder: 'e.g., 720', type: 'number', unit: 'bp' },
    { key: 'ratio', label: 'Insert:Vector Ratio', placeholder: 'e.g., 3', type: 'number', unit: ':1', helpText: 'Molar ratio (typical: 3:1)' },
    { key: 'ligaseType', label: 'Ligase', placeholder: 'Select ligase', type: 'select', options: ['T4 DNA Ligase', 'Quick Ligase', 'TaKaRa Ligation Mix'] },
    { key: 'incubation', label: 'Incubation', placeholder: 'Select condition', type: 'select', options: ['16°C overnight', 'Room temp 10 min (Quick Ligase)', '22°C 1 hour', '4°C overnight'] },
    { key: 'dnaAmount', label: 'Total DNA Amount', placeholder: 'e.g., 100', type: 'number', unit: 'ng' },
  ],
  cloning: [
    { key: 'strategy', label: 'Cloning Strategy', placeholder: 'Select strategy', type: 'select', options: ['Restriction/ligation', 'Gibson Assembly', 'Golden Gate', 'Gateway LR/BP', 'TA Cloning', 'In-Fusion'] },
    { key: 'vector', label: 'Expression Vector', placeholder: 'e.g., pET-28a(+)' },
    { key: 'gene', label: 'Gene / Insert', placeholder: 'e.g., Human TP53 CDS' },
    { key: 'host', label: 'Host Strain', placeholder: 'Select host', type: 'select', options: ['DH5α', 'TOP10', 'BL21(DE3)', 'Stbl3', 'NEB Stable', 'JM109'] },
    { key: 'selection', label: 'Selection Marker', placeholder: 'e.g., Kanamycin 50 μg/mL' },
    { key: 'screening', label: 'Screening Method', placeholder: 'Select method', type: 'select', options: ['Colony PCR', 'Blue/White (X-gal)', 'Restriction digest', 'Sequencing'] },
    { key: 'expression', label: 'Expression System', placeholder: 'Select system', type: 'select', options: ['Bacterial (E. coli)', 'Mammalian (HEK293)', 'Yeast (S. cerevisiae)', 'In vitro (TNT)'] },
  ],
  transformation: [
    { key: 'cellType', label: 'Cell Type', placeholder: 'Select cells', type: 'select', options: ['E. coli DH5α (chemically competent)', 'E. coli BL21(DE3)', 'E. coli (electrocompetent)', 'Mammalian (HEK293T)', 'Mammalian (HeLa)', 'Yeast (S. cerevisiae)'] },
    { key: 'method', label: 'Transformation Method', placeholder: 'Select method', type: 'select', options: ['Heat shock (CaCl₂)', 'Electroporation', 'Lipofection (Lipofectamine)', 'Calcium phosphate', 'DEAE-dextran'] },
    { key: 'dnaType', label: 'DNA Type', placeholder: 'Select DNA', type: 'select', options: ['Plasmid', 'PCR Product', 'Linear Fragment', 'Phage DNA', 'siRNA/shRNA'] },
    { key: 'dnaAmount', label: 'DNA Amount', placeholder: 'e.g., 50', type: 'number', unit: 'ng' },
    { key: 'recovery', label: 'Recovery Time', placeholder: 'e.g., 60', type: 'number', unit: 'min' },
    { key: 'selection', label: 'Selection', placeholder: 'e.g., Ampicillin 100 μg/mL' },
  ],
  kinetics: [
    { key: 'enzyme', label: 'Enzyme', placeholder: 'e.g., Lactate dehydrogenase (LDH)' },
    { key: 'substrate', label: 'Substrate', placeholder: 'e.g., Pyruvate + NADH' },
    { key: 'assayType', label: 'Assay Type', placeholder: 'Select type', type: 'select', options: ['Continuous (spectrophotometric)', 'Discontinuous (endpoint)', 'Fluorometric', 'Coupled enzyme assay'] },
    { key: 'wavelength', label: 'Detection Wavelength', placeholder: 'e.g., 340', type: 'number', unit: 'nm' },
    { key: 'temperature', label: 'Assay Temperature', placeholder: 'e.g., 25', type: 'number', unit: '°C' },
    { key: 'buffer', label: 'Reaction Buffer', placeholder: 'e.g., 50 mM Tris-HCl pH 7.4' },
    { key: 'substrateRange', label: 'Substrate Concentration Range', placeholder: 'e.g., 0.1–10 mM' },
    { key: 'readInterval', label: 'Reading Interval', placeholder: 'e.g., 30', type: 'number', unit: 'sec' },
  ],
  elisa: [
    { key: 'antigen', label: 'Antigen / Coating', placeholder: 'e.g., Recombinant human IL-6' },
    { key: 'antigenConc', label: 'Coating Concentration', placeholder: 'e.g., 2', type: 'number', unit: 'μg/mL' },
    { key: 'primaryAb', label: 'Primary Antibody', placeholder: 'e.g., Mouse anti-IL-6 (clone MQ2-13A5)' },
    { key: 'primaryDilution', label: 'Primary Ab Dilution', placeholder: 'e.g., 1:1000' },
    { key: 'secondaryAb', label: 'Secondary Antibody', placeholder: 'e.g., HRP-goat anti-mouse IgG' },
    { key: 'secondaryDilution', label: 'Secondary Ab Dilution', placeholder: 'e.g., 1:5000' },
    { key: 'sampleType', label: 'Sample Type', placeholder: 'Select type', type: 'select', options: ['Serum', 'Plasma', 'Cell Culture Supernatant', 'Cell Lysate', 'Tissue Homogenate', 'Purified Protein'] },
    { key: 'detection', label: 'Detection Method', placeholder: 'Select method', type: 'select', options: ['Colorimetric (TMB/H₂O₂)', 'Fluorescent (Amplex Red)', 'Chemiluminescent'] },
    { key: 'plateType', label: 'Plate Type', placeholder: 'Select plate', type: 'select', options: ['96-well (high binding)', '96-well (medium binding)', '384-well (high binding)'] },
  ],
  western: [
    { key: 'proteinTarget', label: 'Protein Target', placeholder: 'e.g., β-actin, GAPDH, p53' },
    { key: 'proteinMW', label: 'Expected Molecular Weight', placeholder: 'e.g., 42', type: 'number', unit: 'kDa' },
    { key: 'sampleType', label: 'Sample Type', placeholder: 'Select type', type: 'select', options: ['Whole Cell Lysate', 'Nuclear Extract', 'Membrane Fraction', 'Tissue Homogenate', 'Immunoprecipitate', 'Purified Protein'] },
    { key: 'gelType', label: 'Gel Type', placeholder: 'Select gel', type: 'select', options: ['SDS-PAGE (reducing)', 'SDS-PAGE (non-reducing)', 'Native PAGE', 'Tris-Tricine (small proteins)', 'Bis-Tris (NuPAGE)'] },
    { key: 'gelPercent', label: 'Gel Percentage', placeholder: 'e.g., 10', type: 'number', unit: '%' },
    { key: 'transferMethod', label: 'Transfer Method', placeholder: 'Select method', type: 'select', options: ['Wet transfer (tank)', 'Semi-dry transfer (iBlot)', 'Dry transfer'] },
    { key: 'membrane', label: 'Membrane', placeholder: 'Select membrane', type: 'select', options: ['PVDF', 'Nitrocellulose (0.45 μm)', 'Nitrocellulose (0.2 μm)', 'PVDF (0.2 μm)'] },
    { key: 'primaryAb', label: 'Primary Antibody', placeholder: 'e.g., Rabbit anti-β-actin' },
    { key: 'primaryHost', label: 'Primary Ab Host Species', placeholder: 'Select host', type: 'select', options: ['Rabbit', 'Mouse', 'Rat', 'Goat', 'Sheep', 'Chicken'] },
    { key: 'primaryDilution', label: 'Primary Ab Dilution', placeholder: 'e.g., 1:1000' },
    { key: 'secondaryAb', label: 'Secondary Antibody', placeholder: 'e.g., HRP-goat anti-rabbit IgG' },
    { key: 'secondaryDilution', label: 'Secondary Ab Dilution', placeholder: 'e.g., 1:5000' },
    { key: 'detection', label: 'Detection', placeholder: 'Select detection', type: 'select', options: ['ECL (chemiluminescence)', 'Fluorescent (LI-COR)', 'Colorimetric (BCIP/NBT)'] },
  ],
  cellculture: [
    { key: 'cellLine', label: 'Cell Line', placeholder: 'e.g., HEK293T, HeLa, CHO-K1' },
    { key: 'medium', label: 'Growth Medium', placeholder: 'Select medium', type: 'select', options: ['DMEM (high glucose)', 'DMEM/F12', 'RPMI 1640', 'MEM', 'DMEM-LG', 'M199'] },
    { key: 'supplement', label: 'Serum Supplement', placeholder: 'Select supplement', type: 'select', options: ['10% FBS', '10% FBS + 1% P/S', '20% FBS', '5% FBS', 'Serum-free', 'KnockOut Serum Replacement'] },
    { key: 'passage', label: 'Current Passage Number', placeholder: 'e.g., 12', type: 'number' },
    { key: 'confluence', label: 'Current Confluence', placeholder: 'e.g., 80', type: 'number', unit: '%' },
    { key: 'task', label: 'Task', placeholder: 'Select task', type: 'select', options: ['Routine passaging', 'Cell freezing', 'Cell thawing', 'Transfection', 'Seeding for assay', 'MycoPlasma testing'] },
    { key: 'cultureVessel', label: 'Culture Vessel', placeholder: 'Select vessel', type: 'select', options: ['T-25 flask', 'T-75 flask', 'T-175 flask', '6-well plate', '12-well plate', '24-well plate', '96-well plate', '10 cm dish'] },
  ],
  purification: [
    { key: 'protein', label: 'Target Protein', placeholder: 'e.g., His₆-GFP fusion protein' },
    { key: 'tag', label: 'Affinity Tag', placeholder: 'Select tag', type: 'select', options: ['His₆', 'GST', 'MBP', 'FLAG', 'Strep-II', 'SUMO', 'None (tag-free)'] },
    { key: 'source', label: 'Expression Source', placeholder: 'Select source', type: 'select', options: ['E. coli lysate', 'Mammalian cell lysate', 'Yeast lysate', 'Inclusion bodies', 'Periplasmic fraction', 'Cell culture supernatant'] },
    { key: 'step1', label: 'Capture Step', placeholder: 'Select method', type: 'select', options: ['Ni-NTA affinity', 'Glutathione affinity', 'Amylose affinity', 'Anti-FLAG affinity', 'Strep-Tactin', 'Ion exchange (IEX)', 'Hydrophobic interaction (HIC)'] },
    { key: 'step2', label: 'Polishing Step', placeholder: 'Select method', type: 'select', options: ['Size exclusion (SEC)', 'Ion exchange (IEX)', 'Dialysis', 'Desalting column', 'Ultrafiltration (Amicon)', 'None'] },
    { key: 'lysis', label: 'Lysis Method', placeholder: 'Select method', type: 'select', options: ['Sonication', 'French press', 'Lysozyme + freeze-thaw', 'Detergent (Triton X-100)', 'Mechanical homogenization'] },
    { key: 'elution', label: 'Elution Strategy', placeholder: 'e.g., Imidazole gradient 50-500 mM' },
    { key: 'storageBuffer', label: 'Storage Buffer', placeholder: 'e.g., 20 mM Tris pH 8.0, 150 mM NaCl, 10% glycerol' },
  ],
};

const NN_PARAMS: Record<string, { dH: number; dS: number }> = {
  'AA': { dH: -7.9, dS: -22.2 },
  'TT': { dH: -7.9, dS: -22.2 },
  'AT': { dH: -7.2, dS: -20.4 },
  'TA': { dH: -7.2, dS: -21.3 },
  'CA': { dH: -8.5, dS: -22.7 },
  'TG': { dH: -8.5, dS: -22.7 },
  'GT': { dH: -8.4, dS: -22.4 },
  'AC': { dH: -8.4, dS: -22.4 },
  'CT': { dH: -7.8, dS: -21.0 },
  'AG': { dH: -7.8, dS: -21.0 },
  'GA': { dH: -8.2, dS: -22.2 },
  'TC': { dH: -8.2, dS: -22.2 },
  'CG': { dH: -10.6, dS: -27.2 },
  'GC': { dH: -9.8, dS: -24.4 },
  'GG': { dH: -8.0, dS: -19.9 },
  'CC': { dH: -8.0, dS: -19.9 },
};

const INIT_PARAMS = {
  terminal_GC: { dH: 0, dS: -2.8 },
  terminal_AT: { dH: 0, dS: -2.0 },
  symmetry_correction: { dH: 0, dS: -1.4 },
};

const POLYMERASE_INFO: Record<string, { extension: string; fidelity: string; buffer: string; notes: string }> = {
  'Q5 High-Fidelity': { extension: '30 sec/kb at 72°C', fidelity: '~280× Taq (high)', buffer: 'Q5 Reaction Buffer (provided)', notes: 'Hot-start; ideal for long or difficult templates; GC buffer available for GC-rich targets' },
  'Taq DNA Polymerase': { extension: '1 min/kb at 72°C', fidelity: 'Standard (no proofreading)', buffer: 'Standard Taq Buffer (10×)', notes: 'Adds 3′ A-overhang; suitable for routine PCR and TA cloning' },
  'Phusion HF': { extension: '30 sec/kb at 72°C', fidelity: '~50× Taq (high)', buffer: '5× HF Buffer (provided)', notes: 'Ultra-fast extension; lower buffer salt tolerance for additives' },
  'Phusion GC': { extension: '30 sec/kb at 72°C', fidelity: '~50× Taq (high)', buffer: '5× GC Buffer (provided)', notes: 'Optimized for GC-rich templates (>60% GC content)' },
  'KOD DNA Polymerase': { extension: '30 sec/kb at 72°C', fidelity: '~430× Taq (very high)', buffer: 'KOD Buffer (provided)', notes: 'Excellent fidelity; tolerant to inhibitors; ideal for cloning applications' },
  'Pfu Ultra II': { extension: '1 min/kb at 72°C', fidelity: '~2600× Taq (ultra-high)', buffer: 'Pfu Ultra II Buffer (provided)', notes: 'Highest fidelity; slower extension; best for mutation-sensitive applications' },
  'PrimeSTAR GXL': { extension: '1 min/kb at 68°C', fidelity: '~24× Q5 (very high)', buffer: 'PrimeSTAR GXL Buffer (provided)', notes: 'Excellent for long-range PCR up to 30 kb; high processivity' },
};

function calculateSantaLucia1998(sequence: string, primerConcNM: number = 250): TmResult | null {
  const seq = sequence.toUpperCase().replace(/[^ATGC]/g, '');
  if (seq.length < 4) return null;

  const steps: string[] = [];
  steps.push(`Sequence: 5′-${seq}-3′ (${seq.length} bp)`);

  let totalDH = 0;
  let totalDS = 0;
  const nnCounts: Record<string, number> = {};

  for (let i = 0; i < seq.length - 1; i++) {
    const dinuc = seq.substring(i, i + 2);
    const params = NN_PARAMS[dinuc];
    if (params) {
      totalDH += params.dH;
      totalDS += params.dS;
      nnCounts[dinuc] = (nnCounts[dinuc] || 0) + 1;
    }
  }

  const nnBreakdown = Object.entries(nnCounts)
    .map(([nn, count]) => `${nn}(${count})`)
    .join(', ');
  steps.push(`Dinucleotide stack: ${nnBreakdown}`);
  steps.push(`ΣΔH (stacking) = ${totalDH.toFixed(1)} kcal/mol`);
  steps.push(`ΣΔS (stacking) = ${totalDS.toFixed(1)} cal/(mol·K)`);

  const fivePrime = seq[0];
  const threePrime = seq[seq.length - 1];

  if (fivePrime === 'G' || fivePrime === 'C') {
    totalDH += INIT_PARAMS.terminal_GC.dH;
    totalDS += INIT_PARAMS.terminal_GC.dS;
  } else {
    totalDH += INIT_PARAMS.terminal_AT.dH;
    totalDS += INIT_PARAMS.terminal_AT.dS;
  }
  if (threePrime === 'G' || threePrime === 'C') {
    totalDH += INIT_PARAMS.terminal_GC.dH;
    totalDS += INIT_PARAMS.terminal_GC.dS;
  } else {
    totalDH += INIT_PARAMS.terminal_AT.dH;
    totalDS += INIT_PARAMS.terminal_AT.dS;
  }

  steps.push(`Terminal corrections: 5′-${fivePrime} (${fivePrime === 'G' || fivePrime === 'C' ? 'GC' : 'AT'}), 3′-${threePrime} (${threePrime === 'G' || threePrime === 'C' ? 'GC' : 'AT'})`);

  const isSelfComplementary = seq === seq.split('').reverse().map(c => {
    const comp: Record<string, string> = { A: 'T', T: 'A', G: 'C', C: 'G' };
    return comp[c];
  }).join('');

  if (isSelfComplementary) {
    totalDS += INIT_PARAMS.symmetry_correction.dS;
    steps.push('Self-complementary: symmetry correction applied (ΔS += -1.4)');
  }

  steps.push(`Total ΔH = ${totalDH.toFixed(1)} kcal/mol = ${(totalDH * 1000).toFixed(0)} cal/mol`);
  steps.push(`Total ΔS = ${totalDS.toFixed(2)} cal/(mol·K)`);

  const R = 1.987;
  const C = primerConcNM * 1e-9;
  const tmK = (totalDH * 1000) / (totalDS + R * Math.log(C / 4));
  const tmC = tmK - 273.15;

  steps.push(`Tm = ΔH / (ΔS + R·ln(C/4)) − 273.15`);
  steps.push(`   = ${(totalDH * 1000).toFixed(0)} / (${totalDS.toFixed(2)} + ${R} × ln(${C.toExponential(2)}/4)) − 273.15`);
  steps.push(`   = ${tmK.toFixed(1)} K − 273.15 = ${tmC.toFixed(1)} °C`);

  const gcCount = seq.split('').filter(c => c === 'G' || c === 'C').length;
  const gcContent = (gcCount / seq.length) * 100;
  steps.push(`GC content: ${gcCount}/${seq.length} = ${gcContent.toFixed(1)}%`);

  return { tm: tmC, dH: totalDH, dS: totalDS, gcContent, steps };
}

function buildAIPrompt(typeId: ProtocolTypeId, inputs: Record<string, string>, tmData?: { fwd: TmResult | null; rev: TmResult | null }): string {
  const typeDef = PROTOCOL_TYPES.find(t => t.id === typeId);
  let prompt = `Generate a detailed, step-by-step laboratory protocol for: ${typeDef?.name || typeId}\n\n`;
  prompt += `Parameters:\n`;
  for (const [key, value] of Object.entries(inputs)) {
    if (value) {
      const field = FORM_FIELDS[typeId]?.find(f => f.key === key);
      prompt += `- ${field?.label || key}: ${value}${field?.unit ? ` ${field.unit}` : ''}\n`;
    }
  }

  if (typeId === 'pcr' && tmData) {
    prompt += `\nThermodynamic Analysis (SantaLucia 1998 nearest-neighbor):\n`;
    if (tmData.fwd) {
      prompt += `- Forward primer Tm: ${tmData.fwd.tm.toFixed(1)}°C, ΔH: ${tmData.fwd.dH.toFixed(1)} kcal/mol, ΔS: ${tmData.fwd.dS.toFixed(1)} cal/(mol·K), GC: ${tmData.fwd.gcContent.toFixed(1)}%\n`;
    }
    if (tmData.rev) {
      prompt += `- Reverse primer Tm: ${tmData.rev.tm.toFixed(1)}°C, ΔH: ${tmData.rev.dH.toFixed(1)} kcal/mol, ΔS: ${tmData.rev.dS.toFixed(1)} cal/(mol·K), GC: ${tmData.rev.gcContent.toFixed(1)}%\n`;
    }
    if (tmData.fwd && tmData.rev) {
      const lowerTm = Math.min(tmData.fwd.tm, tmData.rev.tm);
      prompt += `- Recommended annealing temperature: ${Math.round(lowerTm - 5)}°C (lowest Tm − 5°C)\n`;
    }
  }

  prompt += `\nInclude: reaction setup table, step-by-step procedure, thermal cycling program (if applicable), expected results, and troubleshooting table. Use markdown format.`;
  return prompt;
}

function generateLocalProtocol(typeId: ProtocolTypeId, inputs: Record<string, string>): string {
  switch (typeId) {
    case 'pcr': return generatePCR(inputs);
    case 'gel': return generateGel(inputs);
    case 'ligation': return generateLigation(inputs);
    case 'cloning': return generateCloning(inputs);
    case 'transformation': return generateTransformation(inputs);
    case 'kinetics': return generateKinetics(inputs);
    case 'elisa': return generateELISA(inputs);
    case 'western': return generateWestern(inputs);
    case 'cellculture': return generateCellCulture(inputs);
    case 'purification': return generatePurification(inputs);
    default: return '';
  }
}

function generatePCR(inputs: Record<string, string>): string {
  const fwd = inputs.fwdPrimer || 'ATGCGTACGATCGATCGA';
  const rev = inputs.revPrimer || 'TACGCATGCTAGCTAGCT';
  const primerConc = parseFloat(inputs.primerConc) || 250;
  const fwdTm = calculateSantaLucia1998(fwd, primerConc);
  const revTm = calculateSantaLucia1998(rev, primerConc);
  const lowerTm = Math.min(fwdTm?.tm || 60, revTm?.tm || 60);
  const annealingTemp = inputs.annealingTemp || (lowerTm > 0 ? Math.round(lowerTm - 5).toString() : '58');
  const polymerase = inputs.polymerase || 'Q5 High-Fidelity';
  const polyInfo = POLYMERASE_INFO[polymerase] || POLYMERASE_INFO['Q5 High-Fidelity'];
  const cycles = inputs.cycles || '30';
  const ampliconSize = inputs.ampliconSize || '500';
  const extTime = Math.max(30, Math.round(parseInt(ampliconSize) / 1000 * 30));
  const templateType = inputs.templateType || 'Genomic DNA';
  const templateConc = inputs.templateConc || '100';

  const fwdTmDisplay = fwdTm ? fwdTm.tm.toFixed(1) : 'N/A';
  const revTmDisplay = revTm ? revTm.tm.toFixed(1) : 'N/A';
  const fwdGcDisplay = fwdTm ? fwdTm.gcContent.toFixed(1) : 'N/A';
  const revGcDisplay = revTm ? revTm.gcContent.toFixed(1) : 'N/A';

  return `# PCR Protocol — ${polymerase}

## Reaction Setup (50 μL total)

| Component | Volume | Final Conc | Rationale |
|---|---|---|---|
| Template DNA (${templateType}) | — | ${templateConc} ng/μL | Sufficient template for amplification without inhibition |
| 5× ${polymerase.split(' ')[0]} Reaction Buffer | 10 μL | 1× | Optimized ionic strength and pH for polymerase activity |
| dNTPs (10 mM each) | 1 μL | 200 μM each | Balanced dNTPs for efficient extension |
| Forward Primer (10 μM) | 2.5 μL | 0.5 μM | Optimal primer concentration for specificity |
| Reverse Primer (10 μM) | 2.5 μL | 0.5 μM | Matched to forward primer for balanced amplification |
| ${polymerase} | 0.5 μL | — | ${polyInfo.fidelity} fidelity; ${polyInfo.extension} |
| Nuclease-free H₂O | to 50 μL | — | Adjust to final volume |

## Primer Thermodynamic Analysis (SantaLucia 1998)

### Forward Primer: 5′-${fwd}-3′
- **Tm = ${fwdTmDisplay} °C** (nearest-neighbor, ${primerConc} nM primer)
- **GC content: ${fwdGcDisplay}%**
- ΔH = ${fwdTm ? fwdTm.dH.toFixed(1) : 'N/A'} kcal/mol | ΔS = ${fwdTm ? fwdTm.dS.toFixed(1) : 'N/A'} cal/(mol·K)

### Reverse Primer: 5′-${rev}-3′
- **Tm = ${revTmDisplay} °C** (nearest-neighbor, ${primerConc} nM primer)
- **GC content: ${revGcDisplay}%**
- ΔH = ${revTm ? revTm.dH.toFixed(1) : 'N/A'} kcal/mol | ΔS = ${revTm ? revTm.dS.toFixed(1) : 'N/A'} cal/(mol·K)

## Thermal Cycling Program

| Step | Temperature | Time | Cycles | Notes |
|---|---|---|---|---|
| Initial Denaturation | 98°C | 30 sec | 1 | ${polymerase.includes('Phusion') || polymerase.includes('Q5') ? 'Hot-start activation required' : 'Full denaturation of template'} |
| Denaturation | 98°C | 5–10 sec | ${cycles} | Brief denaturation preserves polymerase activity |
| Annealing | ${annealingTemp}°C | 15–30 sec | ${cycles} | Tm − 5°C balances specificity and yield |
| Extension | 72°C | ${extTime} sec | ${cycles} | ${polyInfo.extension} |
| Final Extension | 72°C | 2 min | 1 | Ensures all products are fully extended |
| Hold | 4°C | ∞ | — | Safe storage until retrieval |

## Expected Results
- Amplicon size: ~${ampliconSize} bp (verify on 1.5% agarose gel)
- Expected yield: 100–500 ng/μL for ${cycles} cycles with standard template
- Single sharp band on gel indicates specific amplification

## Troubleshooting

| Problem | Likely Cause | Solution |
|---|---|---|
| No product | Annealing too high / poor primers | Gradient PCR to optimize Ta; redesign primers |
| Multiple bands | Annealing too low | Increase Ta by 2–3°C; use touchdown PCR |
| Smearing | Excess template / too many cycles | Reduce template; decrease cycle number |
| Weak product | Suboptimal Mg²⁺ / low extension time | Titrate MgCl₂ (1–3 mM); increase extension |
| Non-specific high MW | Incomplete denaturation | Verify denaturation temp; add DMSO (2–5%) |

## Notes
- **Why ${annealingTemp}°C?** Calculated as Tm(lowest primer) − 5°C using SantaLucia 1998 nearest-neighbor thermodynamics. This empirically balances specificity and efficiency.
- **Primer concentration:** 0.5 μM is standard; higher concentrations risk primer-dimer artifacts.
- **${polymerase}:** ${polyInfo.notes}
`;
}

function generateGel(inputs: Record<string, string>): string {
  const gelType = inputs.gelType || 'Agarose';
  const gelConc = inputs.gelConc || '1.5';
  const sampleVol = inputs.sampleVol || '10';
  const sizeRange = inputs.sizeRange || '100-3000';
  const stain = inputs.stain || 'SYBR Safe';
  const voltage = inputs.voltage || '120';
  const runTime = inputs.runTime || '45';
  const buffer = inputs.buffer || 'TAE (1×)';

  let gelPrep = '';
  if (gelType.includes('Agarose')) {
    gelPrep = `1. Weigh ${(parseFloat(gelConc) / 100 * 50).toFixed(2)} g agarose powder
2. Add 50 mL ${buffer} in a 250 mL Erlenmeyer flask
3. Microwave for 1–2 min, swirling every 30 sec until fully dissolved (no visible particles)
4. Cool to ~60°C (comfortable to hold flask)
5. Add ${stain} (e.g., SYBR Safe: 1× working concentration)
6. Pour into gel tray with comb; let solidify 20–30 min at room temperature`;
  } else {
    gelPrep = `1. Prepare acrylamide stock at ${gelConc}% (acrylamide:bis = 29:1 or 19:1 as needed)
2. Mix with 1× TBE running buffer
3. Add 10% APS (fresh) and TEMED (catalysts)
4. Pour between glass plates with appropriate comb
5. Polymerize for 30–45 min at room temperature`;
  }

  return `# ${gelType} Gel Electrophoresis Protocol

## Gel Parameters
- **Gel type:** ${gelType} at ${gelConc}%
- **Running buffer:** ${buffer}
- **Stain:** ${stain}
- **Target size range:** ${sizeRange} bp

## Resolution Guide
A ${gelConc}% ${gelType.toLowerCase()} gel resolves fragments in the ${sizeRange} bp range effectively. ${
    parseFloat(gelConc) <= 1 ? 'Lower percentage gels resolve larger fragments (>3 kb) but are more fragile.' :
    parseFloat(gelConc) >= 2 ? 'Higher percentage gels resolve smaller fragments (<500 bp) with better resolution.' :
    'This percentage provides a good balance for the specified size range.'
  }

## Materials
- ${gelType} powder / acrylamide stock
- ${buffer}
- ${stain}
- DNA ladder (e.g., 1 kb Plus or 100 bp ladder, appropriate for ${sizeRange} range)
- Loading dye (6× Gel Loading Buffer or equivalent)
- Gel tray, comb, and electrophoresis tank
- DNA samples

## Procedure

### Gel Preparation
${gelPrep}

### Sample Loading
1. Mix ${sampleVol} μL DNA sample with ${Math.round(parseFloat(sampleVol) / 5)} μL 6× loading dye
2. Pipette DNA ladder in first lane (5 μL recommended)
3. Load each sample in separate lanes, recording the order
4. Include a no-DNA negative control lane if possible

### Electrophoresis
1. Fill tank with enough ${buffer} to cover gel by ~3–5 mm
2. Set power supply to ${voltage} V constant voltage
3. Run for ${runTime} minutes
4. Monitor bromophenol blue dye front migration (should travel ~2/3 of gel)

### Visualization
1. If using in-gel stain: image directly on gel documentation system
2. If using post-stain: submerge gel in staining solution for 15–30 min, then destain in water
3. Document with UV or blue-light transilluminator

## Why ${voltage} V?
Standard agarose gels are run at 5–10 V/cm. At ${voltage} V with a typical ~10 cm gel length, this equals ~${Math.round(parseFloat(voltage) / 10)} V/cm, providing a good balance between resolution and run time. Higher voltages cause band distortion (smiling effect) and heat generation.

## Troubleshooting

| Problem | Cause | Solution |
|---|---|---|
| Bands run too fast | Voltage too high | Reduce voltage; ensure correct buffer |
| Smiling bands | Excess heat | Lower voltage; use fresh buffer; pre-chill buffer |
| Faint bands | Low DNA / stain issue | Load more DNA; verify stain activity |
| Diffuse/smear bands | DNA degradation | Use fresh samples; add RNase if RNA contamination |
| Gel melts | Excessive current | Reduce voltage; verify buffer concentration |
`;
}

function generateLigation(inputs: Record<string, string>): string {
  const vectorName = inputs.vectorName || 'pUC19';
  const vectorSize = inputs.vectorSize || '2700';
  const insertName = inputs.insertName || 'Target insert';
  const insertSize = inputs.insertSize || '720';
  const ratio = inputs.ratio || '3';
  const ligaseType = inputs.ligaseType || 'T4 DNA Ligase';
  const incubation = inputs.incubation || '16°C overnight';
  const dnaAmount = inputs.dnaAmount || '100';

  const totalDna = parseFloat(dnaAmount);
  const vectorFmol = (totalDna * 1000) / (parseFloat(vectorSize) * 650);
  const insertFmol = vectorFmol * parseFloat(ratio);
  const vectorMass = totalDna * (1 / (1 + parseFloat(ratio)));
  const insertMassActual = totalDna * (parseFloat(ratio) / (1 + parseFloat(ratio)));

  return `# Ligation Protocol — ${ligaseType}

## Insert:Vector = ${ratio}:1 (molar ratio)

### Calculated Amounts
| Component | Size (bp) | Amount (ng) | fmol |
|---|---|---|---|
| ${vectorName} (vector) | ${vectorSize} | ${vectorMass.toFixed(1)} | ${vectorFmol.toFixed(1)} |
| ${insertName} (insert) | ${insertSize} | ${insertMassActual.toFixed(1)} | ${insertFmol.toFixed(1)} |
| **Total** | — | ${totalDna} ng | — |

### Rationale for ${ratio}:1 Ratio
A ${ratio}:1 insert:vector molar ratio favors insertion events over self-ligation. The excess insert increases the probability that both ends of the linearized vector encounter insert DNA rather than re-annealing. Ratios from 2:1 to 10:1 are commonly tested; ${ratio}:1 is a strong starting point.

## Materials
- ${vectorName} (gel-purified or PCR-cleaned, ${vectorMass.toFixed(1)} ng)
- ${insertName} DNA fragment (${insertMassActual.toFixed(1)} ng)
- ${ligaseType} (and 10× reaction buffer)
- Nuclease-free water
- 1.5 mL microcentrifuge tube

## Procedure

### Reaction Setup (20 μL)
1. Add ${vectorMass.toFixed(1)} ng ${vectorName} vector
2. Add ${insertMassActual.toFixed(1)} ng ${insertName} insert
3. Add 2 μL 10× ${ligaseType} buffer (final 1×)
4. Add 1 μL ${ligaseType} (typically 400 cohesive-end units)
5. Bring to 20 μL with nuclease-free water
6. Mix gently by pipetting; avoid bubbles
7. Incubate at **${incubation}**

### Important Notes
- **Include controls:** (a) vector-only (no insert) to assess self-ligation background; (b) no-ligase control to confirm insert/vector dependence
- **Heat-inactivate** T4 DNA Ligase at 65°C for 10 min if proceeding to transformation without purification
- If using **Quick Ligase**, follow manufacturer's room-temperature protocol

### Post-Ligation
1. Use 2–5 μL directly in transformation, OR
2. Desalt/purify with a spin column if transformation efficiency is low
3. Store remaining ligation at −20°C

## Troubleshooting

| Problem | Solution |
|---|---|
| No colonies | Verify insert/vector preparation; check ligase activity with control |
| Many colonies (vector-only background) | Ensure complete vector dephosphorylation (CIP/SAP treatment) |
| Wrong insert size | Screen colonies by PCR or restriction digest |
`;
}

function generateCloning(inputs: Record<string, string>): string {
  const strategy = inputs.strategy || 'Gibson Assembly';
  const vector = inputs.vector || 'pET-28a(+)';
  const gene = inputs.gene || 'Target gene';
  const host = inputs.host || 'DH5α';
  const selection = inputs.selection || 'Kanamycin 50 μg/mL';
  const screening = inputs.screening || 'Colony PCR';
  const expression = inputs.expression || 'Bacterial (E. coli)';

  return `# Molecular Cloning Protocol — ${strategy}

## Overview
- **Strategy:** ${strategy}
- **Vector:** ${vector}
- **Insert:** ${gene}
- **Host strain:** ${host}
- **Selection:** ${selection}
- **Screening:** ${screening}
- **Expression system:** ${expression}

## Materials
- ${vector} backbone (linearized)
- ${gene} insert (PCR-amplified or synthesized)
- ${strategy === 'Gibson Assembly' ? 'Gibson Assembly Master Mix (NEB)' : strategy === 'Golden Gate' ? 'BsaI/HF + T4 DNA Ligase' : strategy === 'Restriction/ligation' ? 'Appropriate restriction enzymes + T4 DNA Ligase' : 'Cloning reagents per manufacturer'}
- Competent ${host} cells
- Selection plates: ${selection}
- Colony PCR reagents or miniprep kit

## Procedure

### Step 1: Prepare DNA Fragments
1. Linearize ${vector} by PCR (reverse PCR) or restriction digest
2. Amplify ${gene} with appropriate primers (add homology overlaps if using Gibson/Golden Gate)
3. Gel-purify or PCR-purify both fragments
4. Quantify by Nanodrop/Qubit; verify sizes on gel

### Step 2: Assembly / Ligation
1. Calculate molar amounts (3:1 insert:vector for standard cloning)
2. Set up ${strategy} reaction per manufacturer's protocol
3. Include negative controls (vector-only, no-ligase)

### Step 3: Transformation
1. Transform 2–5 μL assembly product into ${host} competent cells
2. Recover in SOC medium for 45–60 min at 37°C with shaking
3. Plate on ${selection} plates
4. Incubate overnight at 37°C

### Step 4: Screening
1. Pick 6–12 colonies
2. Verify by ${screening.toLowerCase()}
3. Inoculate positive colonies in LB + ${selection}

### Step 5: Verification
1. Sanger sequence the entire insert and junctions
2. Confirm reading frame (if expression construct)
3. Verify absence of PCR-introduced mutations
4. Prepare glycerol stock: 800 μL culture + 200 μL 50% glycerol, store at −80°C

## Timeline
| Day | Activity |
|---|---|
| 1 | DNA preparation, assembly reaction |
| 1–2 | Transformation, plate overnight |
| 2 | Colony screening |
| 3 | Positive clone verification (sequencing) |
| 4 | Glycerol stock + expression test |
`;
}

function generateTransformation(inputs: Record<string, string>): string {
  const cellType = inputs.cellType || 'E. coli DH5α (chemically competent)';
  const method = inputs.method || 'Heat shock (CaCl₂)';
  const dnaType = inputs.dnaType || 'Plasmid';
  const dnaAmount = inputs.dnaAmount || '50';
  const recovery = inputs.recovery || '60';
  const selection = inputs.selection || 'Ampicillin 100 μg/mL';
  const isElectroporation = method.includes('Electroporation');

  return `# Transformation Protocol — ${cellType}

## Method: ${method}

### Parameters
| Parameter | Value | Rationale |
|---|---|---|
| Cell type | ${cellType} | ${cellType.includes('DH5') ? 'Standard cloning strain; endA mutation improves plasmid quality' : cellType.includes('BL21') ? 'Expression strain; T7 RNA polymerase under lacUV5 control' : 'Specialized for this application'} |
| DNA | ${dnaType}, ${dnaAmount} ng | ${dnaType === 'Plasmid' ? 'Circular supercoiled DNA transforms efficiently' : 'Linear DNA requires homologous recombination or lower efficiency'} |
| Recovery | ${recovery} min | Allows expression of antibiotic resistance gene before selection |
| Selection | ${selection} | Eliminates non-transformed cells |

## Materials
- ${cellType} competent cells (thaw on ice)
- ${dnaType} DNA (${dnaAmount} ng)
- SOC or SOB recovery medium
- Selection plates: ${selection}
- ${isElectroporation ? 'Electroporator + 0.1 cm cuvettes' : 'Ice bucket, 37°C water bath'}

## Procedure

### ${isElectroporation ? 'Electroporation' : 'Chemical Transformation (Heat Shock)'}
${isElectroporation ? `1. Thaw competent cells on ice (15–20 min)
2. Add ${dnaAmount} ng DNA to 25–50 μL cells; mix gently
3. Transfer to pre-chilled 0.1 cm gap electroporation cuvette
4. Electroporate: ~1.8 kV, 25 μF, 200 Ω (time constant should be 4–5 ms)
5. Immediately add 950 μL SOC medium; pipette up and down
6. Transfer to 1.5 mL tube` :
`1. Thaw competent cells on ice (15–20 min) — critical for efficiency
2. Add ${dnaAmount} ng ${dnaType} to cells; flick gently to mix
3. Incubate on ice for 30 min (allows DNA to associate with cell membrane)
4. Heat shock at 42°C for exactly 45 sec (thermal imbalance drives DNA uptake)
5. Immediately place on ice for 2 min
6. Add 450 μL SOC medium
7. Recover at 37°C, 220 rpm for ${recovery} min`}

### Plating
1. Plate 100–200 μL on ${selection} plates
2. For high-efficiency: plate entire recovery volume
3. Spread with sterile glass beads or disposable spreader
4. Incubate inverted at 37°C overnight (14–18 hours)

### Expected Results
- **Chemical transformation:** 10⁶–10⁹ CFU/μg with commercial competent cells
- **Electroporation:** 10⁸–10¹⁰ CFU/μg (typically 5–10× higher than chemical)
- ${dnaType === 'Plasmid' ? '10–100 colonies per plate expected with 50 ng plasmid' : 'Fewer colonies expected; linear DNA transforms at lower efficiency'}

## Troubleshooting

| Problem | Solution |
|---|---|
| No colonies | Verify antibiotic; check cells (transform control DNA); ensure cells were not thawed prematurely |
| Lawn of growth | Insufficient antibiotic; degraded plates; check stock concentration |
| Too many colonies | Plate less volume; calculate expected CFU |
| Satellite colonies | Plate too old; beta-lactamase degradation of amp; use carbenicillin instead |
| Low efficiency (electroporation) | Check salt in DNA sample (desalt); verify pulse parameters |
`;
}

function generateKinetics(inputs: Record<string, string>): string {
  const enzyme = inputs.enzyme || 'Target enzyme';
  const substrate = inputs.substrate || 'Target substrate';
  const assayType = inputs.assayType || 'Continuous (spectrophotometric)';
  const wavelength = inputs.wavelength || '340';
  const temperature = inputs.temperature || '25';
  const buffer = inputs.buffer || '50 mM phosphate buffer, pH 7.4';
  const substrateRange = inputs.substrateRange || '0.1–10 mM';
  const readInterval = inputs.readInterval || '30';

  return `# Enzyme Kinetics Protocol — ${enzyme}

## Assay Overview
- **Enzyme:** ${enzyme}
- **Substrate:** ${substrate}
- **Assay type:** ${assayType}
- **Detection:** ${wavelength} nm absorbance
- **Temperature:** ${temperature}°C
- **Buffer:** ${buffer}
- **Substrate range:** ${substrateRange}
- **Read interval:** ${readInterval} sec

## Materials
- Purified ${enzyme} (determine optimal concentration in pilot experiment)
- ${substrate} stock solutions covering ${substrateRange}
- ${buffer}, pre-warmed to ${temperature}°C
- UV-transparent cuvettes or 96-well plate (for plate reader)
- Temperature-controlled spectrophotometer / plate reader set to ${wavelength} nm

## Procedure

### Pre-assay Setup
1. Prepare ${substrate} dilution series: at minimum 8 concentrations spanning ${substrateRange}
2. Pre-warm buffer, substrate solutions, and cuvette holder to ${temperature}°C
3. Prepare enzyme working dilution in cold buffer (keep on ice)

### Kinetic Measurements
1. **Blank:** Buffer + substrate (no enzyme) — subtract from all readings
2. For each substrate concentration:
   a. Add substrate to cuvette/plate well with buffer to final volume
   b. Start reaction by adding enzyme (mix quickly)
   c. Record A${wavelength} every ${readInterval} sec for 2–5 minutes
   d. Determine initial velocity (v₀) from linear phase (first 10–30% of reaction)
3. Run each concentration in **triplicate**
4. Include a zero-substrate control (background rate)

### Data Analysis
1. Calculate v₀ (ΔA/min) for each [S] using the linear initial rate
2. Convert to specific activity: Δε at ${wavelength} nm → μmol/min/mg
3. Plot v₀ vs [S] (Michaelis-Menten curve)
4. Determine Km and Vmax by nonlinear regression: v₀ = Vmax × [S] / (Km + [S])
5. Also plot Lineweaver-Burk and Eadie-Hofstee for verification
6. Report kcat = Vmax / [E]total

### Quality Checks
- Initial rate phase must be linear (R² > 0.98)
- Background rate (no substrate) should be < 5% of maximum rate
- Substrate depletion should be < 10% during measurement period

## Troubleshooting

| Problem | Solution |
|---|---|
| No activity | Check enzyme storage/activity; verify substrate; check buffer pH |
| Nonlinear initial rate | Reduce enzyme concentration; shorter read interval |
| Substrate inhibition visible | Include in kinetic model: v = Vmax[S]/(Km + [S] + [S]²/Ki) |
| High background | Optimize blank; check for non-enzymatic substrate degradation |
| Poor reproducibility | Use multichannel pipette; pre-warm all reagents; increase replicates |
`;
}

function generateELISA(inputs: Record<string, string>): string {
  const antigen = inputs.antigen || 'Target antigen';
  const antigenConc = inputs.antigenConc || '2';
  const primaryAb = inputs.primaryAb || 'Primary antibody';
  const primaryDilution = inputs.primaryDilution || '1:1000';
  const secondaryAb = inputs.secondaryAb || 'HRP-conjugated secondary antibody';
  const secondaryDilution = inputs.secondaryDilution || '1:5000';
  const sampleType = inputs.sampleType || 'Serum';
  const detection = inputs.detection || 'Colorimetric (TMB/H₂O₂)';
  const plateType = inputs.plateType || '96-well (high binding)';

  return `# ELISA Protocol — ${detection}

## Assay Configuration
| Parameter | Value |
|---|---|
| Antigen / Coating | ${antigen}, ${antigenConc} μg/mL |
| Primary Ab | ${primaryAb} (${primaryDilution}) |
| Secondary Ab | ${secondaryAb} (${secondaryDilution}) |
| Sample type | ${sampleType} |
| Detection | ${detection} |
| Plate | ${plateType} |

## Materials
- ${plateType} plate
- ${antigen} (coating antigen/antibody)
- Coating buffer: 0.05 M carbonate-bicarbonate buffer, pH 9.6
- Blocking buffer: 1% BSA in PBS (or 5% non-fat dry milk in PBS-T)
- Wash buffer: PBS-T (0.05% Tween-20 in PBS)
- ${primaryAb} diluted ${primaryDilution} in blocking buffer
- ${secondaryAb} diluted ${secondaryDilution} in blocking buffer
- ${detection.includes('TMB') ? 'TMB substrate solution + Stop solution (2M H₂SO₄)' : detection.includes('Fluor') ? 'Fluorescent substrate (e.g., Amplex Red)' : 'Chemiluminescent substrate (e.g., ECL Plus)'}
- ${sampleType} samples
- Standard curve: serial dilutions of known ${antigen} concentration

## Procedure

### Day 1: Coating (Evening Before)
1. Dilute ${antigen} to ${antigenConc} μg/mL in carbonate-bicarbonate buffer
2. Add 100 μL/well to ${plateType} plate
3. Incubate overnight at 4°C (or 2 hours at 37°C)

### Day 2: Assay
1. **Wash:** 3× with PBS-T (300 μL/well, 30 sec soak each wash)
2. **Block:** Add 200 μL/well blocking buffer; incubate 1 hour at RT
3. **Wash:** 3× with PBS-T
4. **Standards:** Prepare 8-point serial dilution of ${antigen} standard
5. **Samples:** Dilute ${sampleType} in blocking buffer
6. Add 100 μL/well standards and samples in duplicate/triplicate
7. Incubate 2 hours at RT
8. **Wash:** 5× with PBS-T
9. Add 100 μL/well ${primaryAb} (${primaryDilution})
10. Incubate 1 hour at RT
11. **Wash:** 5× with PBS-T
12. Add 100 μL/well ${secondaryAb} (${secondaryDilution})
13. Incubate 1 hour at RT
14. **Wash:** 5× with PBS-T
15. **Detection:** Add 100 μL/well substrate solution
16. Incubate 15–30 min
17. Add 50 μL/well stop solution (for TMB: turns yellow)
18. Read plate at 450 nm (reference: 570 nm) within 30 minutes

### Data Analysis
1. Subtract blank well OD from all values
2. Plot standard curve: OD vs log(concentration)
3. Fit with 4-parameter logistic (4PL) or 5PL regression
4. Interpolate sample concentrations from standard curve
5. Multiply by sample dilution factor

## Troubleshooting

| Problem | Solution |
|---|---|
| High background | Increase wash stringency; optimize blocking; check secondary Ab concentration |
| Low signal | Increase antigen coating; optimize Ab concentrations; verify reagent activity |
| Hook effect | Serially dilute high-concentration samples; ensure standards span expected range |
| Poor standard curve | Prepare fresh dilutions; verify stock concentration; use low-bind tubes |
| Edge effects | Avoid using outermost wells; use plate sealer during incubations |
`;
}

function generateWestern(inputs: Record<string, string>): string {
  const target = inputs.proteinTarget || 'β-actin';
  const mw = inputs.proteinMW || '42';
  const sampleType = inputs.sampleType || 'Whole Cell Lysate';
  const gelType = inputs.gelType || 'SDS-PAGE (reducing)';
  const gelPercent = inputs.gelPercent || '10';
  const transferMethod = inputs.transferMethod || 'Wet transfer (tank)';
  const membrane = inputs.membrane || 'PVDF';
  const primaryAb = inputs.primaryAb || 'Rabbit anti-target';
  const primaryHost = inputs.primaryHost || 'Rabbit';
  const primaryDilution = inputs.primaryDilution || '1:1000';
  const secondaryAb = inputs.secondaryAb || 'HRP-goat anti-rabbit IgG';
  const secondaryDilution = inputs.secondaryDilution || '1:5000';
  const detection = inputs.detection || 'ECL (chemiluminescence)';

  const gelGuide = parseInt(gelPercent) <= 8 ? 'optimal for large proteins (>100 kDa)' :
                   parseInt(gelPercent) <= 12 ? `suitable for ${mw} kDa target` :
                   'optimal for small proteins (<30 kDa)';

  return `# Western Blot Protocol — ${target} (${mw} kDa)

## Experimental Setup
| Parameter | Value |
|---|---|
| Target | ${target}, expected ${mw} kDa |
| Sample | ${sampleType} |
| Gel | ${gelType}, ${gelPercent}% — ${gelGuide} |
| Transfer | ${transferMethod} |
| Membrane | ${membrane} |
| Primary Ab | ${primaryAb} (${primaryDilution}) |
| Secondary Ab | ${secondaryAb} (${secondaryDilution}) |
| Primary host species | ${primaryHost} |
| Detection | ${detection} |

## Materials
- ${sampleType} samples + protein assay (BCA or Bradford)
- Laemmli sample buffer (4×) + β-mercaptoethanol / DTT
- Precision protein ladder (broad range, encompassing ${mw} kDa)
- ${gelPercent}% ${gelType} gel
- Running buffer: Tris-Glycine-SDS
- Transfer buffer: ${transferMethod.includes('Semi') || transferMethod.includes('Dry') ? 'semi-dry transfer buffer' : 'Towbin buffer (25 mM Tris, 192 mM glycine, 20% methanol)'}
- ${membrane} membrane
- Blocking solution: 5% non-fat dry milk in TBST
- ${primaryAb} in blocking buffer at ${primaryDilution}
- ${secondaryAb} in blocking buffer at ${secondaryDilution}
- ${detection} substrate

## Procedure

### 1. Sample Preparation
1. Quantify protein by BCA/Bradford assay
2. Dilute samples to equal concentration (typically 1–5 μg/μL)
3. Add equal volume 2× Laemmli sample buffer
4. Add β-ME to 5% (v/v) or DTT to 50 mM for reducing conditions
5. **Boil at 95°C for 5 minutes**
6. Spin briefly; load immediately or store at −80°C

### 2. SDS-PAGE
1. Assemble gel in running apparatus
2. Load samples: Lane 1: Protein ladder (5–10 μL), Lanes 2+: Samples (20–50 μg protein per lane)
3. Run at **120 V** constant (or 80 V stacking → 120 V resolving)
4. Run until dye front reaches ~1 cm from gel bottom (~60–90 min)
5. **Why ${gelPercent}% gel?** ${gelGuide}. For a ${mw} kDa target, this acrylamide concentration provides optimal resolution.

### 3. Transfer to ${membrane}
${transferMethod.includes('Wet') ? `1. Pre-wet ${membrane} in methanol (15 sec for PVDF; skip for nitrocellulose), then equilibrate in transfer buffer
2. Assemble sandwich: sponge → filter paper → gel → membrane → filter paper → sponge
3. Place in tank with transfer buffer + ice pack
4. Transfer at **100 V for 60–90 min** (or 30 V overnight at 4°C for large proteins)
5. For ${mw} kDa target: 100 V × 60 min is typically sufficient` :
`1. Pre-wet ${membrane} and equilibration filter papers in transfer buffer
2. Assemble cassette: gel on bottom, membrane on top
3. Transfer at 25 V for 7–10 min (iBlot) or per manufacturer specifications`}

### 4. Blocking and Antibody Incubation
1. **Block:** Incubate membrane in 5% milk/TBST for 1 hour at RT
2. **Primary Ab:** Dilute ${primaryAb} to ${primaryDilution} in blocking buffer
3. Incubate 1 hour at RT or **overnight at 4°C** (4°C gives better signal-to-noise)
4. **Wash:** 3× 10 min in TBST with gentle rocking
5. **Secondary Ab:** Dilute ${secondaryAb} to ${secondaryDilution} in blocking buffer
6. Incubate 1 hour at RT
7. **Wash:** 4× 10 min in TBST

### 5. Detection (${detection})
${detection.includes('ECL') ? `1. Mix ECL substrate solutions A + B (1:1)
2. Incubate membrane 1–5 min in substrate
3. Drain excess; wrap in plastic film
4. Image on chemiluminescence imager or expose X-ray film
5. Optimize exposure time (start at 30 sec; avoid saturation)` :
detection.includes('Fluorescent') ? `1. Image directly on fluorescent imager (LI-COR or equivalent)
2. Select appropriate laser channel for secondary antibody fluorophore
3. Fluorescent detection offers wider linear dynamic range than ECL` :
`1. Incubate membrane in colorimetric substrate (BCIP/NBT)
2. Monitor development (bands appear within 5–30 min)
3. Stop reaction in water when bands are visible`}

### 6. Analysis
- Use ImageJ or instrument software for band quantification
- Normalize target to loading control
- Report as fold-change relative to control condition
- Strip and re-probe membrane if needed (mild strip buffer: glycine pH 2.2)

## Troubleshooting

| Problem | Solution |
|---|---|
| No signal | Check antibody concentrations; verify transfer (Ponceau S stain); confirm ECL reagent activity |
| High background | Increase washes (5× 15 min); optimize blocking (use 5% BSA instead of milk); reduce secondary Ab concentration |
| Multiple bands | Ab not specific; use knockdown/knockout as negative control; optimize Ab dilution |
| Smiling bands | Reduce voltage; cool transfer apparatus; ensure even contact |
| Protein not transferring | Verify methanol % (reduce for <20 kDa); check transfer orientation; use lower MW gel |
| Weak signal | Load more protein; increase primary Ab concentration; use overnight incubation at 4°C |
`;
}

function generateCellCulture(inputs: Record<string, string>): string {
  const cellLine = inputs.cellLine || 'HEK293T';
  const medium = inputs.medium || 'DMEM (high glucose)';
  const supplement = inputs.supplement || '10% FBS';
  const passage = inputs.passage || '10';
  const confluence = inputs.confluence || '80';
  const task = inputs.task || 'Routine passaging';
  const vessel = inputs.cultureVessel || 'T-75 flask';

  return `# Cell Culture Protocol — ${cellLine}

## Cell Line Information
| Parameter | Value |
|---|---|
| Cell line | ${cellLine} |
| Medium | ${medium} |
| Supplement | ${supplement} |
| Current passage | ${passage} |
| Current confluence | ${confluence}% |
| Culture vessel | ${vessel} |
| Task | ${task} |

## Growth Conditions
- **Incubator:** 37°C, 5% CO₂, humidified
- **Medium:** ${medium} + ${supplement}
- **Subculture frequency:** Every 2–3 days (when 80–90% confluent)
- **Recommended passage limit:** Passage ${parseInt(passage) + 20}
- **Mycoplasma testing:** Every 4 weeks or before critical experiments

## Materials
- ${cellLine} cells in ${vessel}
- ${medium} (pre-warmed to 37°C)
- ${supplement}
- 0.25% Trypsin-EDTA (or TrypLE for gentler dissociation)
- DPBS (Ca²⁺/Mg²⁺ free)
- Sterile serological pipettes (5, 10, 25 mL)
- Tissue culture hood (BSC II)

## Procedure — ${task}

### Routine Maintenance
1. Inspect cells under microscope: check morphology, confluence, contamination
2. Healthy ${cellLine}: should appear refractile and bright
3. Replace medium every 2–3 days

### ${task === 'Routine passaging' ? `Passaging (Splitting)
1. Aspirate medium from ${vessel}
2. Wash 2× with 5–10 mL DPBS
3. Add trypsin-EDTA (T-25: 1 mL, T-75: 2–3 mL, T-175: 5 mL)
4. Incubate 3–5 min at 37°C
5. Tap flask firmly to dislodge cells
6. Neutralize trypsin: add 3–5× volume of ${medium} + ${supplement}
7. Pipette up and down gently to create single-cell suspension
8. Count cells (hemocytometer or automated counter)
9. Seed at desired density: 5,000–10,000 cells/cm²` :
task === 'Cell freezing' ? `Cryopreservation
1. Harvest cells by trypsinization
2. Count cells; pellet at 300 × g for 5 min
3. Resuspend in freezing medium: 90% FBS + 10% DMSO
4. Aliquot 1 mL into cryovials (5–10 × 10⁶ cells/mL)
5. Place in Mr. Frosty or isopropanol freezing container (−1°C/min)
6. Store at −80°C overnight
7. Transfer to liquid nitrogen within 24 hours` :
task === 'Cell thawing' ? `Thawing Cryopreserved Cells
1. Prepare 10 mL pre-warmed ${medium} in 15 mL conical
2. Thaw vial rapidly in 37°C water bath (1–2 min)
3. When ~80% thawed, transfer to hood
4. Dilute dropwise into pre-warmed medium
5. Centrifuge at 300 × g for 5 min (removes DMSO)
6. Resuspend in fresh ${medium} + ${supplement}
7. Seed in appropriate vessel` :
task === 'Transfection' ? `Transient Transfection
1. Seed cells day before: target 70–80% confluency
2. For Lipofectamine (6-well): dilute 2 μg DNA in 150 μL Opti-MEM; dilute 5 μL Lipofectamine in 150 μL Opti-MEM
3. Combine A + B; incubate 20 min at RT
4. Add 300 μL complex dropwise to well
5. Incubate 4–6 hours at 37°C
6. Replace with complete medium` :
`General Protocol for ${task}
1. Prepare all materials and pre-warm medium
2. Work in tissue culture hood with proper aseptic technique
3. Follow standard operating procedures`}

## Quality Control
- **Morphology check:** Daily under microscope
- **Mycoplasma:** Test every 4 weeks (PCR-based kit)
- **STR profiling:** Authenticate cell line every 3 months
- **Viability:** Trypan blue exclusion (>90% expected for healthy culture)
`;
}

function generatePurification(inputs: Record<string, string>): string {
  const protein = inputs.protein || 'His₆-GFP';
  const tag = inputs.tag || 'His₆';
  const source = inputs.source || 'E. coli lysate';
  const step1 = inputs.step1 || 'Ni-NTA affinity';
  const step2 = inputs.step2 || 'Size exclusion (SEC)';
  const lysis = inputs.lysis || 'Sonication';
  const elution = inputs.elution || 'Imidazole gradient 50–500 mM';
  const storageBuffer = inputs.storageBuffer || '20 mM Tris pH 8.0, 150 mM NaCl, 10% glycerol';

  return `# Protein Purification Protocol — ${protein}

## Purification Strategy
| Parameter | Value |
|---|---|
| Target protein | ${protein} |
| Affinity tag | ${tag} |
| Expression source | ${source} |
| Step 1 (Capture) | ${step1} |
| Step 2 (Polishing) | ${step2} |
| Lysis method | ${lysis} |
| Elution | ${elution} |
| Storage buffer | ${storageBuffer} |

## Overview
A two-step purification strategy:
1. **Capture:** ${step1} — isolates target from bulk contaminants via specific tag interaction
2. **Polishing:** ${step2} — removes aggregates, remaining impurities, and exchange into storage buffer

Expected purity: >90% by SDS-PAGE after two steps

## Materials
### Cell Lysis
- ${source} containing ${protein}
- Lysis buffer: 50 mM sodium phosphate pH 8.0, 300 mM NaCl, 10 mM imidazole, 1 mM PMSF
- ${lysis} equipment
- Protease inhibitor cocktail

### ${step1} (Capture)
- ${tag.includes('His') ? 'Ni-NTA agarose resin' : tag.includes('GST') ? 'Glutathione-Sepharose 4B resin' : tag.includes('MBP') ? 'Amylose resin' : tag.includes('FLAG') ? 'Anti-FLAG M2 agarose' : tag.includes('Strep') ? 'Strep-Tactin XT resin' : 'Affinity resin'}
- Binding buffer: 50 mM sodium phosphate pH 8.0, 300 mM NaCl, 10 mM imidazole
- Wash buffer: 50 mM sodium phosphate pH 8.0, 300 mM NaCl, 30 mM imidazole
- Elution buffer: 50 mM sodium phosphate pH 8.0, 300 mM NaCl, 250–500 mM imidazole

### ${step2} (Polishing)
${step2.includes('Size exclusion') ? `- SEC column: Superdex 200 Increase 10/300 GL
- Running buffer: ${storageBuffer}
- Flow rate: 0.5 mL/min` :
step2.includes('Ion exchange') ? `- Ion exchange column: appropriate for target pI
- Running buffer: ${storageBuffer}
- Elution: NaCl gradient 0–1 M` :
step2.includes('Dialysis') ? `- Dialysis cassette (10 kDa MWCO)
- Dialysis buffer: ${storageBuffer}
- 2× buffer changes, 4°C overnight` :
`- Polishing reagents per selected method`}

## Procedure

### Step 0: Cell Lysis
1. Harvest cells: centrifuge at 4000 × g, 15 min, 4°C
2. Resuspend pellet in lysis buffer (5–10 mL per gram wet cell weight)
3. ${lysis === 'Sonication' ? 'Sonicate on ice: 10 cycles of 10 sec ON / 20 sec OFF at 30% amplitude' :
   lysis === 'French press' ? 'Pass through French press at 15,000–20,000 psi (2 passes)' :
   lysis === 'Lysozyme + freeze-thaw' ? 'Incubate with lysozyme 30 min at 4°C, then freeze-thaw 3×' :
   'Lyse per manufacturer recommendations'}
4. Centrifuge at 15,000 × g, 30 min, 4°C to remove debris
5. Collect supernatant (crude lysate)

### Step 1: ${step1} (Affinity Capture)
1. Equilibrate resin with 5 CV binding buffer
2. Load clarified lysate onto column
3. Wash with 10–20 CV binding buffer
4. Wash with 5–10 CV wash buffer
5. Elute with linear gradient or step elution
6. Collect 1 mL fractions; monitor A₂₈₀
7. Analyze fractions by SDS-PAGE

### Step 2: ${step2} (Polishing)
${step2.includes('Size exclusion') ? `1. Concentrate pooled affinity fractions to 0.5–1 mL
2. Load onto pre-equilibrated SEC column
3. Run at 0.5 mL/min in ${storageBuffer}
4. Pool monomer peak` :
step2.includes('Dialysis') ? `1. Transfer pooled fractions to dialysis cassette
2. Dialyze against 2 L ${storageBuffer} at 4°C
3. Change buffer after 4 hours and overnight` :
`1. Perform ${step2} on pooled affinity fractions
2. Analyze elution fractions by SDS-PAGE`}

### Final Steps
1. Concentrate to desired final concentration
2. Determine concentration by A₂₈₀ or BCA assay
3. Analyze purity by SDS-PAGE (Coomassie stain) — should show >90% single band
4. Aliquot and flash-freeze in liquid nitrogen
5. Store at −80°C

## Quality Assessment

| Check | Method | Acceptance |
|---|---|---|
| Purity | SDS-PAGE (Coomassie) | >90% single band |
| Identity | Western blot / MS | Confirmed |
| Concentration | A₂₈₀ or BCA | Accurate ±5% |
| Aggregation | SEC profile / DLS | <5% aggregates |
| Activity | Functional assay | Specific activity within expected range |
`;
}

function markdownToLatexStub(md: string): string {
  let latex = `\\documentclass[12pt]{article}
\\usepackage[margin=1in]{geometry}
\\usepackage{booktabs}
\\usepackage{longtable}
\\usepackage{hyperref}

\\title{Laboratory Protocol}
\\date{\\today}

\\begin{document}
\\maketitle

`;
  const lines = md.split('\n');
  for (const line of lines) {
    if (line.startsWith('# ')) {
      latex += `\\section{${line.slice(2)}}\n`;
    } else if (line.startsWith('## ')) {
      latex += `\\subsection{${line.slice(3)}}\n`;
    } else if (line.startsWith('### ')) {
      latex += `\\subsubsection{${line.slice(4)}}\n`;
    } else if (line.startsWith('- ')) {
      latex += `\\begin{itemize}\n\\item ${line.slice(2)}\n\\end{itemize}\n`;
    } else if (line.match(/^\d+\.\s/)) {
      latex += `\\begin{enumerate}\n\\item ${line.replace(/^\d+\.\s/, '')}\n\\end{enumerate}\n`;
    } else if (line.startsWith('|')) {
      latex += `% Table line: ${line}\n`;
    } else if (line.trim()) {
      latex += `${line}\n\n`;
    }
  }

  latex += `\\end{document}\n`;
  return latex;
}

function markdownToDocxStub(md: string): string {
  let html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"><title>Protocol</title>
<style>
body { font-family: Calibri, sans-serif; font-size: 11pt; line-height: 1.5; }
h1 { font-size: 18pt; color: #333; border-bottom: 2px solid #f59e0b; }
h2 { font-size: 14pt; color: #555; margin-top: 16pt; }
h3 { font-size: 12pt; color: #666; }
table { border-collapse: collapse; width: 100%; margin: 8pt 0; }
th, td { border: 1px solid #ccc; padding: 4pt 8pt; text-align: left; font-size: 10pt; }
th { background: #f5f5f5; font-weight: bold; }
</style></head><body>
`;

  const lines = md.split('\n');
  for (const line of lines) {
    if (line.startsWith('# ')) {
      html += `<h1>${line.slice(2)}</h1>\n`;
    } else if (line.startsWith('## ')) {
      html += `<h2>${line.slice(3)}</h2>\n`;
    } else if (line.startsWith('### ')) {
      html += `<h3>${line.slice(4)}</h3>\n`;
    } else if (line.startsWith('|')) {
      const cells = line.split('|').filter(c => c.trim()).map(c => c.trim());
      if (cells.every(c => c.match(/^[-:]+$/))) continue;
      const tag = cells.every(c => c.match(/^[A-Z]/)) ? 'th' : 'td';
      html += `<tr>${cells.map(c => `<${tag}>${c}</${tag}>`).join('')}</tr>\n`;
    } else if (line.startsWith('- ')) {
      html += `<p>&bull; ${line.slice(2)}</p>\n`;
    } else if (line.match(/^\d+\.\s/)) {
      html += `<p>${line}</p>\n`;
    } else if (line.trim()) {
      html += `<p>${line}</p>\n`;
    }
  }

  html += `</body></html>`;
  return html;
}

function downloadFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function ProtocolsPage() {
  const [view, setView] = useState<'select' | 'form' | 'result'>('select');
  const [selectedType, setSelectedType] = useState<ProtocolTypeId | null>(null);
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [protocol, setProtocol] = useState('');
  const [history, setHistory] = useState<ProtocolHistoryEntry[]>(() => {
    try {
      const stored = localStorage.getItem('quanticle_protocol_history');
      return stored ? JSON.parse(stored) : [];
    } catch { return []; }
  });
  const [showHistory, setShowHistory] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showTmDetails, setShowTmDetails] = useState<'fwd' | 'rev' | null>(null);
  const [generating, setGenerating] = useState(false);

  const saveHistory = useCallback((entries: ProtocolHistoryEntry[]) => {
    setHistory(entries);
    try { localStorage.setItem('quanticle_protocol_history', JSON.stringify(entries)); } catch { /* ignore */ }
  }, []);

  const currentType = useMemo(() => PROTOCOL_TYPES.find(t => t.id === selectedType), [selectedType]);
  const fields = useMemo(() => selectedType ? FORM_FIELDS[selectedType] || [] : [], [selectedType]);

  const fwdTmResult = useMemo(() => {
    if (selectedType !== 'pcr' || !inputs.fwdPrimer) return null;
    return calculateSantaLucia1998(inputs.fwdPrimer, parseFloat(inputs.primerConc) || 250);
  }, [selectedType, inputs.fwdPrimer, inputs.primerConc]);

  const revTmResult = useMemo(() => {
    if (selectedType !== 'pcr' || !inputs.revPrimer) return null;
    return calculateSantaLucia1998(inputs.revPrimer, parseFloat(inputs.primerConc) || 250);
  }, [selectedType, inputs.revPrimer, inputs.primerConc]);

  const handleSelectType = (typeId: ProtocolTypeId) => {
    setSelectedType(typeId);
    setInputs({});
    setView('form');
  };

  const handleGenerate = async () => {
    if (!selectedType) return;
    setGenerating(true);

    const tmData = selectedType === 'pcr' ? { fwd: fwdTmResult, rev: revTmResult } : undefined;

    try {
      const res = await fetch('/api/ai/protocol', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: selectedType,
          inputs,
          prompt: buildAIPrompt(selectedType, inputs, tmData),
        }),
      });

      let result = '';
      if (res.ok) {
        const data = await res.json();
        result = data.protocol || '';
      }

      if (!result) {
        result = generateLocalProtocol(selectedType, inputs);
      }

      setProtocol(result);
      const entry: ProtocolHistoryEntry = {
        id: Date.now().toString(),
        type: selectedType,
        typeName: currentType?.name || selectedType,
        inputs: { ...inputs },
        protocol: result,
        timestamp: Date.now(),
      };
      saveHistory([entry, ...history].slice(0, 20));
      setView('result');
    } catch {
      const result = generateLocalProtocol(selectedType, inputs);
      setProtocol(result);
      const entry: ProtocolHistoryEntry = {
        id: Date.now().toString(),
        type: selectedType,
        typeName: currentType?.name || selectedType,
        inputs: { ...inputs },
        protocol: result,
        timestamp: Date.now(),
      };
      saveHistory([entry, ...history].slice(0, 20));
      setView('result');
    } finally {
      setGenerating(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(protocol);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* ignore */ }
  };

  const handleExportLatex = () => {
    const latex = markdownToLatexStub(protocol);
    downloadFile(latex, `protocol_${selectedType || 'export'}.tex`, 'application/x-tex');
  };

  const handleExportWord = () => {
    const docx = markdownToDocxStub(protocol);
    downloadFile(docx, `protocol_${selectedType || 'export'}.doc`, 'application/msword');
  };

  const handleHistorySelect = (entry: ProtocolHistoryEntry) => {
    setSelectedType(entry.type);
    setInputs(entry.inputs);
    setProtocol(entry.protocol);
    setView('result');
    setShowHistory(false);
  };

  const handleHistoryDelete = (id: string) => {
    saveHistory(history.filter(h => h.id !== id));
  };

  if (view === 'select') {
    return (
      <div className="max-w-6xl">
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-white mb-2">Protocol Generator</h1>
            <p className="text-zinc-400">Generate detailed laboratory protocols with SantaLucia 1998 Tm calculations and scientific rationale.</p>
          </div>
          {history.length > 0 && (
            <button
              onClick={() => setShowHistory(!showHistory)}
              className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl text-sm font-medium flex items-center gap-2 transition-colors"
            >
              <Clock size={16} /> History ({history.length})
              {showHistory ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
          )}
        </div>

        {showHistory && history.length > 0 && (
          <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-6 mb-6">
            <h3 className="text-sm font-semibold text-zinc-400 uppercase tracking-wide mb-4">Recent Protocols</h3>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {history.map(entry => (
                <div key={entry.id} className="flex items-center justify-between p-3 bg-zinc-800/50 rounded-lg hover:bg-zinc-800 transition-colors group">
                  <button onClick={() => handleHistorySelect(entry)} className="flex-1 text-left">
                    <span className="text-sm text-white font-medium">{entry.typeName}</span>
                    <span className="text-xs text-zinc-500 ml-3">{new Date(entry.timestamp).toLocaleDateString()} {new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </button>
                  <button
                    onClick={() => handleHistoryDelete(entry.id)}
                    className="text-zinc-600 hover:text-rose-400 transition-colors opacity-0 group-hover:opacity-100"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {PROTOCOL_TYPES.map(type => {
            const Icon = type.icon;
            return (
              <button
                key={type.id}
                onClick={() => handleSelectType(type.id)}
                className="group relative p-6 bg-zinc-900/50 border border-zinc-800 rounded-2xl text-left hover:border-amber-500/30 hover:bg-zinc-900/80 transition-all duration-200"
              >
                <div className={`w-12 h-12 rounded-xl ${type.accentBg} flex items-center justify-center mb-4 group-hover:scale-110 transition-transform`}>
                  <Icon size={24} className={type.color} />
                </div>
                <h3 className="text-lg font-semibold text-white mb-2">{type.name}</h3>
                <p className="text-sm text-zinc-400 leading-relaxed">{type.description}</p>
                <div className="mt-4 flex items-center text-amber-400 text-sm font-medium opacity-0 group-hover:opacity-100 transition-opacity">
                  Generate <ArrowRight size={14} className="ml-1" />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (view === 'form' && currentType) {
    const TypeIcon = currentType.icon;
    return (
      <div className="max-w-3xl">
        <button
          onClick={() => setView('select')}
          className="flex items-center text-zinc-400 hover:text-white text-sm mb-6 transition-colors"
        >
          <ChevronLeft size={16} className="mr-1" /> Back to protocols
        </button>

        <div className="flex items-center gap-4 mb-8">
          <div className={`w-14 h-14 rounded-xl ${currentType.accentBg} flex items-center justify-center`}>
            <TypeIcon size={28} className={currentType.color} />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white">{currentType.name}</h1>
            <p className="text-sm text-zinc-400">{currentType.description}</p>
          </div>
        </div>

        <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-6">
          <h3 className="text-sm font-semibold text-zinc-400 uppercase tracking-wide mb-6 flex items-center gap-2">
            <FlaskRound size={14} /> Protocol Parameters
          </h3>

          <div className="space-y-5">
            {fields.map(field => (
              <div key={field.key}>
                <label className="block text-sm font-medium text-zinc-300 mb-1.5">
                  {field.label}
                  {field.unit && <span className="text-zinc-500 font-normal ml-1">({field.unit})</span>}
                </label>
                {field.helpText && (
                  <p className="text-xs text-zinc-500 mb-1.5">{field.helpText}</p>
                )}
                {field.type === 'select' && field.options ? (
                  <select
                    value={inputs[field.key] || ''}
                    onChange={e => setInputs({ ...inputs, [field.key]: e.target.value })}
                    className="w-full px-4 py-2.5 bg-zinc-800 border border-zinc-700 rounded-lg text-white text-sm focus:outline-none focus:border-amber-500/50 transition-colors"
                  >
                    <option value="">{field.placeholder}</option>
                    {field.options.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                  </select>
                ) : (
                  <input
                    type={field.type === 'number' ? 'number' : 'text'}
                    value={inputs[field.key] || ''}
                    onChange={e => setInputs({ ...inputs, [field.key]: e.target.value })}
                    placeholder={field.placeholder}
                    className="w-full px-4 py-2.5 bg-zinc-800 border border-zinc-700 rounded-lg text-white text-sm placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/50 transition-colors font-mono"
                  />
                )}

                {selectedType === 'pcr' && field.key === 'fwdPrimer' && inputs.fwdPrimer && fwdTmResult && (
                  <div className="mt-2 p-3 bg-amber-500/5 border border-amber-500/20 rounded-lg">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Calculator size={14} className="text-amber-400" />
                        <span className="text-sm text-amber-300 font-medium">Tm = {fwdTmResult.tm.toFixed(1)} °C</span>
                        <span className="text-xs text-zinc-500">GC: {fwdTmResult.gcContent.toFixed(0)}%</span>
                        <span className="text-xs text-zinc-600">ΔH: {fwdTmResult.dH.toFixed(1)} kcal/mol</span>
                        <span className="text-xs text-zinc-600">ΔS: {fwdTmResult.dS.toFixed(1)} cal/(mol·K)</span>
                      </div>
                      <button
                        onClick={() => setShowTmDetails(showTmDetails === 'fwd' ? null : 'fwd')}
                        className="text-xs text-amber-400 hover:text-amber-300 flex items-center gap-1"
                      >
                        {showTmDetails === 'fwd' ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                        {showTmDetails === 'fwd' ? 'Hide' : 'Show'} steps
                      </button>
                    </div>
                    {showTmDetails === 'fwd' && (
                      <div className="mt-2 text-xs text-zinc-400 font-mono space-y-0.5">
                        {fwdTmResult.steps.map((step, i) => (
                          <div key={i}>{step}</div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {selectedType === 'pcr' && field.key === 'revPrimer' && inputs.revPrimer && revTmResult && (
                  <div className="mt-2 p-3 bg-amber-500/5 border border-amber-500/20 rounded-lg">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Calculator size={14} className="text-amber-400" />
                        <span className="text-sm text-amber-300 font-medium">Tm = {revTmResult.tm.toFixed(1)} °C</span>
                        <span className="text-xs text-zinc-500">GC: {revTmResult.gcContent.toFixed(0)}%</span>
                        <span className="text-xs text-zinc-600">ΔH: {revTmResult.dH.toFixed(1)} kcal/mol</span>
                        <span className="text-xs text-zinc-600">ΔS: {revTmResult.dS.toFixed(1)} cal/(mol·K)</span>
                      </div>
                      <button
                        onClick={() => setShowTmDetails(showTmDetails === 'rev' ? null : 'rev')}
                        className="text-xs text-amber-400 hover:text-amber-300 flex items-center gap-1"
                      >
                        {showTmDetails === 'rev' ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                        {showTmDetails === 'rev' ? 'Hide' : 'Show'} steps
                      </button>
                    </div>
                    {showTmDetails === 'rev' && (
                      <div className="mt-2 text-xs text-zinc-400 font-mono space-y-0.5">
                        {revTmResult.steps.map((step, i) => (
                          <div key={i}>{step}</div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          {selectedType === 'pcr' && fwdTmResult && revTmResult && (
            <div className="mt-6 p-4 bg-zinc-800/50 border border-zinc-700 rounded-xl">
              <div className="flex items-center gap-2 mb-2">
                <Info size={14} className="text-amber-400" />
                <span className="text-sm font-medium text-white">Annealing Temperature Recommendation</span>
              </div>
              <p className="text-sm text-zinc-400">
                Based on SantaLucia 1998 nearest-neighbor Tm values:{' '}
                <span className="text-amber-300 font-mono font-medium">
                  Ta = {Math.round(Math.min(fwdTmResult.tm, revTmResult.tm) - 5)}°C
                </span>
                {' '}(lowest Tm − 5°C). This empirically optimizes specificity and yield.
              </p>
            </div>
          )}

          <div className="mt-8 flex gap-3">
            <button
              onClick={handleGenerate}
              disabled={generating}
              className="flex-1 px-6 py-3 bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-zinc-950 font-semibold rounded-xl transition-colors flex items-center justify-center gap-2"
            >
              {generating ? <Loader2 size={18} className="animate-spin" /> : <FlaskConical size={18} />}
              {generating ? 'Generating...' : 'Generate Protocol'}
            </button>
            <button
              onClick={() => setView('select')}
              className="px-6 py-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-medium rounded-xl transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (view === 'result') {
    return (
      <div className="max-w-4xl">
        <div className="flex items-center justify-between mb-6">
          <button
            onClick={() => setView('form')}
            className="flex items-center text-zinc-400 hover:text-white text-sm transition-colors"
          >
            <ChevronLeft size={16} className="mr-1" /> Edit parameters
          </button>
          <div className="flex items-center gap-2">
            <button
              onClick={handleCopy}
              className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-medium rounded-lg transition-colors flex items-center gap-1.5"
            >
              {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
              {copied ? 'Copied!' : 'Copy'}
            </button>
            <button
              onClick={handleExportLatex}
              className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-medium rounded-lg transition-colors flex items-center gap-1.5"
            >
              <FileText size={14} /> LaTeX
            </button>
            <button
              onClick={handleExportWord}
              className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-medium rounded-lg transition-colors flex items-center gap-1.5"
            >
              <Download size={14} /> Word
            </button>
            <button
              onClick={() => { setView('form'); }}
              className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-medium rounded-lg transition-colors flex items-center gap-1.5"
            >
              <RotateCcw size={14} /> Regenerate
            </button>
          </div>
        </div>

        <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-8">
          <div className="prose prose-invert prose-sm max-w-none">
            <div className="text-zinc-300 whitespace-pre-wrap font-mono text-sm leading-relaxed">{protocol}</div>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between text-xs text-zinc-500">
          <span>Generated {new Date().toLocaleString()}</span>
          <span>{currentType?.name} Protocol</span>
        </div>
      </div>
    );
  }

  return null;
}
