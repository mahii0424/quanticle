'use client';

import { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import {
  BarChart, Bar, LineChart, Line, AreaChart, Area,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
  ScatterChart, Scatter, Cell, ReferenceLine,
} from 'recharts';
import * as Papa from 'papaparse';

type SimTab = 'power' | 'sir' | 'mm' | 'bootstrap' | 'sensitivity';

const tooltipStyle = { backgroundColor: '#18181b', border: '1px solid #3f3f46', borderRadius: '12px', fontSize: '12px', color: '#e4e4e7' };

function StatCard({ label, value, sub, accent = 'cyan' }: { label: string; value: string; sub?: string; accent?: string }) {
  const colors: Record<string, string> = {
    cyan: 'from-cyan-500/10 to-cyan-500/5 border-cyan-500/20 text-cyan-400',
    emerald: 'from-emerald-500/10 to-emerald-500/5 border-emerald-500/20 text-emerald-400',
    violet: 'from-violet-500/10 to-violet-500/5 border-violet-500/20 text-violet-400',
    amber: 'from-amber-500/10 to-amber-500/5 border-amber-500/20 text-amber-400',
    rose: 'from-rose-500/10 to-rose-500/5 border-rose-500/20 text-rose-400',
  };
  return (
    <div className={`bg-gradient-to-br ${colors[accent] || colors.cyan} border rounded-xl p-4`}>
      <p className="text-[11px] font-medium text-zinc-400 uppercase tracking-wider mb-1">{label}</p>
      <p className={`text-xl font-bold font-mono ${colors[accent]?.split(' ').pop() || 'text-cyan-400'}`}>{value}</p>
      {sub && <p className="text-[11px] text-zinc-500 mt-0.5">{sub}</p>}
    </div>
  );
}

function Slider({ label, value, min, max, step, onChange, unit, accent = 'text-cyan-400' }: {
  label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; unit?: string; accent?: string;
}) {
  return (
    <div>
      <label className="block text-[11px] font-medium text-zinc-400 mb-1.5 uppercase tracking-wider">{label}</label>
      <input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(parseFloat(e.target.value))} className="w-full accent-cyan-500" />
      <span className={`text-sm font-mono ${accent}`}>{typeof value === 'number' && value % 1 !== 0 ? value.toFixed(step < 0.01 ? 3 : 2) : value}{unit && <span className="text-zinc-500 ml-1">{unit}</span>}</span>
    </div>
  );
}

export default function SimulationPage() {
  const [activeTab, setActiveTab] = useState<SimTab>('power');

  const tabs: { key: SimTab; label: string; icon: string }[] = [
    { key: 'power', label: 'Power Analysis', icon: '⚡' },
    { key: 'sir', label: 'SIR / SEIR', icon: '🦠' },
    { key: 'mm', label: 'Michaelis-Menten', icon: '🧪' },
    { key: 'bootstrap', label: 'Bootstrap', icon: '📊' },
    { key: 'sensitivity', label: 'Sensitivity', icon: '🎯' },
  ];

  return (
    <div className="max-w-7xl">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white mb-2 tracking-tight">Simulation Studio</h1>
        <p className="text-zinc-400 text-sm">Monte Carlo simulations, epidemiological models, enzyme kinetics, and statistical resampling.</p>
      </div>

      <div className="flex gap-1 mb-8 bg-zinc-900/60 border border-zinc-800/60 rounded-xl p-1 w-fit backdrop-blur-sm">
        {tabs.map(tab => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
              activeTab === tab.key
                ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 shadow-lg shadow-cyan-500/5'
                : 'text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/40'
            }`}
          >
            <span className="mr-1.5">{tab.icon}</span>{tab.label}
          </button>
        ))}
      </div>

      <div className="transition-all duration-300">
        {activeTab === 'power' && <PowerAnalysis />}
        {activeTab === 'sir' && <SIRModel />}
        {activeTab === 'mm' && <MichaelisMenten />}
        {activeTab === 'bootstrap' && <BootstrapAnalysis />}
        {activeTab === 'sensitivity' && <SensitivityAnalysis />}
      </div>
    </div>
  );
}

/* ────────────────────────────────────────────────
   1. POWER ANALYSIS
   ──────────────────────────────────────────────── */
function PowerAnalysis() {
  const [effectSize, setEffectSize] = useState(0.5);
  const [alpha, setAlpha] = useState(0.05);
  const [targetPower, setTargetPower] = useState(0.8);
  const [mcRunning, setMcRunning] = useState(false);
  const [mcProgress, setMcProgress] = useState(0);
  const [mcResults, setMcResults] = useState<number[]>([]);
  const rafRef = useRef<number>(0);

  const requiredN = useMemo(() => {
    const zA = qNorm(1 - alpha / 2);
    const zB = qNorm(targetPower);
    return Math.ceil(Math.pow((zA + zB) / effectSize, 2));
  }, [effectSize, alpha, targetPower]);

  const powerCurve = useMemo(() => {
    const zA = qNorm(1 - alpha / 2);
    const results = [];
    for (let n = 10; n <= Math.max(300, requiredN + 50); n += 2) {
      const ncp = effectSize * Math.sqrt(n);
      const achievedPower = normalCDF(ncp - zA);
      results.push({ n, power: +achievedPower.toFixed(4), target: targetPower });
    }
    return results;
  }, [effectSize, alpha, targetPower, requiredN]);

  const achievedPower = useMemo(() => {
    const zA = qNorm(1 - alpha / 2);
    const ncp = effectSize * Math.sqrt(requiredN);
    return +normalCDF(ncp - zA).toFixed(4);
  }, [effectSize, alpha, requiredN]);

  const runMonteCarlo = useCallback(() => {
    setMcRunning(true);
    setMcProgress(0);
    setMcResults([]);
    const totalSims = 1000;
    const n = requiredN;
    const pValues: number[] = [];
    let done = 0;
    const batchSize = 50;

    const step = () => {
      const end = Math.min(done + batchSize, totalSims);
      for (let i = done; i < end; i++) {
        const group1 = Array.from({ length: n }, () => randn());
        const group2 = Array.from({ length: n }, () => randn() + effectSize);
        const t = tTest(group1, group2);
        pValues.push(t);
      }
      done = end;
      setMcProgress(Math.round((done / totalSims) * 100));
      if (done < totalSims) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        setMcResults(pValues);
        setMcRunning(false);
      }
    };
    rafRef.current = requestAnimationFrame(step);
  }, [requiredN, effectSize]);

  useEffect(() => () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); }, []);

  const pDistData = useMemo(() => {
    if (mcResults.length === 0) return [];
    const bins = Array.from({ length: 20 }, (_, i) => ({
      bin: +((i * 0.05)).toFixed(2),
      label: `${(i * 0.05).toFixed(2)}`,
      count: 0,
    }));
    mcResults.forEach(p => {
      const idx = Math.min(Math.floor(p / 0.05), 19);
      bins[idx].count++;
    });
    return bins;
  }, [mcResults]);

  const mcSigRate = useMemo(() => {
    if (mcResults.length === 0) return 0;
    return +(mcResults.filter(p => p < alpha).length / mcResults.length * 100).toFixed(1);
  }, [mcResults, alpha]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Required N / group" value={requiredN.toString()} sub="two-sample t-test" accent="cyan" />
        <StatCard label="Achieved Power" value={achievedPower.toFixed(3)} sub={`at n=${requiredN}`} accent="emerald" />
        <StatCard label="Target Power" value={targetPower.toFixed(2)} accent="violet" />
        <StatCard label="Effect Size" value={effectSize.toFixed(2)} sub="Cohen's d" accent="amber" />
      </div>

      <div className="bg-zinc-900/50 border border-zinc-800/60 rounded-2xl p-6 backdrop-blur-sm">
        <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider mb-5">Parameters</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          <Slider label="Effect Size (Cohen's d)" value={effectSize} min={0.1} max={2} step={0.05} onChange={setEffectSize} />
          <Slider label="Alpha (Significance)" value={alpha} min={0.01} max={0.1} step={0.005} onChange={setAlpha} />
          <Slider label="Target Power" value={targetPower} min={0.5} max={0.99} step={0.01} onChange={setTargetPower} />
        </div>
      </div>

      <div className="bg-zinc-900/50 border border-zinc-800/60 rounded-2xl p-6 backdrop-blur-sm">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider">Power Curve</h3>
          <button
            onClick={runMonteCarlo}
            disabled={mcRunning}
            className="px-4 py-2 bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 text-xs font-semibold rounded-lg hover:bg-cyan-500/25 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {mcRunning ? `Running... ${mcProgress}%` : 'Run Monte Carlo (n=1000)'}
          </button>
        </div>

        {mcRunning && (
          <div className="mb-4 h-2 bg-zinc-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-cyan-500 to-emerald-500 rounded-full transition-all duration-200 ease-out"
              style={{ width: `${mcProgress}%` }}
            />
          </div>
        )}

        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={powerCurve}>
            <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
            <XAxis dataKey="n" stroke="#71717a" fontSize={11} label={{ value: 'Sample Size (n)', position: 'insideBottom', offset: -5, fill: '#71717a', fontSize: 11 }} />
            <YAxis stroke="#71717a" fontSize={11} domain={[0, 1]} label={{ value: 'Power', angle: -90, position: 'insideLeft', fill: '#71717a', fontSize: 11 }} />
            <Tooltip contentStyle={tooltipStyle} />
            <ReferenceLine y={targetPower} stroke="#8b5cf6" strokeDasharray="6 4" strokeWidth={1.5} label={{ value: `Target: ${targetPower}`, fill: '#8b5cf6', fontSize: 10, position: 'right' }} />
            <Line type="monotone" dataKey="power" stroke="#06b6d4" strokeWidth={2.5} dot={false} name="Achieved Power" />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {mcResults.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-zinc-900/50 border border-zinc-800/60 rounded-2xl p-6 backdrop-blur-sm">
            <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider mb-4">P-Value Distribution (Monte Carlo)</h3>
            <div className="grid grid-cols-2 gap-3 mb-4">
              <StatCard label="Significant (p < α)" value={`${mcSigRate}%`} sub={`${mcResults.filter(p => p < alpha).length} / ${mcResults.length}`} accent="emerald" />
              <StatCard label="Simulations" value="1,000" sub={`n=${requiredN} per group`} accent="cyan" />
            </div>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={pDistData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                <XAxis dataKey="label" stroke="#71717a" fontSize={10} label={{ value: 'p-value', position: 'insideBottom', offset: -5, fill: '#71717a', fontSize: 11 }} />
                <YAxis stroke="#71717a" fontSize={11} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" fill="#06b6d4" radius={[3, 3, 0, 0]} name="Count" />
                <ReferenceLine x={alpha.toFixed(3)} stroke="#ef4444" strokeDasharray="4 4" />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="bg-zinc-900/50 border border-zinc-800/60 rounded-2xl p-6 backdrop-blur-sm">
            <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider mb-4">Cumulative Power (MC)</h3>
            <ResponsiveContainer width="100%" height={300}>
              <AreaChart data={(() => {
                const sorted = [...mcResults].sort((a, b) => a - b);
                return sorted.map((p, i) => ({ p: +p.toFixed(4), cumPower: +((i + 1) / sorted.length).toFixed(4) }));
              })()}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                <XAxis dataKey="p" stroke="#71717a" fontSize={11} label={{ value: 'p-value', position: 'insideBottom', offset: -5, fill: '#71717a', fontSize: 11 }} />
                <YAxis stroke="#71717a" fontSize={11} domain={[0, 1]} label={{ value: 'Cumulative', angle: -90, position: 'insideLeft', fill: '#71717a', fontSize: 11 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <ReferenceLine x={alpha} stroke="#ef4444" strokeDasharray="4 4" label={{ value: 'α', fill: '#ef4444', fontSize: 10 }} />
                <Area type="monotone" dataKey="cumPower" stroke="#10b981" fill="#10b981" fillOpacity={0.15} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}

/* ────────────────────────────────────────────────
   2. SIR / SEIR MODEL
   ──────────────────────────────────────────────── */
function SIRModel() {
  const [beta, setBeta] = useState(0.3);
  const [gamma, setGamma] = useState(0.1);
  const [initialI, setInitialI] = useState(0.01);
  const [modelType, setModelType] = useState<'SIR' | 'SEIR'>('SIR');
  const [compareMode, setCompareMode] = useState(false);
  const [beta2, setBeta2] = useState(0.15);

  const runSimulation = useCallback((b: number, g: number, i0: number, type: 'SIR' | 'SEIR', days: number) => {
    const dt = 0.1;
    let S = 1 - i0, I = i0, R = 0, E = 0;
    const sigma = 0.2;
    const results: { day: number; S: number; I: number; R: number; E: number }[] = [];
    let peakI = 0, peakDay = 0;

    for (let t = 0; t <= days; t += dt) {
      if (t % 1 < dt) {
        results.push({ day: Math.round(t), S: +(S * 100).toFixed(3), I: +(I * 100).toFixed(3), R: +(R * 100).toFixed(3), E: +(E * 100).toFixed(3) });
      }
      if (I > peakI) { peakI = I; peakDay = Math.round(t); }
      if (type === 'SEIR') {
        const dS = -b * S * I * dt;
        const dE = (b * S * I - sigma * E) * dt;
        const dI = (sigma * E - g * I) * dt;
        const dR = g * I * dt;
        S += dS; E += dE; I += dI; R += dR;
      } else {
        const dS = -b * S * I * dt;
        const dI = (b * S * I - g * I) * dt;
        const dR = g * I * dt;
        S += dS; I += dI; R += dR;
      }
    }
    const finalSize = +(R * 100).toFixed(2);
    return { results, peakDay, peakI: +(peakI * 100).toFixed(2), finalSize };
  }, []);

  const primary = useMemo(() => runSimulation(beta, gamma, initialI, modelType, 200), [beta, gamma, initialI, modelType, runSimulation]);
  const secondary = useMemo(() => compareMode ? runSimulation(beta2, gamma, initialI, modelType, 200) : null, [compareMode, beta2, gamma, initialI, modelType, runSimulation]);

  const R0 = +(beta / gamma).toFixed(2);
  const R0_2 = compareMode ? +(beta2 / gamma).toFixed(2) : null;

  const mergedData = useMemo(() => {
    if (!secondary) return primary.results;
    return primary.results.map((d, i) => ({
      ...d,
      I2: secondary.results[i]?.I ?? 0,
      R2: secondary.results[i]?.R ?? 0,
    }));
  }, [primary, secondary]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="R₀" value={R0.toString()} sub={R0 > 1 ? 'Epidemic likely' : 'Below threshold'} accent={R0 > 1 ? 'rose' : 'emerald'} />
        <StatCard label="Peak Infection" value={`${primary.peakI}%`} sub={`Day ${primary.peakDay}`} accent="amber" />
        <StatCard label="Final Epidemic Size" value={`${primary.finalSize}%`} sub="total attacked" accent="violet" />
        <StatCard label="Recovery Period" value={`${(1 / gamma).toFixed(0)} days`} sub={`γ = ${gamma}`} accent="cyan" />
      </div>

      <div className="bg-zinc-900/50 border border-zinc-800/60 rounded-2xl p-6 backdrop-blur-sm">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider">Model Parameters</h3>
          <label className="flex items-center gap-2 cursor-pointer">
            <span className="text-xs text-zinc-400">Compare mode</span>
            <div className={`relative w-10 h-5 rounded-full transition-colors ${compareMode ? 'bg-cyan-500/30' : 'bg-zinc-700'}`} onClick={() => setCompareMode(!compareMode)}>
              <div className={`absolute top-0.5 w-4 h-4 rounded-full transition-all ${compareMode ? 'left-5.5 bg-cyan-400' : 'left-0.5 bg-zinc-400'}`} style={{ left: compareMode ? '22px' : '2px' }} />
            </div>
          </label>
        </div>
        <div className={`grid gap-6 ${compareMode ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1 sm:grid-cols-4'}`}>
          <div className="space-y-4">
            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1.5 uppercase tracking-wider">Model Type</label>
              <select value={modelType} onChange={e => setModelType(e.target.value as 'SIR' | 'SEIR')} className="w-full px-3 py-2 bg-zinc-800/80 border border-zinc-700/60 rounded-lg text-white text-sm focus:border-cyan-500/50 focus:outline-none transition-colors">
                <option value="SIR">SIR</option>
                <option value="SEIR">SEIR</option>
              </select>
            </div>
            <Slider label="Beta (transmission)" value={beta} min={0.05} max={1} step={0.01} onChange={setBeta} />
            <Slider label="Gamma (recovery)" value={gamma} min={0.01} max={0.5} step={0.01} onChange={setGamma} />
            <Slider label="Initial Infected" value={initialI} min={0.001} max={0.1} step={0.001} onChange={setInitialI} unit="%" />
          </div>
          {compareMode && (
            <div className="space-y-4 p-4 border border-cyan-500/20 rounded-xl bg-cyan-500/5">
              <p className="text-xs font-semibold text-cyan-400 uppercase tracking-wider">Scenario B (Intervention)</p>
              <Slider label="Beta (reduced)" value={beta2} min={0.01} max={1} step={0.01} onChange={setBeta2} accent="text-cyan-400" />
              <div className="p-2 bg-zinc-900/60 rounded-lg">
                <p className="text-[11px] text-zinc-400">R₀ (Scenario B)</p>
                <p className="text-lg font-bold font-mono text-cyan-400">{R0_2}</p>
                <p className="text-[11px] text-zinc-500">Peak: {secondary?.peakI}% on day {secondary?.peakDay}</p>
                <p className="text-[11px] text-zinc-500">Final size: {secondary?.finalSize}%</p>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="bg-zinc-900/50 border border-zinc-800/60 rounded-2xl p-6 backdrop-blur-sm">
        <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider mb-4">{modelType} Model {compareMode ? '— Comparison' : ''}</h3>
        <ResponsiveContainer width="100%" height={380}>
          <LineChart data={mergedData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
            <XAxis dataKey="day" stroke="#71717a" fontSize={11} label={{ value: 'Days', position: 'insideBottom', offset: -5, fill: '#71717a', fontSize: 11 }} />
            <YAxis stroke="#71717a" fontSize={11} label={{ value: '% Population', angle: -90, position: 'insideLeft', fill: '#71717a', fontSize: 11 }} />
            <Tooltip contentStyle={tooltipStyle} />
            <Legend wrapperStyle={{ fontSize: '11px' }} />
            <Line type="monotone" dataKey="S" stroke="#22c55e" strokeWidth={2} dot={false} name="Susceptible" />
            {modelType === 'SEIR' && <Line type="monotone" dataKey="E" stroke="#eab308" strokeWidth={2} dot={false} name="Exposed" />}
            <Line type="monotone" dataKey="I" stroke="#ef4444" strokeWidth={2.5} dot={false} name={compareMode ? 'Infected (A)' : 'Infected'} />
            <Line type="monotone" dataKey="R" stroke="#3b82f6" strokeWidth={2} dot={false} name={compareMode ? 'Recovered (A)' : 'Recovered'} />
            {compareMode && (
              <>
                <Line type="monotone" dataKey="I2" stroke="#f97316" strokeWidth={2} strokeDasharray="6 3" dot={false} name="Infected (B)" />
                <Line type="monotone" dataKey="R2" stroke="#a78bfa" strokeWidth={2} strokeDasharray="6 3" dot={false} name="Recovered (B)" />
              </>
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/* ────────────────────────────────────────────────
   3. MICHAELIS-MENTEN
   ──────────────────────────────────────────────── */
function MichaelisMenten() {
  const [vmax, setVmax] = useState(100);
  const [km, setKm] = useState(50);

  const mmData = useMemo(() => {
    const results = [];
    for (let s = 0; s <= Math.max(200, km * 4); s += Math.max(1, Math.round(km * 0.05))) {
      const v = (vmax * s) / (km + s);
      results.push({ substrate: s, velocity: +v.toFixed(3), halfVmax: vmax / 2 });
    }
    return results;
  }, [vmax, km]);

  const lbData = useMemo(() => {
    const results = [];
    for (let s = 1; s <= Math.max(200, km * 4); s += Math.max(1, Math.round(km * 0.05))) {
      const v = (vmax * s) / (km + s);
      if (v > 0) {
        results.push({ invS: +(1 / s).toFixed(5), invV: +(1 / v).toFixed(5) });
      }
    }
    return results;
  }, [vmax, km]);

  const ehData = useMemo(() => {
    const results = [];
    for (let s = 1; s <= Math.max(200, km * 4); s += Math.max(1, Math.round(km * 0.05))) {
      const v = (vmax * s) / (km + s);
      if (v > 0 && s > 0) {
        results.push({ vOverS: +(v / s).toFixed(5), velocity: +v.toFixed(3) });
      }
    }
    return results;
  }, [vmax, km]);

  const ehSlope = ehData.length > 1 ? (ehData[ehData.length - 1].velocity - ehData[0].velocity) / (ehData[ehData.length - 1].vOverS - ehData[0].vOverS) : -km;
  const ehKmEst = Math.abs(ehSlope);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Vmax" value={`${vmax}`} sub="umol/min" accent="violet" />
        <StatCard label="Km" value={`${km}`} sub="uM (Michaelis constant)" accent="cyan" />
        <StatCard label="V at [S]=Km" value={`${(vmax / 2).toFixed(1)}`} sub="umol/min (Vmax/2)" accent="emerald" />
        <StatCard label="Specificity" value={`${(vmax / km).toFixed(2)}`} sub="Vmax/Km ratio" accent="amber" />
      </div>

      <div className="bg-zinc-900/50 border border-zinc-800/60 rounded-2xl p-6 backdrop-blur-sm">
        <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider mb-5">Enzyme Kinetics Parameters</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <Slider label="Vmax (Maximum Velocity)" value={vmax} min={10} max={500} step={5} onChange={setVmax} unit="umol/min" accent="text-violet-400" />
          <Slider label="Km (Michaelis Constant)" value={km} min={5} max={200} step={5} onChange={setKm} unit="uM" accent="text-violet-400" />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-zinc-900/50 border border-zinc-800/60 rounded-2xl p-6 backdrop-blur-sm">
          <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider mb-4">Michaelis-Menten Plot</h3>
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={mmData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
              <XAxis dataKey="substrate" stroke="#71717a" fontSize={11} label={{ value: '[S] (uM)', position: 'insideBottom', offset: -5, fill: '#71717a', fontSize: 11 }} />
              <YAxis stroke="#71717a" fontSize={11} label={{ value: 'v (umol/min)', angle: -90, position: 'insideLeft', fill: '#71717a', fontSize: 11 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <ReferenceLine y={vmax / 2} stroke="#8b5cf6" strokeDasharray="4 4" label={{ value: 'Vmax/2', fill: '#8b5cf6', fontSize: 10 }} />
              <ReferenceLine x={km} stroke="#06b6d4" strokeDasharray="4 4" label={{ value: 'Km', fill: '#06b6d4', fontSize: 10 }} />
              <Line type="monotone" dataKey="velocity" stroke="#8b5cf6" strokeWidth={2.5} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-zinc-900/50 border border-zinc-800/60 rounded-2xl p-6 backdrop-blur-sm">
          <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider mb-4">Lineweaver-Burk (Double Reciprocal)</h3>
          <div className="grid grid-cols-2 gap-2 mb-3">
            <div className="p-2 bg-violet-500/10 border border-violet-500/20 rounded-lg">
              <p className="text-[10px] text-zinc-400">Km (from LB)</p>
              <p className="text-sm font-bold font-mono text-violet-400">{km} uM</p>
            </div>
            <div className="p-2 bg-cyan-500/10 border border-cyan-500/20 rounded-lg">
              <p className="text-[10px] text-zinc-400">Vmax (from LB)</p>
              <p className="text-sm font-bold font-mono text-cyan-400">{vmax} umol/min</p>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={240}>
            <ScatterChart data={lbData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
              <XAxis dataKey="invS" type="number" stroke="#71717a" fontSize={10} name="1/[S]" label={{ value: '1/[S]', position: 'insideBottom', offset: -5, fill: '#71717a', fontSize: 10 }} />
              <YAxis dataKey="invV" type="number" stroke="#71717a" fontSize={10} name="1/v" label={{ value: '1/v', angle: -90, position: 'insideLeft', fill: '#71717a', fontSize: 10 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Scatter dataKey="invV" fill="#a78bfa" r={1.5} />
            </ScatterChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="bg-zinc-900/50 border border-zinc-800/60 rounded-2xl p-6 backdrop-blur-sm">
        <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider mb-4">Eadie-Hofstee Plot (v vs v/[S])</h3>
        <div className="grid grid-cols-3 gap-3 mb-4">
          <div className="p-2 bg-violet-500/10 border border-violet-500/20 rounded-lg">
            <p className="text-[10px] text-zinc-400">Km (from EH)</p>
            <p className="text-sm font-bold font-mono text-violet-400">{ehKmEst.toFixed(1)} uM</p>
          </div>
          <div className="p-2 bg-cyan-500/10 border border-cyan-500/20 rounded-lg">
            <p className="text-[10px] text-zinc-400">Vmax (from EH)</p>
            <p className="text-sm font-bold font-mono text-cyan-400">{vmax} umol/min</p>
          </div>
          <div className="p-2 bg-emerald-500/10 border border-emerald-500/20 rounded-lg">
            <p className="text-[10px] text-zinc-400">Slope (-Km)</p>
            <p className="text-sm font-bold font-mono text-emerald-400">{ehSlope.toFixed(1)}</p>
          </div>
        </div>
        <ResponsiveContainer width="100%" height={280}>
          <ScatterChart data={ehData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
            <XAxis dataKey="vOverS" type="number" stroke="#71717a" fontSize={10} name="v/[S]" label={{ value: 'v/[S]', position: 'insideBottom', offset: -5, fill: '#71717a', fontSize: 11 }} />
            <YAxis dataKey="velocity" type="number" stroke="#71717a" fontSize={10} name="v" label={{ value: 'v', angle: -90, position: 'insideLeft', fill: '#71717a', fontSize: 11 }} />
            <Tooltip contentStyle={tooltipStyle} />
            <Scatter dataKey="velocity" fill="#06b6d4" r={1.5} />
          </ScatterChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/* ────────────────────────────────────────────────
   4. BOOTSTRAP ANALYSIS
   ──────────────────────────────────────────────── */
function BootstrapAnalysis() {
  const [rawInput, setRawInput] = useState('23.1, 25.4, 22.8, 27.1, 24.5, 26.3, 23.9, 25.0, 24.2, 26.8, 22.5, 25.7, 24.8, 23.6, 27.5, 25.2, 24.1, 26.0, 23.3, 25.9');
  const [statistic, setStatistic] = useState<'mean' | 'median'>('mean');
  const [bootData, setBootData] = useState<number[]>([]);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const rafRef = useRef<number>(0);

  const parsedData = useMemo(() => {
    return rawInput.split(/[,\s\n]+/).map(Number).filter(n => !isNaN(n) && isFinite(n));
  }, [rawInput]);

  const handleFileUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    Papa.parse(file, {
      complete: (results) => {
        const nums: number[] = [];
        (results.data as string[][]).flat().forEach(cell => {
          const n = parseFloat(cell);
          if (!isNaN(n) && isFinite(n)) nums.push(n);
        });
        setRawInput(nums.join(', '));
      },
    });
  }, []);

  const computeStat = useCallback((arr: number[], type: 'mean' | 'median') => {
    if (type === 'mean') return arr.reduce((a, b) => a + b, 0) / arr.length;
    const sorted = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }, []);

  const originalStat = useMemo(() => parsedData.length > 0 ? computeStat(parsedData, statistic) : 0, [parsedData, statistic, computeStat]);

  const runBootstrap = useCallback(() => {
    if (parsedData.length < 2) return;
    setRunning(true);
    setProgress(0);
    setBootData([]);
    const N = 10000;
    const n = parsedData.length;
    const results: number[] = [];
    let done = 0;
    const batchSize = 500;

    const step = () => {
      const end = Math.min(done + batchSize, N);
      for (let i = done; i < end; i++) {
        const sample = Array.from({ length: n }, () => parsedData[Math.floor(Math.random() * n)]);
        results.push(computeStat(sample, statistic));
      }
      done = end;
      setProgress(Math.round((done / N) * 100));
      if (done < N) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        setBootData(results);
        setRunning(false);
      }
    };
    rafRef.current = requestAnimationFrame(step);
  }, [parsedData, statistic, computeStat]);

  useEffect(() => () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); }, []);

  const { ciLow, ciHigh, bootSE } = useMemo(() => {
    if (bootData.length === 0) return { ciLow: 0, ciHigh: 0, bootSE: 0 };
    const sorted = [...bootData].sort((a, b) => a - b);
    const lo = sorted[Math.floor(sorted.length * 0.025)];
    const hi = sorted[Math.floor(sorted.length * 0.975)];
    const mean = sorted.reduce((a, b) => a + b, 0) / sorted.length;
    const se = Math.sqrt(sorted.reduce((a, b) => a + (b - mean) ** 2, 0) / sorted.length);
    return { ciLow: lo, ciHigh: hi, bootMean: mean, bootSE: se };
  }, [bootData]);

  const histData = useMemo(() => {
    if (bootData.length === 0) return [];
    const min = Math.min(...bootData);
    const max = Math.max(...bootData);
    const binCount = 30;
    const binWidth = (max - min) / binCount || 1;
    const bins = Array.from({ length: binCount }, (_, i) => ({
      binStart: +(min + i * binWidth).toFixed(3),
      binLabel: (min + i * binWidth).toFixed(2),
      count: 0,
    }));
    bootData.forEach(v => {
      const idx = Math.min(Math.floor((v - min) / binWidth), binCount - 1);
      bins[idx].count++;
    });
    return bins;
  }, [bootData]);

  return (
    <div className="space-y-6">
      <div className="bg-zinc-900/50 border border-zinc-800/60 rounded-2xl p-6 backdrop-blur-sm">
        <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider mb-5">Data Input</h3>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-4">
          <div className="lg:col-span-2">
            <label className="block text-[11px] font-medium text-zinc-400 mb-1.5 uppercase tracking-wider">Paste data (comma or newline separated)</label>
            <textarea
              value={rawInput}
              onChange={e => setRawInput(e.target.value)}
              className="w-full h-28 px-3 py-2 bg-zinc-800/60 border border-zinc-700/60 rounded-xl text-sm text-zinc-200 font-mono resize-none focus:border-cyan-500/50 focus:outline-none transition-colors"
              placeholder="Enter numeric values..."
            />
          </div>
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1.5 uppercase tracking-wider">Upload CSV</label>
              <input
                type="file"
                accept=".csv,.txt"
                onChange={handleFileUpload}
                className="w-full text-xs text-zinc-400 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-cyan-500/10 file:text-cyan-400 hover:file:bg-cyan-500/20 file:cursor-pointer"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1.5 uppercase tracking-wider">Statistic</label>
              <select value={statistic} onChange={e => setStatistic(e.target.value as 'mean' | 'median')} className="w-full px-3 py-2 bg-zinc-800/80 border border-zinc-700/60 rounded-lg text-white text-sm focus:border-cyan-500/50 focus:outline-none transition-colors">
                <option value="mean">Mean</option>
                <option value="median">Median</option>
              </select>
            </div>
            <button
              onClick={runBootstrap}
              disabled={running || parsedData.length < 2}
              className="w-full px-4 py-2.5 bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-semibold rounded-lg hover:bg-emerald-500/25 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {running ? `Resampling... ${progress}%` : 'Run Bootstrap (10,000)'}
            </button>
          </div>
        </div>
        {running && (
          <div className="h-2 bg-zinc-800 rounded-full overflow-hidden">
            <div className="h-full bg-gradient-to-r from-emerald-500 to-cyan-500 rounded-full transition-all duration-150 ease-out" style={{ width: `${progress}%` }} />
          </div>
        )}
        <p className="text-[11px] text-zinc-500 mt-2">{parsedData.length} data points loaded</p>
      </div>

      {bootData.length > 0 && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatCard label={`Original ${statistic}`} value={originalStat.toFixed(4)} accent="cyan" />
            <StatCard label="95% CI Lower" value={ciLow.toFixed(4)} accent="emerald" />
            <StatCard label="95% CI Upper" value={ciHigh.toFixed(4)} accent="emerald" />
            <StatCard label="Bootstrap SE" value={bootSE.toFixed(4)} sub="std error" accent="violet" />
          </div>

          <div className="bg-zinc-900/50 border border-zinc-800/60 rounded-2xl p-6 backdrop-blur-sm">
            <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider mb-4">Bootstrap Distribution of {statistic}</h3>
            <div className="relative">
              <ResponsiveContainer width="100%" height={320}>
                <BarChart data={histData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                  <XAxis dataKey="binLabel" stroke="#71717a" fontSize={9} interval={4} label={{ value: statistic === 'mean' ? 'Sample Mean' : 'Sample Median', position: 'insideBottom', offset: -5, fill: '#71717a', fontSize: 11 }} />
                  <YAxis stroke="#71717a" fontSize={11} label={{ value: 'Frequency', angle: -90, position: 'insideLeft', fill: '#71717a', fontSize: 11 }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <ReferenceLine x={histData.reduce((closest, bin) => Math.abs(parseFloat(bin.binLabel) - originalStat) < Math.abs(parseFloat(closest.binLabel) - originalStat) ? bin : closest, histData[0])?.binLabel} stroke="#06b6d4" strokeWidth={2} label={{ value: `Observed: ${originalStat.toFixed(3)}`, fill: '#06b6d4', fontSize: 10, position: 'top' }} />
                  <Bar dataKey="count" radius={[2, 2, 0, 0]} name="Frequency">
                    {histData.map((entry, idx) => {
                      const val = parseFloat(entry.binLabel);
                      const inCI = val >= ciLow && val <= ciHigh;
                      return <Cell key={idx} fill={inCI ? '#10b981' : '#3f3f46'} fillOpacity={inCI ? 0.8 : 0.4} />;
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="flex justify-center gap-6 mt-3">
              <div className="flex items-center gap-1.5"><div className="w-3 h-3 rounded-sm bg-emerald-500/80" /><span className="text-[11px] text-zinc-400">Within 95% CI</span></div>
              <div className="flex items-center gap-1.5"><div className="w-3 h-3 rounded-sm bg-zinc-600" /><span className="text-[11px] text-zinc-400">Outside CI</span></div>
              <div className="flex items-center gap-1.5"><div className="w-3 h-0.5 bg-cyan-500" /><span className="text-[11px] text-zinc-400">Original statistic</span></div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/* ────────────────────────────────────────────────
   5. SENSITIVITY ANALYSIS
   ──────────────────────────────────────────────── */

interface ParamConfig {
  name: string;
  baseValue: number;
  low: number;
  high: number;
  enabled: boolean;
}

function SensitivityAnalysis() {
  const [params, setParams] = useState<ParamConfig[]>([
    { name: 'Parameter A', baseValue: 100, low: 50, high: 150, enabled: true },
    { name: 'Parameter B', baseValue: 50, low: 25, high: 75, enabled: true },
    { name: 'Parameter C', baseValue: 0.3, low: 0.1, high: 0.5, enabled: true },
    { name: 'Parameter D', baseValue: 200, low: 100, high: 300, enabled: false },
    { name: 'Parameter E', baseValue: 10, low: 5, high: 15, enabled: false },
  ]);
  const [outcomeFn, setOutcomeFn] = useState<string>('A * B / (A + C) + D - E');

  const evaluateOutcome = useCallback((vals: Record<string, number>) => {
    try {
      const fn = new Function(...Object.keys(vals), `return ${outcomeFn};`);
      return fn(...Object.values(vals));
    } catch {
      return 0;
    }
  }, [outcomeFn]);

  const baseOutcome = useMemo(() => {
    const vals: Record<string, number> = {};
    params.forEach(p => { if (p.enabled) vals[p.name.replace(/\s/g, '_')] = p.baseValue; });
    return evaluateOutcome(vals);
  }, [params, evaluateOutcome]);

  const tornadoData = useMemo(() => {
    const activeParams = params.filter(p => p.enabled);
    const results = activeParams.map(p => {
      const key = p.name.replace(/\s/g, '_');
      const lowVals: Record<string, number> = {};
      const highVals: Record<string, number> = {};
      activeParams.forEach(ap => {
        const k = ap.name.replace(/\s/g, '_');
        lowVals[k] = ap.baseValue;
        highVals[k] = ap.baseValue;
      });
      lowVals[key] = p.low;
      highVals[key] = p.high;
      const lowOut = evaluateOutcome(lowVals);
      const highOut = evaluateOutcome(highVals);
      return {
        name: p.name,
        low: lowOut,
        high: highOut,
        impact: Math.abs(highOut - lowOut),
        lowDelta: lowOut - baseOutcome,
        highDelta: highOut - baseOutcome,
        range: [p.low, p.high],
        baseValue: p.baseValue,
      };
    });
    return results.sort((a, b) => b.impact - a.impact);
  }, [params, baseOutcome, evaluateOutcome]);

  const thresholdData = useMemo(() => {
    const activeParams = params.filter(p => p.enabled);
    return activeParams.map(p => {
      const key = p.name.replace(/\s/g, '_');
      const steps = 50;
      const stepSize = (p.high - p.low) / steps;
      const curve: { value: number; outcome: number }[] = [];
      for (let i = 0; i <= steps; i++) {
        const v = p.low + i * stepSize;
        const vals: Record<string, number> = {};
        activeParams.forEach(ap => { vals[ap.name.replace(/\s/g, '_')] = ap.baseValue; });
        vals[key] = v;
        curve.push({ value: +v.toFixed(4), outcome: +evaluateOutcome(vals).toFixed(4) });
      }
      const threshold = curve.find(c => c.outcome <= 0);
      return { name: p.name, curve, threshold: threshold?.value ?? null };
    });
  }, [params, evaluateOutcome]);

  const updateParam = (idx: number, field: keyof ParamConfig, value: number | string | boolean) => {
    setParams(prev => prev.map((p, i) => i === idx ? { ...p, [field]: value } : p));
  };

  const colors = ['#06b6d4', '#10b981', '#8b5cf6', '#f59e0b', '#ef4444'];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <StatCard label="Base Case Outcome" value={isFinite(baseOutcome) ? baseOutcome.toFixed(2) : 'Error'} accent="cyan" />
        <StatCard label="Most Sensitive" value={tornadoData[0]?.name ?? 'N/A'} sub={`Impact: ${tornadoData[0]?.impact.toFixed(2) ?? 0}`} accent="rose" />
        <StatCard label="Active Parameters" value={params.filter(p => p.enabled).length.toString()} sub={`of ${params.length} defined`} accent="emerald" />
      </div>

      <div className="bg-zinc-900/50 border border-zinc-800/60 rounded-2xl p-6 backdrop-blur-sm">
        <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider mb-5">Outcome Function</h3>
        <div className="mb-4">
          <label className="block text-[11px] font-medium text-zinc-400 mb-1.5 uppercase tracking-wider">Formula (use parameter names with underscores)</label>
          <input
            type="text"
            value={outcomeFn}
            onChange={e => setOutcomeFn(e.target.value)}
            className="w-full px-4 py-2.5 bg-zinc-800/60 border border-zinc-700/60 rounded-xl text-sm text-zinc-200 font-mono focus:border-cyan-500/50 focus:outline-none transition-colors"
            placeholder="e.g., A * B / (A + C) + D - E"
          />
          <p className="text-[10px] text-zinc-500 mt-1">Variables: {params.filter(p => p.enabled).map(p => p.name.replace(/\s/g, '_')).join(', ')}</p>
        </div>
      </div>

      <div className="bg-zinc-900/50 border border-zinc-800/60 rounded-2xl p-6 backdrop-blur-sm">
        <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider mb-5">Parameter Definitions</h3>
        <div className="space-y-3">
          {params.map((p, idx) => (
            <div key={idx} className={`flex flex-wrap items-center gap-3 p-3 rounded-xl border transition-all ${p.enabled ? 'bg-zinc-800/30 border-zinc-700/40' : 'bg-zinc-900/20 border-zinc-800/30 opacity-50'}`}>
              <label className="flex items-center gap-2 cursor-pointer min-w-fit">
                <input
                  type="checkbox"
                  checked={p.enabled}
                  onChange={e => updateParam(idx, 'enabled', e.target.checked)}
                  className="w-4 h-4 rounded border-zinc-600 bg-zinc-800 text-cyan-500 focus:ring-cyan-500/20"
                />
              </label>
              <input
                type="text"
                value={p.name}
                onChange={e => updateParam(idx, 'name', e.target.value)}
                className="w-28 px-2 py-1.5 bg-zinc-800/60 border border-zinc-700/40 rounded-lg text-xs text-zinc-200 font-mono focus:border-cyan-500/50 focus:outline-none"
              />
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-zinc-500">Base:</span>
                <input
                  type="number"
                  value={p.baseValue}
                  onChange={e => updateParam(idx, 'baseValue', parseFloat(e.target.value) || 0)}
                  className="w-20 px-2 py-1.5 bg-zinc-800/60 border border-zinc-700/40 rounded-lg text-xs text-cyan-400 font-mono focus:border-cyan-500/50 focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-zinc-500">Low:</span>
                <input
                  type="number"
                  value={p.low}
                  onChange={e => updateParam(idx, 'low', parseFloat(e.target.value) || 0)}
                  className="w-20 px-2 py-1.5 bg-zinc-800/60 border border-zinc-700/40 rounded-lg text-xs text-emerald-400 font-mono focus:border-cyan-500/50 focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-zinc-500">High:</span>
                <input
                  type="number"
                  value={p.high}
                  onChange={e => updateParam(idx, 'high', parseFloat(e.target.value) || 0)}
                  className="w-20 px-2 py-1.5 bg-zinc-800/60 border border-zinc-700/40 rounded-lg text-xs text-rose-400 font-mono focus:border-cyan-500/50 focus:outline-none"
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-zinc-900/50 border border-zinc-800/60 rounded-2xl p-6 backdrop-blur-sm">
        <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider mb-5">Tornado Diagram</h3>
        <ResponsiveContainer width="100%" height={Math.max(200, tornadoData.length * 60 + 40)}>
          <BarChart data={tornadoData} layout="vertical" margin={{ left: 80, right: 30 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#27272a" horizontal={false} />
            <XAxis type="number" stroke="#71717a" fontSize={11} label={{ value: 'Outcome Value', position: 'insideBottom', offset: -5, fill: '#71717a', fontSize: 11 }} />
            <YAxis type="category" dataKey="name" stroke="#71717a" fontSize={11} width={75} />
            <Tooltip contentStyle={tooltipStyle} formatter={(value) => typeof value === 'number' ? value.toFixed(2) : String(value)} />
            <ReferenceLine x={baseOutcome} stroke="#71717a" strokeWidth={1.5} />
            <Bar dataKey="low" stackId="a" fill="#06b6d4" radius={[4, 0, 0, 4]} name="Low value" barSize={20}>
              {tornadoData.map((_, i) => <Cell key={i} fill={colors[i % colors.length]} fillOpacity={0.7} />)}
            </Bar>
            <Bar dataKey="high" stackId="b" fill="#10b981" radius={[0, 4, 4, 0]} name="High value" barSize={20}>
              {tornadoData.map((_, i) => <Cell key={i} fill={colors[i % colors.length]} fillOpacity={0.4} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
        <div className="flex justify-center gap-6 mt-2">
          {tornadoData.map((d, i) => (
            <div key={d.name} className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-sm" style={{ backgroundColor: colors[i % colors.length], opacity: 0.6 }} />
              <span className="text-[11px] text-zinc-400">{d.name} (±{d.impact.toFixed(1)})</span>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-zinc-900/50 border border-zinc-800/60 rounded-2xl p-6 backdrop-blur-sm">
        <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider mb-5">Threshold Analysis</h3>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {thresholdData.map((td, i) => (
            <div key={td.name} className="p-4 border border-zinc-800/60 rounded-xl bg-zinc-800/20">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: colors[i % colors.length] }} />
                  <span className="text-xs font-semibold text-zinc-300">{td.name}</span>
                </div>
                {td.threshold !== null && (
                  <span className="text-[10px] px-2 py-0.5 bg-rose-500/15 border border-rose-500/30 text-rose-400 rounded-full">
                    Threshold: {td.threshold.toFixed(2)}
                  </span>
                )}
              </div>
              <ResponsiveContainer width="100%" height={160}>
                <LineChart data={td.curve}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                  <XAxis dataKey="value" type="number" stroke="#71717a" fontSize={9} />
                  <YAxis stroke="#71717a" fontSize={9} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <ReferenceLine y={0} stroke="#71717a" strokeDasharray="3 3" />
                  {td.threshold !== null && <ReferenceLine x={td.threshold} stroke="#ef4444" strokeDasharray="4 4" />}
                  <Line type="monotone" dataKey="outcome" stroke={colors[i % colors.length]} strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ────────────────────────────────────────────────
   MATH UTILITIES
   ──────────────────────────────────────────────── */
function qNorm(p: number): number {
  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
    1.383577518672690e2, -3.066479806614716e1, 2.506628277459239e0,
  ];
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
    6.680131188771972e1, -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838e0,
    -2.549732539343734e0, 4.374664141464968e0, 2.938163982698783e0,
  ];
  const d = [
    7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996e0,
    3.754408661907416e0,
  ];
  const pLow = 0.02425, pHigh = 1 - pLow;
  let q: number, r: number;
  if (p < pLow) {
    q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  } else if (p <= pHigh) {
    q = p - 0.5; r = q * q;
    return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  } else {
    q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
}

function normalCDF(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989422804014327;
  const p = d * Math.exp(-x * x / 2) * t *
    (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.8212560 + t * 1.3302744))));
  return x > 0 ? 1 - p : p;
}

function randn(): number {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function tTest(a: number[], b: number[]): number {
  const n1 = a.length, n2 = b.length;
  const m1 = a.reduce((s, x) => s + x, 0) / n1;
  const m2 = b.reduce((s, x) => s + x, 0) / n2;
  const v1 = a.reduce((s, x) => s + (x - m1) ** 2, 0) / (n1 - 1);
  const v2 = b.reduce((s, x) => s + (x - m2) ** 2, 0) / (n2 - 1);
  const se = Math.sqrt(v1 / n1 + v2 / n2);
  if (se === 0) return 1;
  const t = (m1 - m2) / se;
  const df = n1 + n2 - 2;
  return 2 * (1 - tCDFApprox(Math.abs(t), df));
}

function tCDFApprox(t: number, df: number): number {
  const x = df / (df + t * t);
  return 1 - 0.5 * incompleteBeta(df / 2, 0.5, x);
}

function incompleteBeta(a: number, b: number, x: number): number {
  if (x === 0) return 0;
  if (x === 1) return 1;
  const lnBeta = lnGamma(a) + lnGamma(b) - lnGamma(a + b);
  const front = Math.exp(Math.log(x) * a + Math.log(1 - x) * b - lnBeta);
  let f = 1, c = 1, d = 1;
  for (let i = 0; i <= 200; i++) {
    const m = i;
    let numerator: number;
    if (i === 0) { numerator = 1; }
    else if (i % 2 === 0) {
      numerator = (m / 2) * (1 - a - m / 2) * x / ((a + m - 1) * (a + m));
    } else {
      numerator = -(a + (m - 1) / 2) * (a + b + (m - 1) / 2) * x / ((a + m - 1) * (a + m));
    }
    if (i === 0) { d = 1; c = 1; f = 1; continue; }
    d = 1 + numerator * d;
    if (Math.abs(d) < 1e-30) d = 1e-30;
    d = 1 / d;
    c = 1 + numerator / c;
    if (Math.abs(c) < 1e-30) c = 1e-30;
    f *= c * d;
    if (Math.abs(c * d - 1) < 1e-8) break;
  }
  return front * (f - 1) / a;
}

function lnGamma(z: number): number {
  const c = [
    76.18009172947146, -86.50532032941677, 24.01409824083091,
    -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5,
  ];
  const x = z;
  let y = z;
  let tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (let j = 0; j < 6; j++) ser += c[j] / ++y;
  return -tmp + Math.log(2.5066282746310005 * ser / x);
}
