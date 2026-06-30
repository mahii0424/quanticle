import React, { useState, useMemo, useEffect } from "react";
import { ResponsiveContainer, LineChart, Line, AreaChart, Area, XAxis, YAxis, Tooltip, Legend, CartesianGrid, ReferenceLine, ScatterChart, Scatter, Cell } from "recharts";
import { Sliders, Activity, Thermometer, ShieldAlert, Sparkles, ChevronRight, ChevronLeft, HelpCircle as QuestionIcon, RefreshCw, Layers, AlertCircle, GraduationCap, Target } from "lucide-react";
import { syncRoadmapStatus } from "../utils/roadmap";
import { fetchWithErrorHandling } from "../utils/fetchWithErrorHandling";
import { useAuth } from "../contexts/AuthContext";
import LearnThis from "./LearnThis";

// Approximation of inverse standard normal cumulative distribution
function getZPercentile(p: number): number {
  if (p <= 0 || p >= 1) return 0;
  const t = Math.sqrt(-2 * Math.log(p < 0.5 ? p : 1 - p));
  const z = t - (2.515517 + 0.802853 * t + 0.010328 * t * t) / 
                (1 + 1.432788 * t + 0.189269 * t * t + 0.001308 * t * t * t);
  return p < 0.5 ? -z : z;
}

interface SimulationModelsProps {
  guidedMode?: boolean;
  activeStep?: number;
  setActiveStep?: (step: number) => void;
}

export default function SimulationModels({
  guidedMode = true,
  activeStep = 1,
  setActiveStep
}: SimulationModelsProps) {
  const { accessToken } = useAuth();
  const [internalStep, setInternalStep] = useState(1);
  const step = setActiveStep ? activeStep : internalStep;
  const setStep = (s: number) => {
    if (setActiveStep) {
      setActiveStep(s);
    } else {
      setInternalStep(s);
    }
  };

  const [activeTab, setActiveTab] = useState<"power" | "sir" | "kinetics" | "dose" | "custom">("power");

  // AI Advisor States
  const [insights, setInsights] = useState<string | null>(null);
  const [loadingInsights, setLoadingInsights] = useState(false);
  const [insightsError, setInsightsError] = useState<string | null>(null);

  // Custom Model states (Tellurium/Antimony-inspired)
  const [modelDescription, setModelDescription] = useState("");
  const [customModel, setCustomModel] = useState<any>(null);
  const [loadingModel, setLoadingModel] = useState(false);
  const [modelError, setModelError] = useState<string | null>(null);
  const [customParams, setCustomParams] = useState<Record<string, number>>({});

  // Mentor feedback states
  const [mentorFeedback, setMentorFeedback] = useState<string | null>(null);
  const [loadingMentor, setLoadingMentor] = useState(false);

  // Learn This mode states
  const [learnThisMode, setLearnThisMode] = useState(false);

  // Visualization tab state
  const [visTab, setVisTab] = useState<"timeseries" | "phaseportrait" | "sensitivity">("timeseries");

  // Sensitivity analysis
  const [sensitivityData, setSensitivityData] = useState<any[] | null>(null);
  const [sensitivityLoading, setSensitivityLoading] = useState(false);
  const [sensitivityParam, setSensitivityParam] = useState("");

  useEffect(() => {
    setInsights(null);
    setInsightsError(null);
    setMentorFeedback(null);
    setModelError(null);
  }, [activeTab]);

  const handleBuildCustomModel = async () => {
    if (!modelDescription.trim()) return;
    setLoadingModel(true);
    setModelError(null);
    setCustomModel(null);
    try {
      const result = await fetchWithErrorHandling<any>("/api/ai/simulation/build-model", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description: modelDescription })
      }, accessToken);
      if (!result.success) throw new Error(result.userMessage);
      const model = result.data;
      setCustomModel(model);
      // Initialize params from model
      const initial: Record<string, number> = {};
      (model.parameters || []).forEach((p: any) => { initial[p.name] = p.value; });
      (model.variables || []).forEach((v: any) => { initial[`_init_${v.name}`] = v.initial_value; });
      setCustomParams(initial);
    } catch (err: any) {
      setModelError(err.message || "Failed to build model.");
    } finally {
      setLoadingModel(false);
    }
  };

    // Run sensitivity analysis (vary first parameter ±10%, ±20%)
  const handleSensitivityAnalysis = () => {
    if (activeTab === "power") {
      const base = effectSize;
      const paramName = "Effect Size";
      setSensitivityParam(paramName);
      const deltas = [-0.2, -0.1, 0, 0.1, 0.2];
      const results = [];
      for (let pIdx = 50; pIdx <= 99; pIdx += 4) {
        const pVal = pIdx / 100;
        const zAlphaS = getZPercentile(1 - alpha / 2);
        const zBetaS = getZPercentile(pVal);
        const dataPoint: any = { power: pIdx };
        deltas.forEach(d => {
          const adjEffect = base * (1 + d);
          const rawN = (2 * Math.pow(zAlphaS + zBetaS, 2)) / Math.pow(adjEffect, 2);
          dataPoint[`delta_${(d*100).toFixed(0)}`] = Math.max(2, Math.round(rawN));
          // Add CI lines for extreme deltas
        });
        results.push(dataPoint);
      }
      setSensitivityData(results);
      return;
    }

    if (activeTab === "sir") {
      const base = beta;
      const paramName = "β (Transmission)";
      setSensitivityParam(paramName);
      const deltas = [-0.2, -0.1, 0, 0.1, 0.2];
      const results = [];
      for (let day = 0; day <= 180; day += 5) {
        const dataPoint: any = { day };
        deltas.forEach(d => {
          const adjBeta = base * (1 + d);
          // Run quick RK4 for this beta
          let S = popN - initialI, I = initialI, R = 0;
          for (let t = 0; t < day; t++) {
            const dS = - (adjBeta * S * I) / popN;
            const dI = (adjBeta * S * I) / popN - (gamma * I);
            const dR = gamma * I;
            S += dS; I += dI; R += dR;
            if (S < 0) S = 0; if (I < 0) I = 0; if (R < 0) R = 0;
          }
          dataPoint[`delta_${(d*100).toFixed(0)}`] = Math.round(I);
        });
        results.push(dataPoint);
      }
      setSensitivityData(results);
      return;
    }

    if (activeTab === "kinetics") {
      const base = vMax;
      const paramName = "Vmax";
      setSensitivityParam(paramName);
      const deltas = [-0.2, -0.1, 0, 0.1, 0.2];
      const results = [];
      for (let s = 1; s <= 80; s += 3) {
        const dataPoint: any = { substrate: s };
        deltas.forEach(d => {
          const adjVmax = base * (1 + d);
          dataPoint[`delta_${(d*100).toFixed(0)}`] = (adjVmax * s) / (kM + s);
        });
        results.push(dataPoint);
      }
      setSensitivityData(results);
      return;
    }

    if (activeTab === "dose") {
      const base = ec50;
      const paramName = "EC50";
      setSensitivityParam(paramName);
      const deltas = [-0.2, -0.1, 0, 0.1, 0.2];
      const doses = [0.1, 1, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100, 120, 150];
      const results = [];
      for (const d of doses) {
        const dataPoint: any = { dose: d };
        deltas.forEach(delta => {
          const adjEc50 = base * (1 + delta);
          dataPoint[`delta_${(delta*100).toFixed(0)}`] = maximum / (1 + Math.pow(adjEc50 / d, hillCoeff));
        });
        results.push(dataPoint);
      }
      setSensitivityData(results);
    }
  };

  const handleQueryAI = async () => {
    setLoadingInsights(true);
    setInsightsError(null);
    setInsights(null);

    let paramsObj: any = {};
    if (activeTab === "power") {
      paramsObj = { effectSize, alpha, desiredPower, requiredN: currentRequiredN };
    } else if (activeTab === "sir") {
      paramsObj = { beta, gamma, popN, initialI, R0: (beta / gamma).toFixed(2) };
    } else if (activeTab === "kinetics") {
      paramsObj = { vMax, kM };
    } else if (activeTab === "dose") {
      paramsObj = { ec50, hillCoeff, maximum };
    } else if (activeTab === "custom" && customModel) {
      paramsObj = { modelName: customModel.model_name, parameters: customParams };
    }

    try {
      let modelTypeLabel = activeTab === "power" ? "Statistical Power Analysis" :
                     activeTab === "sir" ? "SIR Runge-Kutta 4th Order ODE Epidemic" :
                     activeTab === "kinetics" ? "Michaelis-Menten Kinetics Model" :
                     activeTab === "dose" ? "Sigmoidal Dose-Response Hill Model" :
                     `Custom Model: ${customModel?.model_name || "Unknown"}`;
      const result = await fetchWithErrorHandling<{ insights: string }>("/api/ai/simulation/analyse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modelType: modelTypeLabel,
          params: paramsObj
        })
      }, accessToken);

      if (!result.success) {
        throw new Error(result.userMessage);
      }

      setInsights(result.data.insights);

      // Successfully run simulation! Register this on the user's roadmap automatically with real-time broadcast
      syncRoadmapStatus("run_analysis", "Complete");
    } catch (err: any) {
      setInsightsError(err.message || "Failed to parse simulation parameters.");
    } finally {
      setLoadingInsights(false);
    }
  };

  // Compute custom model simulation data using simple Euler integration
  const customModelData = useMemo(() => {
    if (!customModel || !customModel.equations) return [];
    const steps = 100;
    const dt = 0.1;
    const data = [];
    // Build state
    const state: Record<string, number> = {};
    (customModel.variables || []).forEach((v: any) => {
      state[v.name] = customParams[`_init_${v.name}`] !== undefined ? customParams[`_init_${v.name}`] : v.initial_value;
    });
    const paramVals: Record<string, number> = {};
    (customModel.parameters || []).forEach((p: any) => {
      paramVals[p.name] = customParams[p.name] !== undefined ? customParams[p.name] : p.value;
    });
    // Simple Euler integration
    for (let i = 0; i <= steps; i++) {
      const t = i * dt;
      const point: Record<string, any> = { t: parseFloat(t.toFixed(2)) };
      (customModel.variables || []).forEach((v: any) => {
        point[v.name] = parseFloat(state[v.name].toFixed(4));
      });
      data.push(point);
      // Compute derivatives from equations (naive parsing of simple ODE forms)
      const derivatives: Record<string, number> = {};
      (customModel.variables || []).forEach((v: any) => {
        // Very simple ODE evaluator — handles forms like "beta * S * I / N", "gamma * I", "r * X * (1 - X/K)", "a * X - b * X * Y"
        let eq = "";
        const eqObj = (customModel.equations || []).find((e: any) => e.variable === v.name);
        if (eqObj) eq = eqObj.equation;
        if (!eq) { derivatives[v.name] = 0; return; }
        try {
          // Build a safe evaluator
          const scope: Record<string, number> = { ...state, ...paramVals };
          const varNames = Object.keys(scope);
          const varValues = varNames.map(k => scope[k]);
          const compiled = new Function(...varNames, `return ${eq};`);
          derivatives[v.name] = compiled(...varValues);
        } catch {
          derivatives[v.name] = 0;
        }
      });
      // Update state (Euler step)
      (customModel.variables || []).forEach((v: any) => {
        state[v.name] += dt * (derivatives[v.name] || 0);
        if (state[v.name] < 0) state[v.name] = 0;
      });
    }
    return data;
  }, [customModel, customParams]);

  const queryMentorText = async (topic: "verify_params" | "explain_equations" | "explain_inhibition") => {
    setLoadingMentor(true);
    setMentorFeedback(null);

    let currentParams = "";
    if (activeTab === "power") currentParams = `Alpha=${alpha}, Power=${desiredPower}, EffectSize=${effectSize}`;
    else if (activeTab === "sir") currentParams = `Beta=${beta}, Gamma=${gamma}, R0=${(beta/gamma).toFixed(2)}`;
    else if (activeTab === "kinetics") currentParams = `vMax=${vMax}, kM=${kM}, InhibitorConc=${inhibitorConc}`;
    else currentParams = `EC50=${ec50}, HillCoeff=${hillCoeff}`;

    let guidancePrompt = "";
    if (topic === "verify_params") {
      guidancePrompt = `The student formulated the following physical parameters for ${activeTab}: ${currentParams}.
Briefly state if this parameter curve is biologically typical. Offer 2 advanced, polite notes on real-world constants.`;
    } else if (topic === "explain_equations") {
      guidancePrompt = `Draft the molecular or physical equations governing the ${activeTab} simulation:
Michaelis-Menten kinetics OR SIR Ordinary Differential Equations (ODEs) using Runge-Kutta 4th Order progression, explain clearly.`;
    } else {
      guidancePrompt = `Explain enzyme inhibition mechanics (competitive vs noncompetitive) and why the apparent Km value shifts under Michaelis-Menten equilibrium.`;
    }

    try {
      const result = await fetchWithErrorHandling<{ content: string }>("/api/ai/copilot/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [{ role: "user", content: guidancePrompt }],
          context: { activeTab: "simulations", selectedModel: activeTab }
        })
      }, accessToken);
      if (result.success) {
        setMentorFeedback(result.data.content);
      } else {
        throw new Error(result.error);
      }
    } catch {
      setMentorFeedback("Failed to connect to AI mentor. Please check your internet connection and API configuration.");
    } finally {
      setLoadingMentor(false);
    }
  };

  // -------------------------------------------------------------------------
  // Model 1: Power Analysis States
  // -------------------------------------------------------------------------
  const [effectSize, setEffectSize] = useState(0.5);
  const [alpha, setAlpha] = useState(0.05);
  const [desiredPower, setDesiredPower] = useState(0.8);

  const powerData = useMemo(() => {
    const data = [];
    const zAlpha = getZPercentile(1 - alpha / 2);
    for (let pIdx = 50; pIdx <= 99; pIdx += 2) {
      const pVal = pIdx / 100;
      const zBeta = getZPercentile(pVal);
      const rawN = (2 * Math.pow(zAlpha + zBeta, 2)) / Math.pow(effectSize, 2);
      data.push({
        power: pVal,
        powerPercentage: pIdx,
        sampleSize: Math.max(2, Math.round(rawN))
      });
    }
    return data;
  }, [effectSize, alpha]);

  const currentRequiredN = useMemo(() => {
    const zAlpha = getZPercentile(1 - alpha / 2);
    const zBeta = getZPercentile(desiredPower);
    const rawN = (2 * Math.pow(zAlpha + zBeta, 2)) / Math.pow(effectSize, 2);
    return Math.max(2, Math.round(rawN));
  }, [effectSize, alpha, desiredPower]);

  // -------------------------------------------------------------------------
  // Model 2: SIR Solver States
  // -------------------------------------------------------------------------
  const [beta, setBeta] = useState(0.35);
  const [gamma, setGamma] = useState(0.12);
  const [popN, setPopN] = useState(100000);
  const [initialI, setInitialI] = useState(15);

  const sirData = useMemo(() => {
    const steps = 365;
    const dt = 1.0;
    const dataPoints = [];
    let S = popN - initialI;
    let I = initialI;
    let R = 0;

    for (let t = 0; t <= steps; t++) {
      if (t % 2 === 0) {
        dataPoints.push({
          Day: t,
          Susceptible: Math.round(S),
          Infected: Math.round(I),
          Recovered: Math.round(R)
        });
      }

      const dS = (s: number, i: number) => - (beta * s * i) / popN;
      const dI = (s: number, i: number) => ((beta * s * i) / popN) - (gamma * i);
      const dR = (i: number) => gamma * i;

      const k1S = dS(S, I);
      const k1I = dI(S, I);
      const k1R = dR(I);

      const S2 = S + 0.5 * dt * k1S;
      const I2 = I + 0.5 * dt * k1I;
      const k2S = dS(S2, I2);
      const k2I = dI(S2, I2);
      const k2R = dR(I2);

      const S3 = S + 0.5 * dt * k2S;
      const I3 = I + 0.5 * dt * k2I;
      const k3S = dS(S3, I3);
      const k3I = dI(S3, I3);
      const k3R = dR(I3);

      const S4 = S + dt * k3S;
      const I4 = I + dt * k3I;
      const k4S = dS(S4, I4);
      const k4I = dI(S4, I4);
      const k4R = dR(I4);

      S += (dt / 6) * (k1S + 2 * k2S + 2 * k3S + k4S);
      I += (dt / 6) * (k1I + 2 * k2I + 2 * k3I + k4I);
      R += (dt / 6) * (k1R + 2 * k2R + 2 * k3R + k4R);

      S = Math.max(0, Math.min(popN, S));
      I = Math.max(0, Math.min(popN, I));
      R = Math.max(0, Math.min(popN, R));
    }
    return dataPoints;
  }, [beta, gamma, popN, initialI]);

  // -------------------------------------------------------------------------
  // Model 3: Michaelis-Menten Kinetic States
  // -------------------------------------------------------------------------
  const [vMax, setVMax] = useState(100);
  const [kM, setKM] = useState(12);
  const [inhibitorConc, setInhibitorConc] = useState(2.0);
  const inhibitorKi = 1.5;

  const kineticsData = useMemo(() => {
    const points = [];
    const maxSubstrate = 80;
    const stepVal = 4;
    const apparentKM = kM * (1 + inhibitorConc / inhibitorKi);

    for (let s = 1; s <= maxSubstrate; s += stepVal) {
      const controlV = (vMax * s) / (kM + s);
      const inhibitedV = (vMax * s) / (apparentKM + s);
      points.push({
        substrate: s,
        controlVelocity: parseFloat(controlV.toFixed(2)),
        inhibitedVelocity: parseFloat(inhibitedV.toFixed(2))
      });
    }
    return points;
  }, [vMax, kM, inhibitorConc]);

  // -------------------------------------------------------------------------
  // Model 4: Dose Response Hill Curve States
  // -------------------------------------------------------------------------
  const [ec50, setEc50] = useState(30);
  const [hillCoeff, setHillCoeff] = useState(1.5);
  const [maximum, setMaximum] = useState(95);

  const doseResponseData = useMemo(() => {
    const points = [];
    const doses = [0.1, 1, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100, 120, 150];
    for (const d of doses) {
      const resp = maximum / (1 + Math.pow(ec50 / d, hillCoeff));
      points.push({
        dose: d,
        response: parseFloat(resp.toFixed(2))
      });
    }
    return points;
  }, [ec50, hillCoeff, maximum]);

  return (
    <div className="space-y-6">
      
      {/* Title */}
      <div className="p-6 bg-[#071420] border-2 border-[#1A3347]">
        <h2 className="text-xl font-bold text-white flex items-center gap-2">
          <Layers className="w-5 h-5 text-nt-primary animate-pulse" />
          AI Bio-Math Simulation Lab
        </h2>
        <p className="text-[#7BA3B8] text-xs mt-1">
          Run and visualize disease spread, enzyme reactions, drug doses, or study sample sizes with our guided helper.
        </p>
      </div>

      {/* LEARN THIS MODE TOGGLE */}
      <div className="flex items-center justify-between bg-[#071420] border-2 border-[#1A3347] p-4">
        <div className="flex items-center gap-2">
          <GraduationCap className="w-4 h-4 text-[#00C2A8]" />
          <span className="text-sm font-bold text-white">Learn This Mode</span>
        </div>
        <button
          onClick={() => setLearnThisMode(!learnThisMode)}
          className={`px-3 py-1.5 text-xs font-mono font-bold uppercase transition-all ${
            learnThisMode 
              ? "bg-[#00C2A8] text-slate-950" 
              : "bg-[#020B12] text-[#7BA3B8] hover:text-white border border-[#1A3347]"
          }`}
        >
          {learnThisMode ? "Active" : "Enable"}
        </button>
      </div>

      {/* LEARN THIS COMPONENT */}
      {learnThisMode && (
        <LearnThis
          toolName="Simulation Models"
          toolSystemPrompt="You are an expert in mathematical biology and computational modeling. Teach students about statistical power analysis, SIR epidemic modeling (Runge-Kutta ODEs), Michaelis-Menten enzyme kinetics, and sigmoidal dose-response curves (Hill equation). Explain the underlying equations, parameters, and real-world applications."
          onDismiss={() => setLearnThisMode(false)}
        />
      )}

      {/* STEP INDICATOR */}
      {guidedMode && (
        <div className="bg-[#071420] border-2 border-[#1A3347] p-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#1A3347] pb-4">
            <div className="space-y-1">
              <span className="text-[9px] font-mono font-black text-nt-primary uppercase tracking-widest">
                Simulation Assistant · STEP {step} OF 3
              </span>
              <h3 className="text-sm font-bold text-white uppercase font-display">
                {step === 1 && "Choose a Math Model"}
                {step === 2 && "Adjust the Settings"}
                {step === 3 && "Run Calculations & Get AI Insights"}
              </h3>
            </div>

            <div className="flex items-center gap-2">
              <button
                disabled={step === 1}
                onClick={() => setStep(step - 1)}
                className="p-1 px-3 bg-[#0C1F30] border border-[#1A3347] text-white hover:border-nt-primary text-xs font-mono font-bold uppercase transition-all flex items-center gap-1 cursor-pointer disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Prev
              </button>
              <button
                disabled={step === 3}
                onClick={() => setStep(step + 1)}
                className="p-1 px-3 bg-nt-primary text-slate-950 hover:bg-nt-primary/95 text-xs font-mono font-bold uppercase transition-all flex items-center gap-1 cursor-pointer disabled:opacity-40"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-1 overflow-x-auto pt-3 pb-1 select-none">
            {[
              "1. Choose Math Model",
              "2. Adjust Settings",
              "3. Get AI Insights"
            ].map((v, i) => {
              const idx = i + 1;
              const isActive = idx === step;
              const isPast = idx < step;
              return (
                <button
                  key={idx}
                  onClick={() => setStep(idx)}
                  className={`flex-1 text-[10px] font-mono font-bold uppercase text-center p-2 border transition-all ${
                    isActive 
                      ? "bg-nt-primary/10 border-nt-primary text-nt-primary" 
                      : isPast 
                        ? "bg-[#0C1F30] border-[#1A3347] text-[#7BA3B8]" 
                        : "bg-[#020B12] border-[#1A3347]/45 text-nt-text-muted hover:border-[#1A3347]"
                  }`}
                >
                  {v}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* MAIN TWO PANEL LAYOUT */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-left">
        
        {/* LEFT COLUMN: ACTIVE WORKSPACE SLIDERS AND FORMS */}
        <div className="lg:col-span-4 bg-[#071420] border-2 border-[#1A3347] p-5 space-y-4 h-fit">
          
          {/* STEP 1: SELECT SIMUALTION MODULE (VISIBLE IF STEP 1 or DEACTIVATE GUIDED) */}
          {(!guidedMode || step === 1) && (
            <div className="space-y-3.5 animate-fade-in">
              <div className="border-b border-[#1A3347] pb-2">
                <span className="text-[10px] font-mono text-[#7BA3B8] uppercase block">GUIDED MENTORSHIP STEP 01</span>
                <h4 className="text-sm font-bold text-white uppercase font-display">Mathematical Module Choice</h4>
              </div>

              <div className="grid grid-cols-1 gap-2">
                {[
                  { id: "power", label: "Statistical Cohort Power", desc: "Calculate sample sizes and alpha variance curves." },
                  { id: "sir", label: "RK4 ODE epidemic spread", desc: "Run Susceptible-Infected-Recovered system simulations." },
                  { id: "kinetics", label: "Michaelis-Menten Enzymes", desc: "Simulate substrate rate velocity shifts under inhibitor fields." },
                  { id: "dose", label: "Hill Sigmoidal Dose", desc: "Plot pharmacological dose response bioactivity values." },
                { id: "custom", label: "Custom Model", desc: "Describe a biological system in plain text — AI builds the ODEs for you." }
                ].map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setActiveTab(m.id as any)}
                    className={`p-3 text-left border transition-all ${
                      activeTab === m.id
                        ? "bg-nt-primary/10 border-nt-primary"
                        : "bg-[#020B12] border-[#1A3347] hover:border-[#1A3347]*2"
                    }`}
                  >
                    <strong className={`text-[11px] block font-mono uppercase font-black ${activeTab === m.id ? "text-nt-primary" : "text-white"}`}>{m.label}</strong>
                    <span className="text-[10px] text-[#7BA3B8]">{m.desc}</span>
                  </button>
                ))}
              </div>

              {guidedMode && (
                <div className="pt-2">
                  <button
                    onClick={() => queryMentorText("explain_equations")}
                    className="w-full py-2 bg-[#0C1F30] border border-[#1A3347] text-white hover:border-nt-primary text-[10px] font-mono font-bold uppercase transition-all"
                  >
                    Explain Equation physics
                  </button>
                </div>
              )}
            </div>
          )}

          {/* STEP 2: SLIDERS CALIBRATION (VISIBLE IF STEP 2 or DEACTIVATE GUIDED) */}
          {(!guidedMode || step === 2) && (
            <div className="space-y-4 animate-fade-in">
              <div className="border-b border-[#1A3347] pb-2">
                <span className="text-[10px] font-mono text-[#7BA3B8] uppercase block">GUIDED MENTORSHIP STEP 02</span>
                <h4 className="text-sm font-bold text-white uppercase font-display">{activeTab.toUpperCase()} Constant Parameters</h4>
              </div>

              {activeTab === "power" && (
                <div className="space-y-4 text-xs">
                  <div className="space-y-1">
                    <div className="flex justify-between text-[#7BA3B8] font-mono text-[9px]">
                      <span>EXPECTED EFFECT SIZE (Cohen's d)</span>
                      <strong className="text-nt-primary font-bold">{effectSize}</strong>
                    </div>
                    <input type="range" min="0.1" max="1.5" step="0.05" value={effectSize} onChange={(e) => setEffectSize(parseFloat(e.target.value))} className="w-full accent-nt-primary" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[#7BA3B8] font-mono text-[9px]">
                      <span>ALPHA ERROR SIGNIFICANCE</span>
                      <strong className="text-nt-primary font-bold">{alpha}</strong>
                    </div>
                    <input type="range" min="0.01" max="0.2" step="0.01" value={alpha} onChange={(e) => setAlpha(parseFloat(e.target.value))} className="w-full accent-nt-primary" />
                  </div>
                </div>
              )}

              {activeTab === "sir" && (
                <div className="space-y-4 text-xs">
                  <div className="space-y-1">
                    <div className="flex justify-between text-[#7BA3B8] font-mono text-[9px]">
                      <span>TRANSMISSION COEFF (&beta;)</span>
                      <strong className="text-nt-primary font-bold">{beta}</strong>
                    </div>
                    <input type="range" min="0.1" max="0.8" step="0.01" value={beta} onChange={(e) => setBeta(parseFloat(e.target.value))} className="w-full accent-nt-primary" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[#7BA3B8] font-mono text-[9px]">
                      <span>RECOVERY COEFF (&gamma;)</span>
                      <strong className="text-nt-primary font-bold">{gamma}</strong>
                    </div>
                    <input type="range" min="0.05" max="0.3" step="0.01" value={gamma} onChange={(e) => setGamma(parseFloat(e.target.value))} className="w-full accent-nt-primary" />
                  </div>
                </div>
              )}

              {activeTab === "kinetics" && (
                <div className="space-y-4 text-xs">
                  <div className="space-y-1 text-xs">
                    <div className="flex justify-between text-[#7BA3B8] font-mono text-[9px]">
                      <span>VMAX LEVEL</span>
                      <strong className="text-nt-primary font-bold">{vMax}</strong>
                    </div>
                    <input type="range" min="10" max="150" step="5" value={vMax} onChange={(e) => setVMax(parseFloat(e.target.value))} className="w-full accent-nt-primary" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[#7BA3B8] font-mono text-[9px]">
                      <span>KM CONSTANT</span>
                      <strong className="text-nt-primary font-bold">{kM}</strong>
                    </div>
                    <input type="range" min="1" max="30" step="1" value={kM} onChange={(e) => setKM(parseFloat(e.target.value))} className="w-full accent-nt-primary" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[#7BA3B8] font-mono text-[9px]">
                      <span>INHIBITOR CONC (mM)</span>
                      <strong className="text-purple-400 font-bold">{inhibitorConc}</strong>
                    </div>
                    <input type="range" min="0" max="10" step="0.5" value={inhibitorConc} onChange={(e) => setInhibitorConc(parseFloat(e.target.value))} className="w-full accent-purple-500" />
                  </div>
                </div>
              )}

              {activeTab === "dose" && (
                <div className="space-y-4 text-xs">
                  <div className="space-y-1">
                    <div className="flex justify-between text-[#7BA3B8] font-mono text-[9px]">
                      <span>EC50 VAL</span>
                      <strong className="text-nt-primary font-bold">{ec50}</strong>
                    </div>
                    <input type="range" min="2" max="100" step="2" value={ec50} onChange={(e) => setEc50(parseFloat(e.target.value))} className="w-full accent-nt-primary" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[#7BA3B8] font-mono text-[9px]">
                      <span>HILL COEFF</span>
                      <strong className="text-nt-primary font-bold">{hillCoeff}</strong>
                    </div>
                    <input type="range" min="0.5" max="3" step="0.1" value={hillCoeff} onChange={(e) => setHillCoeff(parseFloat(e.target.value))} className="w-full accent-nt-primary" />
                  </div>
                </div>
              )}

              {guidedMode && (
                <div className="pt-2 space-y-2">
                  <button
                    onClick={() => queryMentorText("verify_params")}
                    className="w-full py-2 bg-[#0C1F30] border border-[#1A3347] text-white hover:border-nt-primary text-[10px] font-mono font-bold uppercase transition-all"
                  >
                    Are my parameters realistic?
                  </button>
                  {activeTab === "kinetics" && (
                    <button
                      onClick={() => queryMentorText("explain_inhibition")}
                      className="w-full py-2 bg-[#0C1F30] border border-[#1A3347] text-white hover:border-nt-primary text-[10px] font-mono font-bold uppercase transition-all"
                    >
                      Explain apparent Km velocity shifts
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* STEP 3: RUN CALCULATIONS (VISIBLE IF STEP 3 or DEACTIVATE GUIDED) */}
          {(!guidedMode || step === 3) && (
            <div className="space-y-4 animate-fade-in border-t border-[#1A3347] pt-4 lg:border-t-0 lg:pt-0">
              <div className="border-b border-[#1A3347] pb-2">
                <span className="text-[10px] font-mono text-[#7BA3B8] uppercase block">GUIDED MENTORSHIP STEP 03</span>
                <h4 className="text-sm font-bold text-white uppercase font-display">Compile ODE advisor report</h4>
              </div>

              <p className="text-xs text-[#7BA3B8] leading-relaxed">
                Render the physical simulation curves and query the server-side AI model to write high-resolution research expansions for your notebook.
              </p>

              <button
                id="run-simulation-advisor"
                onClick={handleQueryAI}
                disabled={loadingInsights}
                className="w-full py-3 px-4 bg-nt-primary text-slate-950 hover:bg-nt-primary/95 font-black tracking-wider uppercase transition-colors flex items-center justify-center gap-2 cursor-pointer text-xs disabled:opacity-45"
              >
                {loadingInsights ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Calculating transient state vectors...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-slate-950 animate-pulse" />
                    Generate Mathematical Advice
                  </>
                )}
              </button>
            </div>
          )}

        </div>

        {/* RIGHT COLUMN: RECHARTS GRAPH & ADVISOR FEEDBACK PRINT */}
        <div className="lg:col-span-8 space-y-4">
          
          {/* Scientific mentor guidance box */}
          {mentorFeedback && guidedMode && (
            <div className="bg-[#071420] border-2 border-nt-brass/50 p-5 text-xs text-left animate-fade-in space-y-2 border-l-4 border-l-nt-brass rounded">
              <span className="flex items-center gap-1.5 font-bold text-nt-brass uppercase font-mono text-[9px] tracking-widest">
                <AlertCircle className="w-4 h-4 text-nt-brass" />
                Thermodynamic Formula Insight
              </span>
              <div className="text-white leading-relaxed select-text font-sans whitespace-pre-wrap">
                {mentorFeedback}
              </div>
            </div>
          )}

          {/* SIMULATION VISUAL CHART CONTAINER */}              {(activeTab === "power" || activeTab === "sir" || activeTab === "kinetics" || activeTab === "dose") && (
            <div className="bg-[#071420] border-2 border-[#1A3347] p-5 space-y-4 rounded-xl">
              {/* Visualization Tabs */}
              <div className="flex border-b border-[#1A3347] pb-2 mb-2">
                <button
                  onClick={() => setVisTab("timeseries")}
                  className={`px-3 py-1.5 text-[10px] font-mono font-bold uppercase transition-all cursor-pointer ${
                    visTab === "timeseries" ? "bg-[#00C2A8] text-slate-950" : "text-[#7BA3B8] hover:text-white bg-[#020B12]"
                  }`}
                >
                  Time Series
                </button>
                {(activeTab === "sir" || activeTab === ("custom" as string)) && (
                  <button
                    onClick={() => setVisTab("phaseportrait")}
                    className={`px-3 py-1.5 text-[10px] font-mono font-bold uppercase transition-all cursor-pointer ${
                      visTab === "phaseportrait" ? "bg-[#00C2A8] text-slate-950" : "text-[#7BA3B8] hover:text-white bg-[#020B12]"
                    }`}
                  >
                    Phase Portrait
                  </button>
                )}
                <button
                  onClick={() => setVisTab("sensitivity")}
                  className={`px-3 py-1.5 text-[10px] font-mono font-bold uppercase transition-all cursor-pointer ${
                    visTab === "sensitivity" ? "bg-[#00C2A8] text-slate-950" : "text-[#7BA3B8] hover:text-white bg-[#020B12]"
                  }`}
                >
                  Sensitivity
                </button>
              </div>

              <span className="text-[10px] font-mono font-black text-[#E8F4F8] uppercase tracking-widest block border-b border-[#1A3347] pb-2">
                {visTab === "timeseries" && "Simulation plot viewer"}
                {visTab === "phaseportrait" && "Phase Portrait — Trajectory"}
                {visTab === "sensitivity" && `How sensitive is this model to ${sensitivityParam || "parameters"}?`}
              </span>

              {/* Timeseries Tab */}
              {visTab === "timeseries" && (
                <>
              {/* Model 1: Power Chart */}
              {activeTab === "power" && (
                <div className="space-y-4 text-xs font-sans">
                  <div className="p-3 bg-[#020B12] border border-[#1A3347] font-mono text-[10px] text-left">
                    Required Sample Size: <strong className="text-nt-primary text-xs font-black">{currentRequiredN} subjects per cell</strong>
                  </div>
                  <div className="h-[250px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={powerData} margin={{ top: 10, right: 20, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1A3347" />
                        <XAxis dataKey="powerPercentage" stroke="#7BA3B8" fontSize={9} label={{ value: "Power (%)", position: "insideBottom", offset: -5 }} />
                        <YAxis stroke="#7BA3B8" fontSize={9} />
                        <Tooltip contentStyle={{ backgroundColor: "#020B12", borderColor: "#1A3347" }} />
                        <Line type="monotone" dataKey="sampleSize" name="N size" stroke="#00C2A8" strokeWidth={3} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {/* Model 2: Epidemic SIR ODE */}
              {activeTab === "sir" && (
                <div className="space-y-4">
                  <div className="p-3 bg-[#020B12] border border-[#1A3347] text-[10px] font-mono text-[#A67C2E] flex justify-between">
                    <span>Reproduction Ratio: <strong>R0 = {(beta / gamma).toFixed(2)}</strong></span>
                    <span className="text-red-400 font-bold">{beta / gamma > 1.0 ? "Active Epidemic Threshold" : "Damped Curve"}</span>
                  </div>
                  <div className="h-[250px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={sirData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1A3347" />
                        <XAxis dataKey="Day" stroke="#7BA3B8" fontSize={9} />
                        <YAxis stroke="#7BA3B8" fontSize={9} />
                        <Tooltip contentStyle={{ backgroundColor: "#020B12", borderColor: "#1A3347" }} />
                        <Legend verticalAlign="top" height={36} />
                        <Area type="monotone" dataKey="Susceptible" stroke="#475569" fill="#1e293b" />
                        <Area type="monotone" dataKey="Infected" stroke="#a855f7" fill="#c084fc" fillOpacity={0.2} />
                        <Area type="monotone" dataKey="Recovered" stroke="#10b981" fill="#34d399" fillOpacity={0.1} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {/* Model 3: Michaelis Menten Kinetics */}
              {activeTab === "kinetics" && (
                <div className="space-y-4">
                  <div className="p-3 bg-[#020B12] border border-[#1A3347] text-[10px] font-mono text-[#E8F4F8] text-left">
                    Competitive inhibition Apparent Km shift: <strong className="text-purple-400 font-bold">{(kM * (1 + inhibitorConc / inhibitorKi)).toFixed(1)} mM</strong> (Standard: {kM} mM)
                  </div>
                  <div className="h-[250px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={kineticsData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1A3347" />
                        <XAxis dataKey="substrate" stroke="#7BA3B8" fontSize={9} />
                        <YAxis stroke="#7BA3B8" fontSize={9} />
                        <Tooltip contentStyle={{ backgroundColor: "#020B12", borderColor: "#1A3347" }} />
                        <Legend verticalAlign="top" height={36} />
                        <Line type="monotone" dataKey="controlVelocity" name="Control (Standard)" stroke="#14b8a6" strokeWidth={3} dot={false} />
                        <Line type="monotone" dataKey="inhibitedVelocity" name="With Inhibitor Apparent" stroke="#a855f7" strokeWidth={2} strokeDasharray="4 4" dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {/* Model 5: Custom Model (Tellurium/Antimony-inspired) */}
              {activeTab === ("custom" as string) && customModel && customModelData.length > 0 && (
                <div className="h-[250px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={customModelData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1A3347" />
                      <XAxis dataKey="t" stroke="#7BA3B8" fontSize={9} label={{ value: "Time", position: "insideBottom", offset: -5 }} />
                      <YAxis stroke="#7BA3B8" fontSize={9} />
                      <Tooltip contentStyle={{ backgroundColor: "#020B12", borderColor: "#1A3347" }} />
                      <Legend verticalAlign="top" height={36} />
                      {(customModel.variables || []).map((v: any, i: number) => {
                        const colors = ["#a855f7", "#14b8a6", "#f59e0b", "#38bdf8"];
                        return (
                          <Line key={v.name} type="monotone" dataKey={v.name} name={v.name} stroke={colors[i % colors.length]} strokeWidth={2} dot={false} />
                        );
                      })}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}

              {/* Model 4: Dose response Hill curve */}
              {activeTab === "dose" && (
                <div className="h-[250px] pt-4">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={doseResponseData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1A3347" />
                      <XAxis dataKey="dose" stroke="#7BA3B8" fontSize={9} />
                      <YAxis stroke="#7BA3B8" fontSize={9} />
                      <Tooltip contentStyle={{ backgroundColor: "#020B12", borderColor: "#1A3347" }} />
                      <Line type="basis" dataKey="response" name="Response %" stroke="#10b981" strokeWidth={3} dot={false} />
                      <ReferenceLine x={ec50} stroke="#38bdf8" strokeDasharray="4 4" label={{ value: `EC50 = ${ec50}`, fill: "#38bdf8", fontSize: 9, position: "top" }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
              </>
              )}

              {/* Phase Portrait Tab — enhanced with gradient trajectory */}
              {visTab === "phaseportrait" && activeTab === "sir" && (
                <div className="h-[320px] animate-fade-in">
                  <ResponsiveContainer width="100%" height="100%">
                    <ScatterChart margin={{ top: 20, right: 20, left: 20, bottom: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1A3347" />
                      <XAxis type="number" dataKey="Susceptible" name="Susceptible" stroke="#7BA3B8" fontSize={10} label={{ value: "Susceptible Population", position: "bottom", fill: "#7BA3B8", fontSize: 10 }} />
                      <YAxis type="number" dataKey="Infected" name="Infected" stroke="#7BA3B8" fontSize={10} label={{ value: "Infected Population", angle: -90, position: "insideLeft", fill: "#7BA3B8", fontSize: 10 }} />
                      <Tooltip contentStyle={{ backgroundColor: "#020B12", borderColor: "#1A3347" }} />
                      <Legend />
                      <Scatter name="Phase Trajectory" data={sirData.filter((d: any, i: number) => i % 3 === 0)} fill="#00C2A8" line={{ stroke: '#00C2A8', strokeWidth: 2 }} shape="circle" isAnimationActive={true} animationDuration={1500} animationEasing="ease-out">
                        {sirData.filter((d: any, i: number) => i % 3 === 0).map((entry: any, index: number) => {
                          const total = Math.floor(sirData.length / 3);
                          const progress = index / total;
                          // Gradient: red → amber → teal → blue
                          const r = Math.round(255 - progress * 255);
                          const g = Math.round(50 + progress * 192);
                          const b = Math.round(50 + progress * 180);
                          const opacity = 0.4 + progress * 0.6;
                          return <Cell key={index} fill={`rgba(${r}, ${g}, ${b}, ${opacity})`} />;
                        })}
                      </Scatter>
                    </ScatterChart>
                  </ResponsiveContainer>
                  <div className="text-center text-[9px] text-[#7BA3B8] font-mono mt-1">
                    Trajectory gradient: <span className="text-red-400">●</span> Start <span className="text-amber-400">●</span> → <span className="text-teal-400">●</span> → <span className="text-blue-400">●</span> End
                  </div>
                </div>
              )}

              {/* Sensitivity Analysis Tab — enhanced with color gradient from red to teal to blue */}
              {visTab === "sensitivity" && (
                <div className="space-y-4 animate-fade-in">
                  {!sensitivityData && (
                    <div className="text-center py-4">
                      <button
                        onClick={handleSensitivityAnalysis}
                        disabled={sensitivityLoading}
                        className="px-4 py-2 bg-[#00C2A8] text-slate-950 font-mono font-bold text-xs hover:bg-teal-400 transition-colors cursor-pointer"
                      >
                        <Target className="w-3.5 h-3.5 inline mr-1" />
                        Run Sensitivity Analysis
                      </button>
                      <p className="text-[10px] text-[#7BA3B8] font-mono mt-2">
                        Varies the primary parameter ±10% and ±20% to show impact on model output
                      </p>
                    </div>
                  )}
                  {sensitivityData && (
                    <div className="h-[300px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={sensitivityData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#1A3347" />
                          <XAxis dataKey={activeTab === "power" ? "power" : activeTab === "sir" ? "day" : activeTab === "kinetics" ? "substrate" : "dose"} stroke="#7BA3B8" fontSize={9} />
                          <YAxis stroke="#7BA3B8" fontSize={9} />
                          <Tooltip contentStyle={{ backgroundColor: "#020B12", borderColor: "#1A3347" }} />
                          <Legend verticalAlign="top" height={36} />
                          {/* Gradient palette: red → orange → teal → blue → indigo */}
                          <Line type="monotone" dataKey="delta_-20" name="-20%" stroke="#ef4444" strokeWidth={1.5} dot={false} isAnimationActive={true} animationDuration={600} />
                          <Line type="monotone" dataKey="delta_-10" name="-10%" stroke="#f97316" strokeWidth={1.5} dot={false} isAnimationActive={true} animationDuration={800} />
                          <Line type="monotone" dataKey="delta_0" name="Baseline" stroke="#00C2A8" strokeWidth={3} dot={false} isAnimationActive={true} animationDuration={1000} />
                          <Line type="monotone" dataKey="delta_10" name="+10%" stroke="#3b82f6" strokeWidth={1.5} dot={false} isAnimationActive={true} animationDuration={1200} />
                          <Line type="monotone" dataKey="delta_20" name="+20%" stroke="#6366f1" strokeWidth={1.5} dot={false} isAnimationActive={true} animationDuration={1400} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                  {sensitivityData && (
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-[9px] text-[#7BA3B8] font-mono">
                        <span>Parameter varied: <span className="text-[#00C2A8] font-bold">{sensitivityParam}</span></span>
                        <span>·</span>
                        <span>Range: <span className="text-red-400">-20%</span> to <span className="text-indigo-400">+20%</span></span>
                      </div>
                      <button
                        onClick={() => setSensitivityData(null)}
                        className="text-[9px] text-[#7BA3B8] hover:text-white font-mono cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}{insights && (
            <div className="bg-[#071420] border-2 border-[#1A3347] p-5 space-y-3 rounded-xl animate-fade-in text-xs text-left">
              <span className="text-[10px] font-mono font-black text-nt-primary uppercase tracking-widest block border-b border-[#1A3347] pb-2">
                Simulations Advisor Insight report
              </span>
              <div className="text-white font-sans leading-relaxed whitespace-pre-wrap max-h-[300px] overflow-y-auto pr-2">
                {insights}
              </div>
            </div>
          )}

          {insightsError && (
            <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-400 text-xs rounded-lg font-mono">
              ⚠️ {insightsError}
            </div>
          )}

        </div>

      </div>

    </div>
  );
}
