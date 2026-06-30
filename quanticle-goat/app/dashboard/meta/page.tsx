'use client';

import { useState, useMemo, useCallback } from 'react';
import {
  Plus,
  Trash2,
  FlaskConical,
  BarChart3,
  GitBranch,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  Info,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';

type OutcomeType = 'binary' | 'continuous';
type EffectMeasure = 'OR' | 'RR' | 'RD' | 'SMD';
type ModelType = 'fixed' | 'random' | 'auto';

interface BinaryStudy {
  id: string;
  name: string;
  type: 'binary';
  trt_events: number;
  trt_total: number;
  ctrl_events: number;
  ctrl_total: number;
  subgroup: string;
}

interface ContinuousStudy {
  id: string;
  name: string;
  type: 'continuous';
  trt_mean: number;
  trt_sd: number;
  trt_n: number;
  ctrl_mean: number;
  ctrl_sd: number;
  ctrl_n: number;
  subgroup: string;
}

type Study = BinaryStudy | ContinuousStudy;

interface EffectResult {
  study: Study;
  effect: number;
  logEffect: number;
  se: number;
  ciLow: number;
  ciHigh: number;
  weight: number;
  variance: number;
}

interface PooledResult {
  effect: number;
  ciLow: number;
  ciHigh: number;
  se: number;
  z: number;
  p: number;
}

interface HeterogeneityResult {
  Q: number;
  df: number;
  pQ: number;
  I2: number;
  tau2: number;
  H: number;
  interpretation: string;
  recommendedModel: ModelType;
}

function lnGamma(z: number): number {
  const c = [
    76.18009172947146, -86.50532032941677, 24.01409824083091,
    -1.231739572450155, 0.001208650973866179, -0.000005395239384953,
  ];
  const x = z;
  let y = z;
  let tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (let j = 0; j < 6; j++) {
    y += 1;
    ser += c[j] / y;
  }
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

function regularizedGammaP(a: number, x: number): number {
  if (x < 0) return 0;
  if (x === 0) return 0;
  if (x < a + 1) {
    let ap = a;
    let sum = 1.0 / a;
    let del = sum;
    for (let n = 1; n <= 200; n++) {
      ap += 1;
      del *= x / ap;
      sum += del;
      if (Math.abs(del) < Math.abs(sum) * 1e-10) break;
    }
    return sum * Math.exp(-x + a * Math.log(x) - lnGamma(a));
  } else {
    let b = x + 1 - a;
    let c = 1.0 / 1e-30;
    let d = 1.0 / b;
    let h = d;
    for (let i = 1; i <= 200; i++) {
      const an = -i * (i - a);
      b += 2;
      d = an * d + b;
      if (Math.abs(d) < 1e-30) d = 1e-30;
      c = b + an / c;
      if (Math.abs(c) < 1e-30) c = 1e-30;
      d = 1.0 / d;
      const del = d * c;
      h *= del;
      if (Math.abs(del - 1) < 1e-10) break;
    }
    return 1 - h * Math.exp(-x + a * Math.log(x) - lnGamma(a));
  }
}

function chiSquaredPValue(x: number, df: number): number {
  if (x <= 0) return 1;
  return 1 - regularizedGammaP(df / 2, x / 2);
}

function normalCDF(z: number): number {
  const a1 = 0.254829592, a2 = -0.284496736, a3 = 1.421413741;
  const a4 = -1.453152027, a5 = 1.061405429, p = 0.3275911;
  const sign = z < 0 ? -1 : 1;
  const absZ = Math.abs(z);
  const t = 1.0 / (1.0 + p * absZ);
  const y = 1 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-absZ * absZ / 2);
  return 0.5 * (1 + sign * y);
}

function normalQuantile(p: number): number {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  if (p === 0.5) return 0;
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
  const pLow = 0.02425;
  const pHigh = 1 - pLow;
  let q: number, r: number;
  if (p < pLow) {
    q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  } else if (p <= pHigh) {
    q = p - 0.5;
    r = q * q;
    return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  } else {
    q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
}

function tQuantile(p: number, df: number): number {
  const z = normalQuantile(p);
  const g1 = (z * z * z + 3 * z) / (4 * df);
  const g2 = (5 * z * z * z * z * z + 16 * z * z * z + 3 * z) / (96 * df * df);
  return z + g1 + g2;
}

const SUBGROUP_COLORS = [
  '#8b5cf6', '#10b981', '#f59e0b', '#ef4444', '#06b6d4',
  '#ec4899', '#84cc16', '#f97316',
];

function getFormulaText(measure: EffectMeasure, outcomeType: OutcomeType): string {
  if (outcomeType === 'continuous' && measure === 'SMD') {
    return 'd = (M₁ − M₂) / S_pooled,  SE = √(n₁+n₂)/(n₁·n₂) + d²/(2·(n₁+n₂))';
  }
  switch (measure) {
    case 'OR': return 'OR = (a·d) / (b·c),  SE(ln OR) = √(1/a + 1/b + 1/c + 1/d)';
    case 'RR': return 'RR = [a/(a+b)] / [c/(c+d)],  SE(ln RR) = √(1/a − 1/(a+b) + 1/c − 1/(c+d))';
    case 'RD': return 'RD = a/(a+b) − c/(c+d),  SE = √(p₁(1−p₁)/n₁ + p₂(1−p₂)/n₂)';
    default: return '';
  }
}

function computeBinaryEffect(
  a: number, b: number, c: number, d: number, measure: EffectMeasure
): { effect: number; logEffect: number; se: number } {
  const ac = a + 0.5, bc = b + 0.5, cc = c + 0.5, dc = d + 0.5;
  switch (measure) {
    case 'OR': {
      const logOR = Math.log((ac * dc) / (bc * cc));
      const se = Math.sqrt(1 / ac + 1 / bc + 1 / cc + 1 / dc);
      return { effect: Math.exp(logOR), logEffect: logOR, se };
    }
    case 'RR': {
      const p1 = a / (a + b), p2 = c / (c + d);
      const rr = p1 / p2;
      const logRR = Math.log(rr);
      const se = Math.sqrt(1 / ac - 1 / (ac + bc) + 1 / cc - 1 / (cc + dc));
      return { effect: rr, logEffect: logRR, se };
    }
    case 'RD': {
      const p1 = a / (a + b), p2 = c / (c + d);
      const rd = p1 - p2;
      const se = Math.sqrt((p1 * (1 - p1)) / (a + b) + (p2 * (1 - p2)) / (c + d));
      return { effect: rd, logEffect: rd, se };
    }
    default: {
      const logOR = Math.log((ac * dc) / (bc * cc));
      const se = Math.sqrt(1 / ac + 1 / bc + 1 / cc + 1 / dc);
      return { effect: Math.exp(logOR), logEffect: logOR, se };
    }
  }
}

function computeContinuousEffect(
  m1: number, sd1: number, n1: number,
  m2: number, sd2: number, n2: number,
): { effect: number; logEffect: number; se: number } {
  const sp = Math.sqrt(((n1 - 1) * sd1 * sd1 + (n2 - 1) * sd2 * sd2) / (n1 + n2 - 2));
  const d = sp > 0 ? (m1 - m2) / sp : 0;
  const se = Math.sqrt((n1 + n2) / (n1 * n2) + (d * d) / (2 * (n1 + n2)));
  return { effect: d, logEffect: d, se };
}

function computeEffects(
  studies: Study[], measure: EffectMeasure
): EffectResult[] {
  const raw = studies.map((study) => {
    let effect: number, logEffect: number, se: number;
    if (study.type === 'binary') {
      const a = study.trt_events;
      const b = study.trt_total - a;
      const c = study.ctrl_events;
      const d = study.ctrl_total - c;
      const r = computeBinaryEffect(a, b, c, d, measure);
      effect = r.effect;
      logEffect = r.logEffect;
      se = r.se;
    } else {
      const r = computeContinuousEffect(
        study.trt_mean, study.trt_sd, study.trt_n,
        study.ctrl_mean, study.ctrl_sd, study.ctrl_n,
      );
      effect = r.effect;
      logEffect = r.logEffect;
      se = r.se;
    }
    const variance = se * se;
    const ciLow = logEffect - 1.96 * se;
    const ciHigh = logEffect + 1.96 * se;
    return { study, effect, logEffect, se, ciLow, ciHigh, weight: 0, variance };
  });
  return raw;
}

function computePooled(
  effects: EffectResult[], tau2: number, measure: EffectMeasure
): PooledResult {
  if (effects.length === 0) {
    return { effect: 0, ciLow: 0, ciHigh: 0, se: 0, z: 0, p: 1 };
  }
  const weights = effects.map((e) => 1 / (e.variance + tau2));
  const totalW = weights.reduce((s, w) => s + w, 0);
  if (totalW === 0) return { effect: 0, ciLow: 0, ciHigh: 0, se: 0, z: 0, p: 1 };

  const pooledLog = weights.reduce((s, w, i) => s + w * effects[i].logEffect, 0) / totalW;
  const se = Math.sqrt(1 / totalW);
  const z = se > 0 ? pooledLog / se : 0;
  const p = 2 * (1 - normalCDF(Math.abs(z)));

  const isRatio = measure === 'OR' || measure === 'RR';
  const effect = isRatio ? Math.exp(pooledLog) : pooledLog;
  const ciLow = isRatio ? Math.exp(pooledLog - 1.96 * se) : pooledLog - 1.96 * se;
  const ciHigh = isRatio ? Math.exp(pooledLog + 1.96 * se) : pooledLog + 1.96 * se;

  return { effect, ciLow, ciHigh, se, z, p };
}

function computeWeights(
  effects: EffectResult[], tau2: number
): EffectResult[] {
  const weights = effects.map((e) => 1 / (e.variance + tau2));
  const totalW = weights.reduce((s, w) => s + w, 0);
  return effects.map((e, i) => ({
    ...e,
    weight: totalW > 0 ? weights[i] / totalW : 0,
  }));
}

function computeHeterogeneity(
  effects: EffectResult[], _measure: EffectMeasure
): HeterogeneityResult {
  const k = effects.length;
  if (k < 2) {
    return {
      Q: 0, df: 0, pQ: 1, I2: 0, tau2: 0, H: 1,
      interpretation: 'Need at least 2 studies for heterogeneity analysis.',
      recommendedModel: 'fixed',
    };
  }

  const fixedWeights = effects.map((e) => 1 / e.variance);
  const totalW = fixedWeights.reduce((s, w) => s + w, 0);
  const pooledLogW = fixedWeights.map((w) => w / totalW);
  const pooledLog = pooledLogW.reduce((s, w, i) => s + w * effects[i].logEffect, 0);

  const Q = fixedWeights.reduce(
    (s, w, i) => s + w * (effects[i].logEffect - pooledLog) ** 2, 0
  );
  const df = k - 1;
  const pQ = chiSquaredPValue(Q, df);
  const I2 = Math.max(0, ((Q - df) / Q) * 100);

  const sumW = totalW;
  const sumW2 = fixedWeights.reduce((s, w) => s + w * w, 0);
  const C = sumW - sumW2 / sumW;
  const tau2 = Math.max(0, (Q - df) / C);
  const H = totalW > 0 ? Math.sqrt(Q / df) : 1;

  let interpretation = '';
  if (I2 < 25) interpretation = `I² = ${I2.toFixed(1)}% indicates low heterogeneity.`;
  else if (I2 < 50) interpretation = `I² = ${I2.toFixed(1)}% indicates moderate heterogeneity.`;
  else if (I2 < 75) interpretation = `I² = ${I2.toFixed(1)}% indicates substantial heterogeneity.`;
  else interpretation = `I² = ${I2.toFixed(1)}% indicates considerable heterogeneity.`;

  const recommendedModel: ModelType = I2 > 50 || pQ < 0.1 ? 'random' : 'fixed';

  return { Q: +Q.toFixed(3), df, pQ: +pQ.toFixed(4), I2: +I2.toFixed(1), tau2: +tau2.toFixed(4), H: +H.toFixed(3), interpretation, recommendedModel };
}

function computeEggerTest(effects: EffectResult[]): { intercept: number; se: number; t: number; p: number } {
  const k = effects.length;
  if (k < 3) return { intercept: NaN, se: NaN, t: NaN, p: NaN };

  const precision = effects.map((e) => 1 / e.se);
  const standardized = effects.map((e) => e.logEffect / e.se);

  const n = k;
  const sumX = precision.reduce((s, p) => s + p, 0);
  const sumY = standardized.reduce((s, v) => s + v, 0);
  const sumXY = precision.reduce((s, p, i) => s + p * standardized[i], 0);
  const sumX2 = precision.reduce((s, p) => s + p * p, 0);

  const denom = n * sumX2 - sumX * sumX;
  if (Math.abs(denom) < 1e-12) return { intercept: NaN, se: NaN, t: NaN, p: NaN };

  const slope = (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;

  const residuals = precision.map((p, i) => standardized[i] - intercept - slope * p);
  const sse = residuals.reduce((s, r) => s + r * r, 0);
  const mse = sse / (n - 2);
  const seIntercept = Math.sqrt(mse * sumX2 / denom);
  const tStat = seIntercept > 0 ? intercept / seIntercept : 0;
  const df = n - 2;

  const t2 = tStat * tStat;
  const pValue = regularizedGammaP(df / 2, (df * t2) / (2 * (df + t2)));

  return {
    intercept: +intercept.toFixed(4),
    se: +seIntercept.toFixed(4),
    t: +tStat.toFixed(3),
    p: +pValue.toFixed(4),
  };
}

function computePredictionInterval(
  pooled: PooledResult, tau2: number, k: number, measure: EffectMeasure
): { piLow: number; piHigh: number } {
  if (k < 3 || tau2 <= 0) {
    return { piLow: pooled.ciLow, piHigh: pooled.ciHigh };
  }
  const tCrit = tQuantile(0.975, k - 2);
  const piSE = Math.sqrt(tau2 + pooled.se * pooled.se);
  const isRatio = measure === 'OR' || measure === 'RR';
  const logPooled = isRatio ? Math.log(pooled.effect) : pooled.effect;

  if (isRatio) {
    return {
      piLow: Math.exp(logPooled - tCrit * piSE),
      piHigh: Math.exp(logPooled + tCrit * piSE),
    };
  }
  return {
    piLow: logPooled - tCrit * piSE,
    piHigh: logPooled + tCrit * piSE,
  };
}

export default function MetaAnalysisPage() {
  const [outcomeType, setOutcomeType] = useState<OutcomeType>('binary');
  const [measure, setMeasure] = useState<EffectMeasure>('OR');
  const [modelType, setModelType] = useState<ModelType>('auto');

  const [studies, setStudies] = useState<Study[]>([
    { id: '1', name: 'Smith 2019', type: 'binary', trt_events: 30, trt_total: 100, ctrl_events: 45, ctrl_total: 100, subgroup: 'Group A' },
    { id: '2', name: 'Jones 2020', type: 'binary', trt_events: 20, trt_total: 80, ctrl_events: 35, ctrl_total: 90, subgroup: 'Group A' },
    { id: '3', name: 'Lee 2021', type: 'binary', trt_events: 15, trt_total: 60, ctrl_events: 25, ctrl_total: 70, subgroup: 'Group B' },
    { id: '4', name: 'Patel 2022', type: 'binary', trt_events: 40, trt_total: 150, ctrl_events: 50, ctrl_total: 140, subgroup: 'Group B' },
    { id: '5', name: 'Kim 2023', type: 'binary', trt_events: 10, trt_total: 50, ctrl_events: 20, ctrl_total: 55, subgroup: 'Group A' },
  ]);

  const subgroups = useMemo(() => {
    const s = new Set(studies.map((st) => st.subgroup).filter(Boolean));
    return Array.from(s);
  }, [studies]);

  const handleOutcomeTypeChange = useCallback((t: OutcomeType) => {
    setOutcomeType(t);
    setMeasure(t === 'continuous' ? 'SMD' : 'OR');
    if (t === 'continuous') {
      setStudies(
        studies.map((s) => {
          if (s.type === 'continuous') return s;
          return {
            id: s.id,
            name: s.name,
            type: 'continuous' as const,
            trt_mean: 5.2,
            trt_sd: 2.1,
            trt_n: s.type === 'binary' ? s.trt_total : 50,
            ctrl_mean: 4.0,
            ctrl_sd: 2.3,
            ctrl_n: s.type === 'binary' ? s.ctrl_total : 50,
            subgroup: s.subgroup,
          };
        })
      );
    } else {
      setStudies(
        studies.map((s) => {
          if (s.type === 'binary') return s;
          return {
            id: s.id,
            name: s.name,
            type: 'binary' as const,
            trt_events: Math.round(s.trt_mean * s.trt_n / 10),
            trt_total: s.trt_n,
            ctrl_events: Math.round(s.ctrl_mean * s.ctrl_n / 10),
            ctrl_total: s.ctrl_n,
            subgroup: s.subgroup,
          };
        })
      );
    }
  }, [studies]);

  const addStudy = useCallback(() => {
    const id = Date.now().toString();
    const sg = subgroups.length > 0 ? subgroups[0] : 'Group A';
    if (outcomeType === 'binary') {
      setStudies((prev) => [
        ...prev,
        { id, name: `Study ${prev.length + 1}`, type: 'binary', trt_events: 0, trt_total: 0, ctrl_events: 0, ctrl_total: 0, subgroup: sg },
      ]);
    } else {
      setStudies((prev) => [
        ...prev,
        { id, name: `Study ${prev.length + 1}`, type: 'continuous', trt_mean: 0, trt_sd: 1, trt_n: 30, ctrl_mean: 0, ctrl_sd: 1, ctrl_n: 30, subgroup: sg },
      ]);
    }
  }, [outcomeType, subgroups]);

  const removeStudy = useCallback((id: string) => {
    setStudies((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const updateStudy = useCallback((id: string, field: string, value: string | number) => {
    setStudies((prev) =>
      prev.map((s) => {
        if (s.id !== id) return { ...s, [field]: value } as Study;
        if (field === 'name' || field === 'subgroup') return { ...s, [field]: value } as Study;
        return { ...s, [field]: Number(value) } as Study;
      })
    );
  }, []);

  const activeMeasure = outcomeType === 'continuous' ? 'SMD' : measure;
  const isRatio = activeMeasure === 'OR' || activeMeasure === 'RR';

  const allEffects = useMemo(
    () => computeEffects(studies, activeMeasure),
    [studies, activeMeasure]
  );

  const heterogeneity = useMemo(
    () => computeHeterogeneity(allEffects, activeMeasure),
    [allEffects, activeMeasure]
  );

  const tau2 = modelType === 'fixed' ? 0 : modelType === 'random' ? heterogeneity.tau2 : heterogeneity.recommendedModel === 'random' ? heterogeneity.tau2 : 0;

  const weightedEffects = useMemo(
    () => computeWeights(allEffects, tau2),
    [allEffects, tau2]
  );

  const pooled = useMemo(
    () => computePooled(weightedEffects, tau2, activeMeasure),
    [weightedEffects, tau2, activeMeasure]
  );

  const predictionInterval = useMemo(
    () => computePredictionInterval(pooled, tau2, studies.length, activeMeasure),
    [pooled, tau2, studies.length, activeMeasure]
  );

  const eggerTest = useMemo(() => computeEggerTest(allEffects), [allEffects]);

  const subgroupAnalyses = useMemo(() => {
    if (subgroups.length < 2) return [];
    return subgroups.map((sg) => {
      const sgEffects = computeEffects(
        studies.filter((s) => s.subgroup === sg), activeMeasure
      );
      const sgHetero = computeHeterogeneity(sgEffects, activeMeasure);
      const sgTau2 = sgHetero.recommendedModel === 'random' ? sgHetero.tau2 : 0;
      const sgWeighted = computeWeights(sgEffects, sgTau2);
      const sgPooled = computePooled(sgWeighted, sgTau2, activeMeasure);
      return { name: sg, effects: sgWeighted, pooled: sgPooled, heterogeneity: sgHetero, tau2: sgTau2 };
    });
  }, [subgroups, studies, activeMeasure]);

  const qBetween = useMemo(() => {
    if (subgroupAnalyses.length < 2) return null;
    const grandWeights = allEffects.map((e) => 1 / (e.variance + tau2));
    const grandTotalW = grandWeights.reduce((s, w) => s + w, 0);
    const grandPooledLog = grandWeights.reduce((s, w, i) => s + w * allEffects[i].logEffect, 0) / grandTotalW;

    let qBetween = 0;
    for (const sg of subgroupAnalyses) {
      const sgLogPooled = isRatio ? Math.log(sg.pooled.effect) : sg.pooled.effect;
      const sgWeight = sg.effects.reduce((s, e) => s + 1 / (e.variance + sg.tau2), 0);
      qBetween += sgWeight * (sgLogPooled - grandPooledLog) ** 2;
    }
    const df = subgroupAnalyses.length - 1;
    const p = chiSquaredPValue(qBetween, df);
    return { Q: +qBetween.toFixed(3), df, p: +p.toFixed(4) };
  }, [subgroupAnalyses, allEffects, tau2, isRatio]);

  const leaveOneOut = useMemo(() => {
    if (studies.length < 3) return [];
    return studies.map((leftOut, i) => {
      const remaining = allEffects.filter((_, j) => j !== i);
      const remWeights = remaining.map((e) => 1 / (e.variance + tau2));
      const remTotalW = remWeights.reduce((s, w) => s + w, 0);
      const remPooledLog = remWeights.reduce((s, w, j) => s + w * remaining[j].logEffect, 0) / remTotalW;
      const remSE = Math.sqrt(1 / remTotalW);

      const effect = isRatio ? Math.exp(remPooledLog) : remPooledLog;
      const ciLow = isRatio ? Math.exp(remPooledLog - 1.96 * remSE) : remPooledLog - 1.96 * remSE;
      const ciHigh = isRatio ? Math.exp(remPooledLog + 1.96 * remSE) : remPooledLog + 1.96 * remSE;

      const overallEffect = pooled.effect;
      const pctChange = overallEffect !== 0 ? Math.abs(((effect - overallEffect) / overallEffect) * 100) : 0;

      return {
        leftOut: leftOut.name,
        effect: +effect.toFixed(4),
        ciLow: +ciLow.toFixed(4),
        ciHigh: +ciHigh.toFixed(4),
        pctChange: +pctChange.toFixed(1),
        flipsConclusion: isRatio
          ? (pooled.ciLow >= 1 && ciHigh < 1) || (pooled.ciHigh <= 1 && ciLow > 1)
          : (pooled.ciLow >= 0 && ciHigh < 0) || (pooled.ciHigh <= 0 && ciLow > 0),
      };
    });
  }, [studies, allEffects, tau2, pooled, isRatio]);

  const [expandedSection, setExpandedSection] = useState<string | null>('studies');

  const toggleSection = (section: string) => {
    setExpandedSection(expandedSection === section ? null : section);
  };

  const measureLabel = { OR: 'Odds Ratio', RR: 'Risk Ratio', RD: 'Risk Difference', SMD: 'Std Mean Difference' }[activeMeasure];

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white tracking-tight">Meta-Analysis</h1>
          <p className="text-zinc-500 mt-1 text-sm">Effect sizes, forest plots, heterogeneity, and publication bias analysis</p>
        </div>
      </div>

      {/* Settings Bar */}
      <div className="flex flex-wrap gap-4 items-center bg-zinc-900/60 border border-zinc-800/80 rounded-xl px-5 py-4">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-zinc-500 uppercase tracking-wider">Outcome</span>
          <div className="flex bg-zinc-800 rounded-lg p-0.5">
            {(['binary', 'continuous'] as OutcomeType[]).map((t) => (
              <button
                key={t}
                onClick={() => handleOutcomeTypeChange(t)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                  outcomeType === t
                    ? 'bg-violet-600 text-white shadow-sm'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {t === 'binary' ? 'Binary' : 'Continuous'}
              </button>
            ))}
          </div>
        </div>

        <div className="h-6 w-px bg-zinc-800" />

        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-zinc-500 uppercase tracking-wider">Measure</span>
          <select
            value={activeMeasure}
            onChange={(e) => setMeasure(e.target.value as EffectMeasure)}
            disabled={outcomeType === 'continuous'}
            className="bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-1.5 text-xs text-white focus:ring-1 focus:ring-violet-500 focus:border-violet-500 disabled:opacity-50"
          >
            {outcomeType === 'binary' ? (
              <>
                <option value="OR">Odds Ratio (OR)</option>
                <option value="RR">Risk Ratio (RR)</option>
                <option value="RD">Risk Difference (RD)</option>
              </>
            ) : (
              <option value="SMD">Std Mean Difference (SMD)</option>
            )}
          </select>
        </div>

        <div className="h-6 w-px bg-zinc-800" />

        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-zinc-500 uppercase tracking-wider">Model</span>
          <div className="flex bg-zinc-800 rounded-lg p-0.5">
            {([
              { key: 'auto', label: 'Auto' },
              { key: 'fixed', label: 'Fixed' },
              { key: 'random', label: 'Random' },
            ] as { key: ModelType; label: string }[]).map((m) => (
              <button
                key={m.key}
                onClick={() => setModelType(m.key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                  modelType === m.key
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="ml-auto">
          <div className="flex items-center gap-1.5 text-xs text-zinc-500">
            <Info size={12} />
            <span>{getFormulaText(activeMeasure, outcomeType)}</span>
          </div>
        </div>
      </div>

      {/* Study Entry */}
      <Section
        title="Study Data"
        icon={<FlaskConical size={18} />}
        expanded={expandedSection === 'studies'}
        onToggle={() => toggleSection('studies')}
        badge={`${studies.length} studies`}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-zinc-500 border-b border-zinc-800/80">
                <th className="text-left py-3 px-3 font-medium text-xs uppercase tracking-wider">Study</th>
                {outcomeType === 'binary' ? (
                  <>
                    <th className="text-center py-3 px-2 font-medium text-xs uppercase tracking-wider">Trt Events</th>
                    <th className="text-center py-3 px-2 font-medium text-xs uppercase tracking-wider">Trt N</th>
                    <th className="text-center py-3 px-2 font-medium text-xs uppercase tracking-wider">Ctrl Events</th>
                    <th className="text-center py-3 px-2 font-medium text-xs uppercase tracking-wider">Ctrl N</th>
                  </>
                ) : (
                  <>
                    <th className="text-center py-3 px-2 font-medium text-xs uppercase tracking-wider">Trt Mean</th>
                    <th className="text-center py-3 px-2 font-medium text-xs uppercase tracking-wider">Trt SD</th>
                    <th className="text-center py-3 px-2 font-medium text-xs uppercase tracking-wider">Trt N</th>
                    <th className="text-center py-3 px-2 font-medium text-xs uppercase tracking-wider">Ctrl Mean</th>
                    <th className="text-center py-3 px-2 font-medium text-xs uppercase tracking-wider">Ctrl SD</th>
                    <th className="text-center py-3 px-2 font-medium text-xs uppercase tracking-wider">Ctrl N</th>
                  </>
                )}
                <th className="text-center py-3 px-2 font-medium text-xs uppercase tracking-wider">Subgroup</th>
                <th className="text-center py-3 px-2 font-medium text-xs uppercase tracking-wider">{measureLabel} [95% CI]</th>
                <th className="text-center py-3 px-2 font-medium text-xs uppercase tracking-wider">Weight</th>
                <th className="py-3 px-2"></th>
              </tr>
            </thead>
            <tbody>
              {weightedEffects.map((es) => {
                const sgIdx = subgroups.indexOf(es.study.subgroup) % SUBGROUP_COLORS.length;
                const sgColor = SUBGROUP_COLORS[sgIdx];
                return (
                  <tr key={es.study.id} className="border-b border-zinc-800/40 hover:bg-zinc-800/20 transition-colors group">
                    <td className="py-2.5 px-3">
                      <input
                        type="text"
                        value={es.study.name}
                        onChange={(e) => updateStudy(es.study.id, 'name', e.target.value)}
                        className="bg-transparent text-white font-medium text-sm w-full focus:outline-none focus:bg-zinc-800 rounded px-1 py-0.5"
                      />
                    </td>
                    {es.study.type === 'binary' ? (
                      <>
                        <NumCell value={es.study.trt_events} onChange={(v) => updateStudy(es.study.id, 'trt_events', v)} />
                        <NumCell value={es.study.trt_total} onChange={(v) => updateStudy(es.study.id, 'trt_total', v)} />
                        <NumCell value={es.study.ctrl_events} onChange={(v) => updateStudy(es.study.id, 'ctrl_events', v)} />
                        <NumCell value={es.study.ctrl_total} onChange={(v) => updateStudy(es.study.id, 'ctrl_total', v)} />
                      </>
                    ) : (
                      <>
                        <NumCell value={es.study.trt_mean} step={0.1} onChange={(v) => updateStudy(es.study.id, 'trt_mean', v)} />
                        <NumCell value={es.study.trt_sd} step={0.1} onChange={(v) => updateStudy(es.study.id, 'trt_sd', v)} />
                        <NumCell value={es.study.trt_n} onChange={(v) => updateStudy(es.study.id, 'trt_n', v)} />
                        <NumCell value={es.study.ctrl_mean} step={0.1} onChange={(v) => updateStudy(es.study.id, 'ctrl_mean', v)} />
                        <NumCell value={es.study.ctrl_sd} step={0.1} onChange={(v) => updateStudy(es.study.id, 'ctrl_sd', v)} />
                        <NumCell value={es.study.ctrl_n} onChange={(v) => updateStudy(es.study.id, 'ctrl_n', v)} />
                      </>
                    )}
                    <td className="text-center py-2.5 px-2">
                      <input
                        type="text"
                        value={es.study.subgroup}
                        onChange={(e) => updateStudy(es.study.id, 'subgroup', e.target.value)}
                        className="bg-transparent text-center text-xs w-20 focus:outline-none focus:bg-zinc-800 rounded px-1 py-0.5"
                        style={{ color: sgColor }}
                      />
                    </td>
                    <td className="text-center py-2.5 px-2 font-mono text-xs text-zinc-400">
                      {formatEffect(es, activeMeasure)}
                    </td>
                    <td className="text-center py-2.5 px-2 font-mono text-xs text-emerald-400/80">
                      {(es.weight * 100).toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-2">
                      <button
                        onClick={() => removeStudy(es.study.id)}
                        className="text-zinc-700 hover:text-rose-400 transition-colors opacity-0 group-hover:opacity-100"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex justify-center">
          <button
            onClick={addStudy}
            className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white rounded-lg text-sm flex items-center gap-2 transition-all border border-zinc-700/50 hover:border-zinc-600"
          >
            <Plus size={14} />
            Add Study
          </button>
        </div>
      </Section>

      {/* Heterogeneity Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
        <StatCard label="Q" value={heterogeneity.Q.toFixed(2)} color="violet" />
        <StatCard label="df" value={String(heterogeneity.df)} color="zinc" />
        <StatCard label="p (Q)" value={heterogeneity.pQ.toFixed(4)} color={heterogeneity.pQ < 0.1 ? 'amber' : 'zinc'} />
        <StatCard label="I²" value={`${heterogeneity.I2.toFixed(1)}%`} color={heterogeneity.I2 > 75 ? 'rose' : heterogeneity.I2 > 50 ? 'amber' : 'emerald'} />
        <StatCard label="τ²" value={heterogeneity.tau2.toFixed(4)} color="violet" />
        <StatCard label="Pooled" value={pooled.effect.toFixed(3)} color="emerald" />
        <StatCard
          label="Model"
          value={modelType === 'auto' ? (heterogeneity.recommendedModel === 'random' ? 'RE' : 'FE') : modelType === 'random' ? 'RE' : 'FE'}
          color="cyan"
        />
      </div>

      {heterogeneity.interpretation && (
        <div className="flex items-start gap-2 bg-zinc-900/40 border border-zinc-800/60 rounded-lg px-4 py-3">
          <Info size={14} className="text-violet-400 mt-0.5 shrink-0" />
          <p className="text-xs text-zinc-400">{heterogeneity.interpretation}</p>
        </div>
      )}

      {/* Forest Plot */}
      <Section
        title="Forest Plot"
        icon={<BarChart3 size={18} />}
        expanded={expandedSection === 'forest'}
        onToggle={() => toggleSection('forest')}
        defaultExpanded
      >
        <ForestPlotSVG
          effects={weightedEffects}
          pooled={pooled}
          predictionInterval={predictionInterval}
          measure={activeMeasure}
          studies={studies}
          subgroups={subgroups}
          hasSubgroups={subgroups.length > 1}
        />
        <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-zinc-900/40 rounded-lg px-3 py-2 text-center">
            <p className="text-[10px] uppercase tracking-wider text-zinc-600 mb-1">Pooled Effect</p>
            <p className="text-sm font-mono font-bold text-emerald-400">{pooled.effect.toFixed(3)}</p>
          </div>
          <div className="bg-zinc-900/40 rounded-lg px-3 py-2 text-center">
            <p className="text-[10px] uppercase tracking-wider text-zinc-600 mb-1">95% CI</p>
            <p className="text-sm font-mono text-zinc-300">[{pooled.ciLow.toFixed(3)}, {pooled.ciHigh.toFixed(3)}]</p>
          </div>
          <div className="bg-zinc-900/40 rounded-lg px-3 py-2 text-center">
            <p className="text-[10px] uppercase tracking-wider text-zinc-600 mb-1">Prediction Interval</p>
            <p className="text-sm font-mono text-zinc-300">[{predictionInterval.piLow.toFixed(3)}, {predictionInterval.piHigh.toFixed(3)}]</p>
          </div>
          <div className="bg-zinc-900/40 rounded-lg px-3 py-2 text-center">
            <p className="text-[10px] uppercase tracking-wider text-zinc-600 mb-1">p-value</p>
            <p className="text-sm font-mono text-zinc-300">{pooled.p < 0.001 ? '< 0.001' : pooled.p.toFixed(3)}</p>
          </div>
        </div>
      </Section>

      {/* Subgroup Analysis */}
      {subgroups.length > 1 && (
        <Section
          title="Subgroup Analysis"
          icon={<GitBranch size={18} />}
          expanded={expandedSection === 'subgroup'}
          onToggle={() => toggleSection('subgroup')}
          badge={`${subgroups.length} subgroups`}
        >
          {qBetween && (
            <div className="mb-4 flex items-center gap-4 bg-zinc-900/40 rounded-lg px-4 py-3 border border-zinc-800/50">
              <span className="text-xs text-zinc-500 uppercase tracking-wider">Test for Subgroup Differences</span>
              <span className="font-mono text-sm text-white">Q = {qBetween.Q}</span>
              <span className="font-mono text-sm text-zinc-400">df = {qBetween.df}</span>
              <span className={`font-mono text-sm ${qBetween.p < 0.05 ? 'text-amber-400' : 'text-zinc-400'}`}>
                p = {qBetween.p.toFixed(4)}
              </span>
              {qBetween.p < 0.05 && (
                <span className="text-xs text-amber-400 flex items-center gap-1">
                  <AlertTriangle size={12} /> Significant difference between subgroups
                </span>
              )}
            </div>
          )}

          {subgroupAnalyses.map((sg, idx) => {
            const color = SUBGROUP_COLORS[idx % SUBGROUP_COLORS.length];
            return (
              <div key={sg.name} className="mb-6 last:mb-0">
                <div className="flex items-center gap-2 mb-3">
                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: color }} />
                  <h4 className="text-sm font-semibold text-white">{sg.name}</h4>
                  <span className="text-xs text-zinc-500">
                    (k={sg.effects.length}, I²={sg.heterogeneity.I2.toFixed(1)}%)
                  </span>
                </div>
                <ForestPlotSVG
                  effects={sg.effects}
                  pooled={sg.pooled}
                  predictionInterval={{ piLow: sg.pooled.ciLow, piHigh: sg.pooled.ciHigh }}
                  measure={activeMeasure}
                  studies={studies.filter((s) => s.subgroup === sg.name)}
                  subgroups={[sg.name]}
                  hasSubgroups={false}
                  accentColor={color}
                />
                <div className="mt-2 text-center text-xs text-zinc-500 font-mono">
                  Pooled: {sg.pooled.effect.toFixed(3)} [{sg.pooled.ciLow.toFixed(3)}, {sg.pooled.ciHigh.toFixed(3)}]
                </div>
              </div>
            );
          })}
        </Section>
      )}

      {/* Funnel Plot */}
      <Section
        title="Funnel Plot & Publication Bias"
        icon={<BarChart3 size={18} />}
        expanded={expandedSection === 'funnel'}
        onToggle={() => toggleSection('funnel')}
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <FunnelPlotSVG
            effects={allEffects}
            pooledEffect={isRatio ? Math.log(pooled.effect) : pooled.effect}
            measure={activeMeasure}
          />
          <div className="space-y-4">
            <div className="bg-zinc-900/40 border border-zinc-800/60 rounded-xl p-5">
              <h4 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
                <Info size={14} className="text-violet-400" />
                Egger&apos;s Regression Test
              </h4>
              {!isNaN(eggerTest.intercept) ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-zinc-600 mb-1">Intercept</p>
                      <p className="font-mono text-sm text-white">{eggerTest.intercept}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-zinc-600 mb-1">SE</p>
                      <p className="font-mono text-sm text-zinc-400">{eggerTest.se}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-zinc-600 mb-1">t-statistic</p>
                      <p className="font-mono text-sm text-white">{eggerTest.t}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-zinc-600 mb-1">p-value</p>
                      <p className={`font-mono text-sm ${eggerTest.p < 0.05 ? 'text-amber-400 font-bold' : 'text-zinc-300'}`}>
                        {eggerTest.p.toFixed(4)}
                      </p>
                    </div>
                  </div>
                  <div className={`flex items-start gap-2 text-xs rounded-lg px-3 py-2 ${
                    eggerTest.p < 0.05
                      ? 'bg-amber-500/10 text-amber-300 border border-amber-500/20'
                      : 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/20'
                  }`}>
                    {eggerTest.p < 0.05 ? <AlertTriangle size={12} className="mt-0.5 shrink-0" /> : <CheckCircle2 size={12} className="mt-0.5 shrink-0" />}
                    <span>
                      {eggerTest.p < 0.05
                        ? 'p < 0.05 suggests possible publication bias or small-study effects.'
                        : 'No significant evidence of funnel plot asymmetry (p ≥ 0.05).'}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-zinc-500">Need at least 3 studies for Egger&apos;s test.</p>
              )}
            </div>

            <div className="bg-zinc-900/40 border border-zinc-800/60 rounded-xl p-5">
              <h4 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2">Methodology</h4>
              <p className="text-xs text-zinc-500 leading-relaxed">
                Egger&apos;s test regresses the standardized effect size (effect/SE) on precision (1/SE).
                A significant intercept indicates asymmetry in the funnel plot, which may suggest
                publication bias or other small-study effects.
              </p>
            </div>
          </div>
        </div>
      </Section>

      {/* Leave-One-Out */}
      <Section
        title="Leave-One-Out Sensitivity"
        icon={<RotateCcw size={18} />}
        expanded={expandedSection === 'loo'}
        onToggle={() => toggleSection('loo')}
      >
        {leaveOneOut.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-zinc-500 border-b border-zinc-800/80">
                  <th className="text-left py-3 px-3 font-medium text-xs uppercase tracking-wider">Excluded Study</th>
                  <th className="text-center py-3 px-3 font-medium text-xs uppercase tracking-wider">{measureLabel}</th>
                  <th className="text-center py-3 px-3 font-medium text-xs uppercase tracking-wider">95% CI</th>
                  <th className="text-center py-3 px-3 font-medium text-xs uppercase tracking-wider">% Change</th>
                  <th className="text-center py-3 px-3 font-medium text-xs uppercase tracking-wider">Impact</th>
                </tr>
              </thead>
              <tbody>
                {leaveOneOut.map((row, i) => (
                  <tr
                    key={i}
                    className={`border-b border-zinc-800/40 transition-colors ${
                      row.flipsConclusion ? 'bg-rose-500/5' : 'hover:bg-zinc-800/20'
                    }`}
                  >
                    <td className="py-2.5 px-3 text-white font-medium">{row.leftOut}</td>
                    <td className="text-center py-2.5 px-3 font-mono text-xs text-zinc-300">
                      {row.effect.toFixed(4)}
                    </td>
                    <td className="text-center py-2.5 px-3 font-mono text-xs text-zinc-400">
                      [{row.ciLow.toFixed(4)}, {row.ciHigh.toFixed(4)}]
                    </td>
                    <td className="text-center py-2.5 px-3 font-mono text-xs">
                      <span className={row.pctChange > 20 ? 'text-amber-400' : 'text-zinc-400'}>
                        {row.pctChange.toFixed(1)}%
                      </span>
                    </td>
                    <td className="text-center py-2.5 px-3">
                      {row.flipsConclusion ? (
                        <span className="inline-flex items-center gap-1 text-xs text-rose-400 bg-rose-500/10 px-2 py-0.5 rounded-full">
                          <AlertTriangle size={10} /> Flips conclusion
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                          <CheckCircle2 size={10} /> Robust
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-zinc-500 text-center py-4">Need at least 3 studies for leave-one-out analysis.</p>
        )}
      </Section>
    </div>
  );
}

function NumCell({ value, onChange, step }: { value: number; onChange: (v: number) => void; step?: number }) {
  return (
    <td className="text-center py-2.5 px-2">
      <input
        type="number"
        value={value || ''}
        step={step || 1}
        onChange={(e) => onChange(parseFloat(e.target.value) || 0)}
        className="bg-transparent text-center font-mono text-xs text-zinc-300 w-16 focus:outline-none focus:bg-zinc-800 rounded px-1 py-0.5"
      />
    </td>
  );
}

function Section({
  title, icon, expanded, onToggle, badge, defaultExpanded, children,
}: {
  title: string; icon: React.ReactNode; expanded: boolean; onToggle: () => void;
  badge?: string; defaultExpanded?: boolean; children: React.ReactNode;
}) {
  const isExpanded = expanded ?? defaultExpanded ?? true;
  return (
    <div className="bg-zinc-900/50 border border-zinc-800/80 rounded-2xl overflow-hidden transition-all">
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between px-6 py-4 hover:bg-zinc-800/20 transition-colors"
      >
        <div className="flex items-center gap-3">
          <span className="text-violet-400">{icon}</span>
          <h3 className="text-base font-semibold text-white">{title}</h3>
          {badge && (
            <span className="text-[10px] font-medium text-zinc-500 bg-zinc-800 px-2 py-0.5 rounded-full">
              {badge}
            </span>
          )}
        </div>
        {isExpanded ? <ChevronUp size={16} className="text-zinc-500" /> : <ChevronDown size={16} className="text-zinc-500" />}
      </button>
      {isExpanded && <div className="px-6 pb-6">{children}</div>}
    </div>
  );
}

function StatCard({ label, value, color }: { label: string; value: string; color: string }) {
  const colorMap: Record<string, string> = {
    violet: 'text-violet-400',
    emerald: 'text-emerald-400',
    amber: 'text-amber-400',
    rose: 'text-rose-400',
    cyan: 'text-cyan-400',
    zinc: 'text-zinc-300',
  };
  return (
    <div className="bg-zinc-900/50 border border-zinc-800/80 rounded-xl px-4 py-3 text-center">
      <p className="text-[10px] uppercase tracking-wider text-zinc-600 mb-1">{label}</p>
      <p className={`text-base font-bold font-mono ${colorMap[color] || 'text-zinc-300'}`}>{value}</p>
    </div>
  );
}

function formatEffect(es: EffectResult, measure: EffectMeasure): string {
  const isRatio = measure === 'OR' || measure === 'RR';
  if (isRatio) {
    const lo = Math.exp(es.ciLow);
    const hi = Math.exp(es.ciHigh);
    return `${es.effect.toFixed(3)} [${lo.toFixed(3)}, ${hi.toFixed(3)}]`;
  }
  return `${es.effect.toFixed(3)} [${es.ciLow.toFixed(3)}, ${es.ciHigh.toFixed(3)}]`;
}

function ForestPlotSVG({
  effects, pooled, predictionInterval, measure, studies: _studies, subgroups, hasSubgroups, accentColor,
}: {
  effects: EffectResult[];
  pooled: PooledResult;
  predictionInterval: { piLow: number; piHigh: number };
  measure: EffectMeasure;
  studies: Study[];
  subgroups: string[];
  hasSubgroups: boolean;
  accentColor?: string;
}) {
  const isRatio = measure === 'OR' || measure === 'RR';
  const nullVal = isRatio ? 0 : 0;
  const violet = accentColor || '#8b5cf6';
  const emerald = '#10b981';

  const logCILo = effects.map((e) => e.ciLow);
  const logCIHi = effects.map((e) => e.ciHigh);
  const logPooled = isRatio ? Math.log(pooled.effect) : pooled.effect;
  const logPooledLo = isRatio ? Math.log(pooled.ciLow) : pooled.ciLow;
  const logPooledHi = isRatio ? Math.log(pooled.ciHigh) : pooled.ciHigh;
  const logPiLo = isRatio ? Math.log(predictionInterval.piLow) : predictionInterval.piLow;
  const logPiHi = isRatio ? Math.log(predictionInterval.piHigh) : predictionInterval.piHigh;

  const allLog = [...logCILo, ...logCIHi, logPooledLo, logPooledHi, logPiLo, logPiHi, nullVal];
  const dataMin = Math.min(...allLog);
  const dataMax = Math.max(...allLog);
  const pad = (dataMax - dataMin) * 0.15 || 0.5;
  const xMin = dataMin - pad;
  const xMax = dataMax + pad;

  const width = 720;
  const labelWidth = 140;
  const dataWidth = 160;
  const plotLeft = labelWidth;
  const plotRight = width - dataWidth - 20;
  const rowHeight = 36;
  const topPad = 30;
  const bottomPad = 50;
  const pooledRow = effects.length + 1;
  const height = topPad + (effects.length + 2) * rowHeight + bottomPad;

  const scaleX = (val: number) => plotLeft + ((val - xMin) / (xMax - xMin)) * (plotRight - plotLeft);

  const getStudyColor = (study: Study) => {
    if (!hasSubgroups) return violet;
    const idx = subgroups.indexOf(study.subgroup) % SUBGROUP_COLORS.length;
    return SUBGROUP_COLORS[idx];
  };

  const tickValues = (() => {
    const range = xMax - xMin;
    const step = range > 4 ? 1 : range > 2 ? 0.5 : 0.25;
    const ticks: number[] = [];
    let t = Math.ceil(xMin / step) * step;
    while (t <= xMax) {
      ticks.push(+t.toFixed(2));
      t += step;
    }
    return ticks;
  })();

  return (
    <div className="overflow-x-auto">
      <svg width={width} height={height} className="mx-auto" style={{ minWidth: width }}>
        <defs>
          <marker id="arrow" markerWidth="6" markerHeight="4" refX="6" refY="2" orient="auto">
            <polygon points="0 0, 6 2, 0 4" fill="#52525b" />
          </marker>
        </defs>

        {/* Null line */}
        <line x1={scaleX(nullVal)} y1={topPad - 10} x2={scaleX(nullVal)} y2={height - bottomPad + 10} stroke="#52525b" strokeWidth={1} strokeDasharray="6 4" />

        {/* Axis */}
        <line x1={plotLeft} y1={height - bottomPad + 20} x2={plotRight} y2={height - bottomPad + 20} stroke="#3f3f46" strokeWidth={1} />
        {tickValues.map((t) => (
          <g key={t}>
            <line x1={scaleX(t)} y1={height - bottomPad + 18} x2={scaleX(t)} y2={height - bottomPad + 24} stroke="#52525b" />
            <text x={scaleX(t)} y={height - bottomPad + 38} fill="#71717a" fontSize={10} textAnchor="middle" fontFamily="monospace">
              {isRatio ? Math.exp(t).toFixed(2) : t.toFixed(2)}
            </text>
          </g>
        ))}
        <text x={(plotLeft + plotRight) / 2} y={height - 5} fill="#52525b" fontSize={10} textAnchor="middle">
          {isRatio ? measure + ' (log scale)' : measure}
        </text>

        {/* Column headers */}
        <text x={10} y={topPad - 14} fill="#71717a" fontSize={10} fontWeight="600">Study</text>
        <text x={plotRight + 14} y={topPad - 14} fill="#71717a" fontSize={10} fontWeight="600">
          {measure} [{(isRatio ? 0.05 : -1.96).toFixed(isRatio ? 2 : 1)}, {(isRatio ? 95 : 97.5).toFixed(1)}% CI]
        </text>
        <text x={width - 50} y={topPad - 14} fill="#71717a" fontSize={10} fontWeight="600" textAnchor="end">Weight</text>

        {/* Studies */}
        {effects.map((es, i) => {
          const y = topPad + i * rowHeight + rowHeight / 2;
          const color = getStudyColor(es.study);
          const boxSize = Math.max(4, Math.min(14, es.weight * 60));
          return (
            <g key={es.study.id}>
              <text x={10} y={y + 4} fill="#e4e4e7" fontSize={11} fontFamily="sans-serif">{es.study.name}</text>
              <line x1={scaleX(es.ciLow)} y1={y} x2={scaleX(es.ciHigh)} y2={y} stroke={color} strokeWidth={1.5} opacity={0.8} />
              <rect x={scaleX(es.logEffect) - boxSize / 2} y={y - boxSize / 2} width={boxSize} height={boxSize} fill={color} rx={1} />
              <text x={plotRight + 14} y={y + 4} fill="#a1a1aa" fontSize={10} fontFamily="monospace">
                {(isRatio ? es.effect : es.effect).toFixed(2)} [{(isRatio ? Math.exp(es.ciLow) : es.ciLow).toFixed(2)}, {(isRatio ? Math.exp(es.ciHigh) : es.ciHigh).toFixed(2)}]
              </text>
              <text x={width - 50} y={y + 4} fill="#10b981" fontSize={10} fontFamily="monospace" textAnchor="end" opacity={0.7}>
                {(es.weight * 100).toFixed(1)}%
              </text>
            </g>
          );
        })}

        {/* Separator */}
        {(() => {
          const y = topPad + effects.length * rowHeight + rowHeight / 2 - 8;
          return <line x1={plotLeft} y1={y} x2={plotRight} y2={y} stroke="#3f3f46" strokeWidth={0.5} />;
        })()}

        {/* Pooled diamond */}
        {(() => {
          const y = topPad + pooledRow * rowHeight + rowHeight / 2;
          const dLo = scaleX(logPooledLo);
          const dHi = scaleX(logPooledHi);
          const dCenter = scaleX(logPooled);
          const dH = 10;

          return (
            <g>
              <text x={10} y={y + 4} fill="#e4e4e7" fontSize={11} fontWeight="700" fontFamily="sans-serif">
                Pooled ({measure === 'OR' ? 'RE' : 'FE'})
              </text>
              <polygon
                points={`${dLo},${y} ${dCenter},${y - dH} ${dHi},${y} ${dCenter},${y + dH}`}
                fill={emerald}
                opacity={0.85}
              />
              <text x={plotRight + 14} y={y + 4} fill={emerald} fontSize={10} fontWeight="700" fontFamily="monospace">
                {pooled.effect.toFixed(3)} [{pooled.ciLow.toFixed(3)}, {pooled.ciHigh.toFixed(3)}]
              </text>
            </g>
          );
        })()}

        {/* Prediction interval */}
        {effects.length >= 3 && (
          (() => {
            const y = topPad + (pooledRow + 1) * rowHeight + 6;
            const piLoX = scaleX(logPiLo);
            const piHiX = scaleX(logPiHi);
            return (
              <g>
                <line x1={piLoX} y1={y - 4} x2={piHiX} y2={y - 4} stroke={emerald} strokeWidth={1} strokeDasharray="3 3" opacity={0.5} />
                <text x={(piLoX + piHiX) / 2} y={y + 10} fill="#52525b" fontSize={9} textAnchor="middle" fontFamily="monospace">
                  Prediction [{(isRatio ? Math.exp(logPiLo) : logPiLo).toFixed(2)}, {(isRatio ? Math.exp(logPiHi) : logPiHi).toFixed(2)}]
                </text>
              </g>
            );
          })()
        )}
      </svg>
    </div>
  );
}

function FunnelPlotSVG({
  effects, pooledEffect, measure,
}: {
  effects: EffectResult[];
  pooledEffect: number;
  measure: EffectMeasure;
}) {
  if (effects.length === 0) return null;

  const isRatio = measure === 'OR' || measure === 'RR';
  const width = 400;
  const height = 340;
  const plotLeft = 60;
  const plotRight = width - 30;
  const plotTop = 30;
  const plotBottom = height - 40;

  const ses = effects.map((e) => e.se);
  const maxSE = Math.max(...ses) * 1.15;
  const minSE = 0;

  const logEffects = effects.map((e) => e.logEffect);
  const allLE = [...logEffects, pooledEffect];
  const leMin = Math.min(...allLE);
  const leMax = Math.max(...allLE);
  const lePad = (leMax - leMin) * 0.3 || 1;
  const xMin = leMin - lePad;
  const xMax = leMax + lePad;

  const scaleX = (val: number) => plotLeft + ((val - xMin) / (xMax - xMin)) * (plotRight - plotLeft);
  const scaleY = (se: number) => plotTop + (se / maxSE) * (plotBottom - plotTop);

  const pseudoCILo = (se: number) => pooledEffect - 1.96 * se;
  const pseudoCIHi = (se: number) => pooledEffect + 1.96 * se;

  const steps = 30;
  const pseudoLoPoints: string[] = [];
  const pseudoHiPoints: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const se = minSE + (i / steps) * (maxSE - minSE);
    pseudoLoPoints.push(`${scaleX(pseudoCILo(se))},${scaleY(se)}`);
    pseudoHiPoints.push(`${scaleX(pseudoCIHi(se))},${scaleY(se)}`);
  }
  const pseudoRegion = [...pseudoLoPoints, ...pseudoHiPoints.reverse()].join(' ');

  return (
    <div>
      <svg width={width} height={height} className="mx-auto">
        {/* Pseudo 95% CI region */}
        <polygon points={pseudoRegion} fill="#8b5cf6" opacity={0.06} />
        <polyline points={pseudoLoPoints.join(' ')} fill="none" stroke="#8b5cf6" strokeWidth={1} strokeDasharray="4 4" opacity={0.4} />
        <polyline points={pseudoHiPoints.join(' ')} fill="none" stroke="#8b5cf6" strokeWidth={1} strokeDasharray="4 4" opacity={0.4} />

        {/* Null line */}
        <line x1={scaleX(pooledEffect)} y1={plotTop} x2={scaleX(pooledEffect)} y2={plotBottom} stroke="#52525b" strokeWidth={1} strokeDasharray="6 4" />

        {/* Points */}
        {effects.map((es, i) => (
          <g key={i}>
            <circle cx={scaleX(es.logEffect)} cy={scaleY(es.se)} r={5} fill="#8b5cf6" stroke="#a78bfa" strokeWidth={1} opacity={0.9} />
            <text x={scaleX(es.logEffect) + 8} y={scaleY(es.se) + 3} fill="#71717a" fontSize={9}>{es.study.name}</text>
          </g>
        ))}

        {/* Axes */}
        <line x1={plotLeft} y1={plotBottom} x2={plotRight} y2={plotBottom} stroke="#3f3f46" strokeWidth={1} />
        <line x1={plotLeft} y1={plotTop} x2={plotLeft} y2={plotBottom} stroke="#3f3f46" strokeWidth={1} />

        {/* X axis labels */}
        {(() => {
          const range = xMax - xMin;
          const step = range > 4 ? 1 : range > 2 ? 0.5 : 0.25;
          const ticks: number[] = [];
          let t = Math.ceil(xMin / step) * step;
          while (t <= xMax) {
            ticks.push(+t.toFixed(2));
            t += step;
          }
          return ticks.map((t) => (
            <g key={t}>
              <line x1={scaleX(t)} y1={plotBottom} x2={scaleX(t)} y2={plotBottom + 4} stroke="#52525b" />
              <text x={scaleX(t)} y={plotBottom + 16} fill="#71717a" fontSize={9} textAnchor="middle" fontFamily="monospace">
                {isRatio ? Math.exp(t).toFixed(2) : t.toFixed(2)}
              </text>
            </g>
          ));
        })()}

        {/* Y axis labels */}
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const se = f * maxSE;
          return (
            <g key={f}>
              <line x1={plotLeft - 4} y1={scaleY(se)} x2={plotLeft} y2={scaleY(se)} stroke="#52525b" />
              <text x={plotLeft - 8} y={scaleY(se) + 3} fill="#71717a" fontSize={9} textAnchor="end" fontFamily="monospace">
                {se.toFixed(2)}
              </text>
            </g>
          );
        })}

        <text x={(plotLeft + plotRight) / 2} y={height - 5} fill="#52525b" fontSize={10} textAnchor="middle">
          {isRatio ? `Log ${measure}` : measure}
        </text>
        <text x={14} y={(plotTop + plotBottom) / 2} fill="#52525b" fontSize={10} textAnchor="middle" transform={`rotate(-90, 14, ${(plotTop + plotBottom) / 2})`}>
          Standard Error
        </text>
      </svg>
    </div>
  );
}
