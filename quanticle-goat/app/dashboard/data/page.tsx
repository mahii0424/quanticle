'use client';

import { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import {
  Upload, BarChart2, X, Download, Table2, Filter, Layers,
  Plus, Trash2, FileText, ChevronDown, ToggleLeft, ToggleRight,
  Hash, Type, Calendar, AlertCircle, Database, Activity,
  Grid3x3, Settings2, Eye
} from 'lucide-react';
import Papa from 'papaparse';
import {
  BarChart, Bar, LineChart, Line, ScatterChart, Scatter, PieChart, Pie, Cell,
  Area, AreaChart, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  Legend, ZAxis
} from 'recharts';

type ChartType = 'bar' | 'line' | 'scatter' | 'pie' | 'histogram' | 'heatmap';
type ColumnType = 'numeric' | 'string' | 'date';
type BinMethod = 'sturges' | 'scott' | 'fd';
type ColorScale = 'viridis' | 'plasma' | 'coolwarm';
type Interpolation = 'linear' | 'step' | 'monotone';
type LegendPosition = 'top' | 'bottom' | 'left' | 'right';

interface Dataset {
  id: string;
  name: string;
  size: number;
  raw: Record<string, string>[];
  headers: string[];
  columnTypes: Record<string, ColumnType>;
  chartConfig: ChartConfig;
  filters: FilterState[];
}

interface ChartConfig {
  type: ChartType;
  xField: string;
  yFields: string[];
  groupField: string;
  title: string;
  legendPosition: LegendPosition;
  showGrid: boolean;
  colorPalette: number;
  stacked: boolean;
  horizontal: boolean;
  areaFill: boolean;
  interpolation: Interpolation;
  trendLine: boolean;
  donut: boolean;
  explodeSlice: number;
  showPercentages: boolean;
  binMethod: BinMethod;
  kde: boolean;
  colorScale: ColorScale;
}

interface FilterState {
  column: string;
  type: 'range' | 'category';
  rangeMin: number;
  rangeMax: number;
  selectedValues: string[];
}

interface ColumnStats {
  type: ColumnType;
  count: number;
  missing: number;
  min?: number;
  max?: number;
  mean?: number;
  median?: number;
  stdDev?: number;
  unique?: number;
  mode?: string;
}

const PALETTES = [
  ['#10b981', '#06b6d4', '#8b5cf6', '#f59e0b', '#ef4444', '#ec4899', '#3b82f6', '#84cc16'],
  ['#22d3ee', '#a78bfa', '#fb923c', '#f472b6', '#34d399', '#fbbf24', '#60a5fa', '#c084fc'],
  ['#059669', '#0891b2', '#7c3aed', '#d97706', '#dc2626', '#db2777', '#2563eb', '#65a30d'],
  ['#6ee7b7', '#67e8f9', '#c4b5fd', '#fcd34d', '#fca5a5', '#f9a8d4', '#93c5fd', '#bef264'],
];

const HEATMAP_SCALES: Record<ColorScale, (v: number) => string> = {
  viridis: (v) => {
    const t = (v + 1) / 2;
    const r = Math.round(68 + t * (253 - 68));
    const g = Math.round(1 + t * (231 - 1));
    const b = Math.round(84 + t * (37 - 84));
    return `rgb(${r},${g},${b})`;
  },
  plasma: (v) => {
    const t = (v + 1) / 2;
    const r = Math.round(13 + t * (240 - 13));
    const g = Math.round(8 + t * (249 - 8));
    const b = Math.round(135 + t * (33 - 135));
    return `rgb(${r},${g},${b})`;
  },
  coolwarm: (v) => {
    const t = (v + 1) / 2;
    if (t < 0.5) {
      const s = t * 2;
      return `rgb(${Math.round(59 + s * 144)},${Math.round(76 + s * 128)},${Math.round(192 + s * 40)})`;
    }
    const s = (t - 0.5) * 2;
    return `rgb(${Math.round(203 + s * 37)},${Math.round(204 - s * 130)},${Math.round(232 - s * 159)})`;
  },
};

const defaultChartConfig: ChartConfig = {
  type: 'bar',
  xField: '',
  yFields: [],
  groupField: '',
  title: '',
  legendPosition: 'bottom',
  showGrid: true,
  colorPalette: 0,
  stacked: false,
  horizontal: false,
  areaFill: false,
  interpolation: 'monotone',
  trendLine: false,
  donut: false,
  explodeSlice: -1,
  showPercentages: false,
  binMethod: 'sturges',
  kde: false,
  colorScale: 'viridis',
};

function detectColumnType(values: string[]): ColumnType {
  let numCount = 0, dateCount = 0;
  const sample = values.filter(v => v !== '' && v != null).slice(0, 100);
  for (const v of sample) {
    if (!isNaN(Number(v))) numCount++;
    else if (!isNaN(Date.parse(v)) && v.includes('-')) dateCount++;
  }
  if (sample.length === 0) return 'string';
  if (numCount / sample.length > 0.8) return 'numeric';
  if (dateCount / sample.length > 0.8) return 'date';
  return 'string';
}

function computeStats(data: Record<string, string>[], headers: string[]): Record<string, ColumnStats> {
  const stats: Record<string, ColumnStats> = {};
  for (const h of headers) {
    const values = data.map(r => r[h]);
    const nonEmpty = values.filter(v => v !== '' && v != null);
    const type = detectColumnType(nonEmpty);
    const missing = values.length - nonEmpty.length;
    const base: ColumnStats = { type, count: values.length, missing };

    if (type === 'numeric') {
      const nums = nonEmpty.map(Number).filter(n => !isNaN(n));
      const sorted = [...nums].sort((a, b) => a - b);
      const sum = nums.reduce((a, b) => a + b, 0);
      const mean = nums.length ? sum / nums.length : 0;
      const median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
      const variance = nums.length ? nums.reduce((a, b) => a + (b - mean) ** 2, 0) / nums.length : 0;
      base.min = sorted[0] ?? 0;
      base.max = sorted[sorted.length - 1] ?? 0;
      base.mean = mean;
      base.median = median;
      base.stdDev = Math.sqrt(variance);
    } else {
      const freq: Record<string, number> = {};
      for (const v of nonEmpty) freq[v] = (freq[v] || 0) + 1;
      base.unique = Object.keys(freq).length;
      base.mode = Object.entries(freq).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
    }
    stats[h] = base;
  }
  return stats;
}

function computeCorrelation(data: Record<string, string>[], h1: string, h2: string): number {
  const pairs = data.map(r => [parseFloat(r[h1]), parseFloat(r[h2])]).filter(([a, b]) => !isNaN(a) && !isNaN(b));
  if (pairs.length < 2) return 0;
  const n = pairs.length;
  const sx = pairs.reduce((a, [x]) => a + x, 0);
  const sy = pairs.reduce((a, [, y]) => a + y, 0);
  const sxy = pairs.reduce((a, [x, y]) => a + x * y, 0);
  const sx2 = pairs.reduce((a, [x]) => a + x * x, 0);
  const sy2 = pairs.reduce((a, [, y]) => a + y * y, 0);
  const denom = Math.sqrt((n * sx2 - sx * sx) * (n * sy2 - sy * sy));
  return denom === 0 ? 0 : (n * sxy - sx * sy) / denom;
}

function getBinCount(values: number[], method: BinMethod): number {
  const n = values.length;
  if (n < 2) return 1;
  const sorted = [...values].sort((a, b) => a - b);
  const min = sorted[0], max = sorted[n - 1];
  const range = max - min || 1;
  if (method === 'sturges') return Math.ceil(Math.log2(n) + 1);
  if (method === 'scott') {
    const mean = values.reduce((a, b) => a + b, 0) / n;
    const std = Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / n);
    const w = 3.5 * std * Math.pow(n, -1 / 3);
    return Math.max(1, Math.ceil(range / w));
  }
  const q1 = sorted[Math.floor(n * 0.25)];
  const q3 = sorted[Math.floor(n * 0.75)];
  const iqr = q3 - q1;
  const w = 2 * iqr * Math.pow(n, -1 / 3);
  return w > 0 ? Math.max(1, Math.ceil(range / w)) : Math.ceil(Math.sqrt(n));
}

function applyFilters(data: Record<string, string>[], filters: FilterState[], columnTypes: Record<string, ColumnType>): Record<string, string>[] {
  if (filters.length === 0) return data;
  return data.filter(row => {
    return filters.every(f => {
      if (f.type === 'range' && columnTypes[f.column] === 'numeric') {
        const v = parseFloat(row[f.column]);
        if (isNaN(v)) return false;
        return v >= f.rangeMin && v <= f.rangeMax;
      }
      if (f.type === 'category') {
        return f.selectedValues.length === 0 || f.selectedValues.includes(row[f.column]);
      }
      return true;
    });
  });
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function fmt(v: number | undefined, d = 2): string {
  if (v === undefined || isNaN(v)) return '—';
  return v.toFixed(d);
}

let _dsCounter = 0;
function nextId() { return `ds_${++_dsCounter}_${Date.now()}`; }

const tooltipStyle = { backgroundColor: '#18181b', border: '1px solid #3f3f46', borderRadius: '8px', fontSize: '12px' };

export default function DataPage() {
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [isDragging, setIsDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [showPreview, setShowPreview] = useState(true);
  const [showStats, setShowStats] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [tab, setTab] = useState<'chart' | 'stats' | 'filters'>('chart');
  const fileRef = useRef<HTMLInputElement>(null);

  const active = datasets.find(d => d.id === activeId) ?? null;

  const columnStats = useMemo(() => {
    if (!active) return {};
    return computeStats(active.raw, active.headers);
  }, [active]);

  const filteredData = useMemo(() => {
    if (!active) return [];
    return applyFilters(active.raw, active.filters, active.columnTypes);
  }, [active]);

  const correlationMatrix = useMemo(() => {
    if (!active) return { headers: [], matrix: [] };
    const numericH = active.headers.filter(h => active.columnTypes[h] === 'numeric');
    if (numericH.length < 2) return { headers: [], matrix: [] };
    const matrix = numericH.map(h1 => numericH.map(h2 => computeCorrelation(filteredData, h1, h2)));
    return { headers: numericH, matrix };
  }, [active, filteredData]);

  const updateActive = useCallback((patch: Partial<Dataset>) => {
    setDatasets(prev => prev.map(d => d.id === activeId ? { ...d, ...patch } : d));
  }, [activeId]);

  const updateConfig = useCallback((patch: Partial<ChartConfig>) => {
    setDatasets(prev => prev.map(d =>
      d.id === activeId ? { ...d, chartConfig: { ...d.chartConfig, ...patch } } : d
    ));
  }, [activeId]);

  const processFile = useCallback((file: File) => {
    setParsing(true);
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const parsed = results.data as Record<string, string>[];
        const headers = results.meta.fields || [];
        const columnTypes: Record<string, ColumnType> = {};
        for (const h of headers) columnTypes[h] = detectColumnType(parsed.map(r => r[h]));
        const numHeaders = headers.filter(h => columnTypes[h] === 'numeric');
        const id = nextId();
        const config: ChartConfig = {
          ...defaultChartConfig,
          xField: headers[0] || '',
          yFields: numHeaders.length > 0 ? [numHeaders[0]] : headers.length > 1 ? [headers[1]] : [],
        };
        const ds: Dataset = { id, name: file.name, size: file.size, raw: parsed, headers, columnTypes, chartConfig: config, filters: [] };
        setDatasets(prev => [...prev, ds]);
        setActiveId(id);
        setParsing(false);
      },
      error: () => setParsing(false),
    });
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files).filter(f => f.name.endsWith('.csv'));
    files.forEach(processFile);
  }, [processFile]);

  const handleFileInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    files.forEach(processFile);
    e.target.value = '';
  }, [processFile]);

  const removeDataset = useCallback((id: string) => {
    setDatasets(prev => {
      const next = prev.filter(d => d.id !== id);
      if (activeId === id) setActiveId(next[0]?.id ?? '');
      return next;
    });
  }, [activeId]);

  const exportCSV = useCallback(() => {
    if (!active) return;
    const csv = Papa.unparse(filteredData);
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = active.name.replace('.csv', '_export.csv');
    a.click();
    URL.revokeObjectURL(url);
  }, [active, filteredData]);

  const chartData = useMemo(() => {
    if (!active || !active.chartConfig.xField || active.chartConfig.yFields.length === 0) return [];
    const { xField, yFields } = active.chartConfig;
    return filteredData.map(row => {
      const out: Record<string, unknown> = { [xField]: row[xField] };
      for (const y of yFields) out[y] = parseFloat(row[y]) || 0;
      if (active.chartConfig.groupField) out[active.chartConfig.groupField] = row[active.chartConfig.groupField];
      return out;
    });
  }, [active, filteredData]);

  const histogramData = useMemo(() => {
    if (!active || active.chartConfig.yFields.length === 0) return [];
    const yField = active.chartConfig.yFields[0];
    const values = filteredData.map(r => parseFloat(r[yField]) || 0).filter(v => !isNaN(v));
    if (values.length === 0) return [];
    const binCount = Math.min(50, getBinCount(values, active.chartConfig.binMethod));
    const min = Math.min(...values);
    const max = Math.max(...values);
    const binWidth = (max - min) / binCount || 1;
    const bins = Array.from({ length: binCount }, (_, i) => {
      const lo = min + i * binWidth;
      const hi = min + (i + 1) * binWidth;
      const count = values.filter(v => i === binCount - 1 ? v >= lo && v <= hi : v >= lo && v < hi).length;
      return { range: `${lo.toFixed(1)}`, count };
    });
    return bins;
  }, [active, filteredData]);

  const heatmapCorrelation = useMemo(() => {
    if (!active || correlationMatrix.headers.length < 2) return [];
    const { headers, matrix } = correlationMatrix;
    return headers.map((h1, i) => headers.map((h2, j) => ({
      x: h1, y: h2, value: parseFloat(matrix[i][j].toFixed(2)),
    })));
  }, [active, correlationMatrix]);

  const pieData = useMemo(() => {
    if (!active || active.chartConfig.yFields.length === 0) return [];
    const { xField, yFields } = active.chartConfig;
    const yField = yFields[0];
    const grouped: Record<string, number> = {};
    for (const row of filteredData) {
      const key = row[xField] || 'Other';
      grouped[key] = (grouped[key] || 0) + (parseFloat(row[yField]) || 0);
    }
    const total = Object.values(grouped).reduce((a, b) => a + b, 0);
    return Object.entries(grouped).slice(0, 12).map(([name, value]) => ({
      name, value, pct: total > 0 ? ((value / total) * 100).toFixed(1) : '0',
    }));
  }, [active, filteredData]);

  const cfg = active?.chartConfig ?? defaultChartConfig;
  const palette = PALETTES[cfg.colorPalette] ?? PALETTES[0];

  const renderChart = () => {
    if (!active || filteredData.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center h-80 text-zinc-600 gap-3">
          <Activity size={40} strokeWidth={1.2} />
          <p className="text-sm">No data to visualize. Upload a CSV file to get started.</p>
        </div>
      );
    }

    const gridProps = cfg.showGrid ? { strokeDasharray: '3 3', stroke: '#27272a' } : { strokeDasharray: '0', stroke: 'transparent' };

    switch (cfg.type) {
      case 'bar':
        return (
          <ResponsiveContainer width="100%" height={420}>
            <BarChart data={chartData} layout={cfg.horizontal ? 'vertical' : undefined}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey={cfg.xField} stroke="#52525b" fontSize={11} tickLine={false} {...(cfg.horizontal ? { type: 'number' } : {})} />
              <YAxis stroke="#52525b" fontSize={11} tickLine={false} {...(cfg.horizontal ? { dataKey: cfg.xField, type: 'category' } : {})} />
              <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
              <Legend verticalAlign={cfg.legendPosition === 'top' ? 'top' : 'bottom'} wrapperStyle={{ fontSize: '12px' }} />
              {cfg.yFields.map((y, i) => (
                <Bar key={y} dataKey={y} fill={palette[i % palette.length]} stackId={cfg.stacked ? 'stack' : undefined}
                  radius={cfg.stacked ? undefined : [4, 4, 0, 0]} maxBarSize={48} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        );
      case 'line':
        return (
          <ResponsiveContainer width="100%" height={420}>
            <AreaChart data={chartData}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey={cfg.xField} stroke="#52525b" fontSize={11} tickLine={false} />
              <YAxis stroke="#52525b" fontSize={11} tickLine={false} />
              <Tooltip contentStyle={tooltipStyle} />
              <Legend verticalAlign={cfg.legendPosition === 'top' ? 'top' : 'bottom'} wrapperStyle={{ fontSize: '12px' }} />
              {cfg.yFields.map((y, i) => (
                cfg.areaFill ? (
                  <Area key={y} type={cfg.interpolation} dataKey={y} stroke={palette[i % palette.length]}
                    fill={palette[i % palette.length]} fillOpacity={0.12} strokeWidth={2} dot={false}
                    activeDot={{ r: 4, strokeWidth: 0 }} />
                ) : (
                  <Line key={y} type={cfg.interpolation} dataKey={y} stroke={palette[i % palette.length]}
                    strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 0 }} />
                )
              ))}
            </AreaChart>
          </ResponsiveContainer>
        );
      case 'scatter':
        return (
          <ResponsiveContainer width="100%" height={420}>
            <ScatterChart>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey={cfg.xField} stroke="#52525b" fontSize={11} name={cfg.xField} tickLine={false} />
              <YAxis stroke="#52525b" fontSize={11} name={cfg.yFields[0]} tickLine={false} />
              <ZAxis range={[30, 30]} />
              <Tooltip contentStyle={tooltipStyle} cursor={{ stroke: '#3f3f46' }} />
              <Legend verticalAlign={cfg.legendPosition === 'top' ? 'top' : 'bottom'} wrapperStyle={{ fontSize: '12px' }} />
              <Scatter data={chartData} fill={palette[0]} />
            </ScatterChart>
          </ResponsiveContainer>
        );
      case 'pie':
        return (
          <ResponsiveContainer width="100%" height={420}>
            <PieChart>
              <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%"
                innerRadius={cfg.donut ? 70 : 0} outerRadius={140}
                paddingAngle={2}
                label={(props: Record<string, any>) => cfg.showPercentages ? `${props.pct || ''}%` : props.name || ''}
                labelLine={{ stroke: '#52525b' }}
              >
                {pieData.map((_, i) => (
                  <Cell key={i} fill={palette[i % palette.length]}
                    stroke={cfg.explodeSlice === i ? '#fafafa' : 'transparent'}
                    strokeWidth={cfg.explodeSlice === i ? 2 : 0} />
                ))}
              </Pie>
              <Tooltip contentStyle={tooltipStyle} />
              <Legend verticalAlign="bottom" wrapperStyle={{ fontSize: '12px' }} />
            </PieChart>
          </ResponsiveContainer>
        );
      case 'histogram':
        return (
          <ResponsiveContainer width="100%" height={420}>
            <BarChart data={histogramData}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="range" stroke="#52525b" fontSize={10} tickLine={false}
                angle={-35} textAnchor="end" height={50} interval="preserveStartEnd" />
              <YAxis stroke="#52525b" fontSize={11} tickLine={false} />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="count" fill={palette[1]} radius={[3, 3, 0, 0]} maxBarSize={40} />
            </BarChart>
          </ResponsiveContainer>
        );
      case 'heatmap': {
        if (heatmapCorrelation.length === 0) {
          return (
            <div className="flex flex-col items-center justify-center h-80 text-zinc-600 gap-3">
              <Grid3x3 size={36} strokeWidth={1.2} />
              <p className="text-sm">Need at least 2 numeric columns for correlation heatmap.</p>
            </div>
          );
        }
        const scaleFn = HEATMAP_SCALES[cfg.colorScale];
        return (
          <div className="overflow-auto max-h-[440px]">
            <table className="text-xs border-collapse">
              <thead>
                <tr>
                  <th className="p-2 text-zinc-600 sticky top-0 bg-zinc-950 z-10" />
                  {heatmapCorrelation[0].map((cell: { y: string }) => (
                    <th key={cell.y} className="p-2 text-zinc-400 font-mono font-normal sticky top-0 bg-zinc-950 z-10 max-w-[90px] truncate">{cell.y}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {heatmapCorrelation.map((row: { x: string; y: string; value: number }[], i: number) => (
                  <tr key={i}>
                    <td className="p-2 text-zinc-400 font-mono font-medium whitespace-nowrap">{row[0]?.x}</td>
                    {row.map((cell: { x: string; y: string; value: number }, j: number) => (
                      <td key={j} className="p-2 text-center font-mono min-w-[56px]"
                        style={{ backgroundColor: scaleFn(cell.value) }}>
                        <span className="text-zinc-100 text-[11px]">{cell.value.toFixed(2)}</span>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }
      default:
        return null;
    }
  };

  const addFilter = () => {
    if (!active || active.headers.length === 0) return;
    const col = active.headers[0];
    const isNum = active.columnTypes[col] === 'numeric';
    const newF: FilterState = {
      column: col,
      type: isNum ? 'range' : 'category',
      rangeMin: 0, rangeMax: 100,
      selectedValues: [],
    };
    updateActive({ filters: [...active.filters, newF] });
  };

  const updateFilter = (idx: number, patch: Partial<FilterState>) => {
    if (!active) return;
    const filters = active.filters.map((f, i) => i === idx ? { ...f, ...patch } : f);
    updateActive({ filters });
  };

  const removeFilter = (idx: number) => {
    if (!active) return;
    updateActive({ filters: active.filters.filter((_, i) => i !== idx) });
  };

  const categoryValues = (col: string) => {
    if (!active) return [];
    const vals = new Set(filteredData.map(r => r[col]).filter(Boolean));
    return Array.from(vals).sort().slice(0, 50);
  };

  return (
    <div className="max-w-[1400px] mx-auto space-y-5">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-white tracking-tight">Data Hub</h1>
          <p className="text-sm text-zinc-500 mt-1">Upload CSV data, explore statistics, and build interactive visualizations.</p>
        </div>
        {datasets.length > 0 && (
          <button onClick={() => fileRef.current?.click()}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600/10 text-emerald-400 border border-emerald-600/20 rounded-lg text-xs font-medium hover:bg-emerald-600/20 transition-colors">
            <Plus size={14} /> Add Dataset
          </button>
        )}
      </div>

      <input ref={fileRef} type="file" accept=".csv" multiple onChange={handleFileInput} className="hidden" />

      {datasets.length === 0 && !parsing && (
        <div
          onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileRef.current?.click()}
          className={`relative flex flex-col items-center justify-center py-24 cursor-pointer rounded-2xl border-2 border-dashed transition-all duration-300 ${
            isDragging
              ? 'border-emerald-500 bg-emerald-500/5 shadow-[0_0_40px_-12px_rgba(16,185,129,0.25)]'
              : 'border-zinc-800 bg-zinc-900/30 hover:border-zinc-700 hover:bg-zinc-900/50'
          }`}
        >
          {isDragging && (
            <div className="absolute inset-0 rounded-2xl overflow-hidden pointer-events-none">
              <div className="absolute inset-0 animate-pulse bg-gradient-to-br from-emerald-500/5 via-transparent to-cyan-500/5" />
            </div>
          )}
          <div className={`p-4 rounded-2xl mb-4 transition-colors ${isDragging ? 'bg-emerald-500/10' : 'bg-zinc-800/50'}`}>
            <Upload size={28} className={isDragging ? 'text-emerald-400' : 'text-zinc-500'} strokeWidth={1.5} />
          </div>
          <p className="text-sm font-medium text-zinc-300 mb-1">
            {isDragging ? 'Drop CSV files here' : 'Drag & drop CSV files'}
          </p>
          <p className="text-xs text-zinc-600">or click to browse — multiple files supported</p>
        </div>
      )}

      {datasets.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {datasets.map(ds => (
            <div key={ds.id}
              className={`group flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap transition-all border ${
                ds.id === activeId
                  ? 'bg-zinc-800 text-white border-zinc-700'
                  : 'bg-zinc-900/50 text-zinc-500 border-zinc-800/50 hover:text-zinc-300 hover:border-zinc-700'
              }`}
              onClick={() => setActiveId(ds.id)}
            >
              <FileText size={12} />
              <span className="max-w-[120px] truncate">{ds.name}</span>
              <span className="text-zinc-600 text-[10px]">{ds.raw.length}r</span>
              <button onClick={(e) => { e.stopPropagation(); removeDataset(ds.id); }}
                className="opacity-0 group-hover:opacity-100 text-zinc-600 hover:text-red-400 transition-all ml-0.5">
                <X size={12} />
              </button>
            </div>
          ))}
        </div>
      )}

      {parsing && (
        <div className="flex items-center gap-3 p-4 bg-zinc-900/50 border border-zinc-800 rounded-xl">
          <div className="w-4 h-4 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
          <span className="text-sm text-zinc-400">Parsing CSV data...</span>
        </div>
      )}

      {active && (
        <>
          <div className="flex flex-wrap items-center gap-4 px-1">
            <div className="flex items-center gap-1.5 text-xs text-zinc-500">
              <Database size={12} />
              <span>{active.name}</span>
              <span className="text-zinc-700">·</span>
              <span>{formatSize(active.size)}</span>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="flex items-center gap-1 text-zinc-500">
                <Table2 size={11} /> {filteredData.length.toLocaleString()} rows
                {active.filters.length > 0 && <span className="text-amber-500">({active.raw.length} total)</span>}
              </span>
              <span className="flex items-center gap-1 text-zinc-500">
                <Grid3x3 size={11} /> {active.headers.length} cols
              </span>
            </div>
            <div className="flex items-center gap-1 ml-auto">
              <button onClick={exportCSV}
                className="flex items-center gap-1 px-2.5 py-1 text-xs text-zinc-400 hover:text-white bg-zinc-800/50 hover:bg-zinc-800 border border-zinc-800 rounded-lg transition-colors">
                <Download size={12} /> Export CSV
              </button>
              <button
                className="flex items-center gap-1 px-2.5 py-1 text-xs text-zinc-400 hover:text-white bg-zinc-800/50 hover:bg-zinc-800 border border-zinc-800 rounded-lg transition-colors">
                <Download size={12} /> Export PNG
              </button>
            </div>
          </div>

          <div className="flex gap-1 p-1 bg-zinc-900/50 border border-zinc-800 rounded-xl w-fit">
            {(['chart', 'stats', 'filters'] as const).map(t => (
              <button key={t} onClick={() => setTab(t)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  tab === t ? 'bg-zinc-800 text-white' : 'text-zinc-500 hover:text-zinc-300'
                }`}>
                {t === 'chart' && <BarChart2 size={12} />}
                {t === 'stats' && <Eye size={12} />}
                {t === 'filters' && <Filter size={12} />}
                {t.charAt(0).toUpperCase() + t.slice(1)}
              </button>
            ))}
          </div>

          {tab === 'chart' && (
            <div className="grid grid-cols-12 gap-5">
              <div className="col-span-12 lg:col-span-9 space-y-5">
                <div className="bg-zinc-900/40 border border-zinc-800/60 rounded-2xl p-5">
                  {cfg.title && <h2 className="text-sm font-medium text-zinc-300 mb-4">{cfg.title}</h2>}
                  {renderChart()}
                </div>

                {showPreview && filteredData.length > 0 && (
                  <div className="bg-zinc-900/40 border border-zinc-800/60 rounded-2xl p-5">
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-xs font-medium text-zinc-400 uppercase tracking-wider">Data Preview</h3>
                      <button onClick={() => setShowPreview(false)} className="text-zinc-600 hover:text-zinc-400"><X size={14} /></button>
                    </div>
                    <div className="overflow-x-auto rounded-lg border border-zinc-800/50">
                      <table className="w-full text-[11px]">
                        <thead>
                          <tr className="bg-zinc-800/30">
                            {active.headers.map(h => (
                              <th key={h} className="text-left py-2 px-3 font-medium text-zinc-400 whitespace-nowrap">
                                <span className="flex items-center gap-1">
                                  {active.columnTypes[h] === 'numeric' ? <Hash size={9} className="text-cyan-500" /> :
                                   active.columnTypes[h] === 'date' ? <Calendar size={9} className="text-amber-500" /> :
                                   <Type size={9} className="text-emerald-500" />}
                                  {h}
                                </span>
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {filteredData.slice(0, 10).map((row, i) => (
                            <tr key={i} className="border-t border-zinc-800/30 hover:bg-zinc-800/20 transition-colors">
                              {active.headers.map(h => (
                                <td key={h} className={`py-1.5 px-3 font-mono ${active.columnTypes[h] === 'numeric' ? 'text-cyan-400/80' : 'text-zinc-400'}`}>
                                  {row[h]}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {filteredData.length > 10 && (
                      <p className="text-[10px] text-zinc-600 mt-2">Showing 10 of {filteredData.length.toLocaleString()} rows</p>
                    )}
                  </div>
                )}
              </div>

              <div className="col-span-12 lg:col-span-3 space-y-4">
                <div className="bg-zinc-900/40 border border-zinc-800/60 rounded-2xl p-4 space-y-4">
                  <h3 className="text-xs font-medium text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Settings2 size={12} /> Chart Controls
                  </h3>

                  <Field label="Chart Type">
                    <select value={cfg.type} onChange={e => updateConfig({ type: e.target.value as ChartType })}
                      className="w-full px-2.5 py-1.5 bg-zinc-800/80 border border-zinc-700/50 rounded-lg text-white text-xs focus:border-emerald-600/50 focus:outline-none transition-colors">
                      <option value="bar">Bar Chart</option>
                      <option value="line">Line Chart</option>
                      <option value="scatter">Scatter Plot</option>
                      <option value="pie">Pie Chart</option>
                      <option value="histogram">Histogram</option>
                      <option value="heatmap">Heatmap</option>
                    </select>
                  </Field>

                  {cfg.type !== 'histogram' && cfg.type !== 'heatmap' && (
                    <>
                      <Field label="X Axis / Label">
                        <select value={cfg.xField} onChange={e => updateConfig({ xField: e.target.value })}
                          className="w-full px-2.5 py-1.5 bg-zinc-800/80 border border-zinc-700/50 rounded-lg text-white text-xs focus:border-emerald-600/50 focus:outline-none">
                          {active.headers.map(h => <option key={h} value={h}>{h}</option>)}
                        </select>
                      </Field>

                      <Field label="Y Axis / Value(s)">
                        <div className="space-y-1 max-h-[120px] overflow-y-auto">
                          {active.headers.map(h => (
                            <label key={h} className="flex items-center gap-2 text-xs text-zinc-400 hover:text-zinc-300 cursor-pointer">
                              <input type="checkbox" checked={cfg.yFields.includes(h)}
                                onChange={e => {
                                  const next = e.target.checked
                                    ? [...cfg.yFields, h]
                                    : cfg.yFields.filter(y => y !== h);
                                  updateConfig({ yFields: next });
                                }}
                                className="rounded border-zinc-600 bg-zinc-800 text-emerald-500 focus:ring-emerald-500/20 w-3 h-3" />
                              <span className="truncate">{h}</span>
                            </label>
                          ))}
                        </div>
                      </Field>

                      <Field label="Group By (optional)">
                        <select value={cfg.groupField} onChange={e => updateConfig({ groupField: e.target.value })}
                          className="w-full px-2.5 py-1.5 bg-zinc-800/80 border border-zinc-700/50 rounded-lg text-white text-xs focus:border-emerald-600/50 focus:outline-none">
                          <option value="">None</option>
                          {active.headers.map(h => <option key={h} value={h}>{h}</option>)}
                        </select>
                      </Field>
                    </>
                  )}

                  <Field label="Title">
                    <input type="text" value={cfg.title} onChange={e => updateConfig({ title: e.target.value })}
                      placeholder="Chart title..."
                      className="w-full px-2.5 py-1.5 bg-zinc-800/80 border border-zinc-700/50 rounded-lg text-white text-xs placeholder:text-zinc-600 focus:border-emerald-600/50 focus:outline-none" />
                  </Field>

                  <Field label="Legend Position">
                    <select value={cfg.legendPosition} onChange={e => updateConfig({ legendPosition: e.target.value as LegendPosition })}
                      className="w-full px-2.5 py-1.5 bg-zinc-800/80 border border-zinc-700/50 rounded-lg text-white text-xs focus:border-emerald-600/50 focus:outline-none">
                      <option value="top">Top</option>
                      <option value="bottom">Bottom</option>
                    </select>
                  </Field>

                  <Field label="Color Palette">
                    <div className="flex gap-1.5">
                      {PALETTES.map((p, i) => (
                        <button key={i} onClick={() => updateConfig({ colorPalette: i })}
                          className={`flex gap-0.5 p-1 rounded-md border transition-colors ${cfg.colorPalette === i ? 'border-zinc-500' : 'border-transparent hover:border-zinc-700'}`}>
                          {p.slice(0, 4).map((c, j) => <div key={j} className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: c }} />)}
                        </button>
                      ))}
                    </div>
                  </Field>

                  <div className="space-y-2 pt-1 border-t border-zinc-800/50">
                    <Toggle label="Grid Lines" value={cfg.showGrid} onChange={v => updateConfig({ showGrid: v })} />
                    {cfg.type === 'bar' && <Toggle label="Stacked" value={cfg.stacked} onChange={v => updateConfig({ stacked: v })} />}
                    {cfg.type === 'bar' && <Toggle label="Horizontal" value={cfg.horizontal} onChange={v => updateConfig({ horizontal: v })} />}
                    {(cfg.type === 'line') && <Toggle label="Area Fill" value={cfg.areaFill} onChange={v => updateConfig({ areaFill: v })} />}
                    {cfg.type === 'line' && (
                      <Field label="Interpolation">
                        <select value={cfg.interpolation} onChange={e => updateConfig({ interpolation: e.target.value as Interpolation })}
                          className="w-full px-2.5 py-1.5 bg-zinc-800/80 border border-zinc-700/50 rounded-lg text-white text-xs focus:border-emerald-600/50 focus:outline-none">
                          <option value="linear">Linear</option>
                          <option value="step">Step</option>
                          <option value="monotone">Monotone</option>
                        </select>
                      </Field>
                    )}
                    {cfg.type === 'pie' && <Toggle label="Donut" value={cfg.donut} onChange={v => updateConfig({ donut: v })} />}
                    {cfg.type === 'pie' && <Toggle label="Show Percentages" value={cfg.showPercentages} onChange={v => updateConfig({ showPercentages: v })} />}
                    {cfg.type === 'histogram' && (
                      <Field label="Bin Method">
                        <select value={cfg.binMethod} onChange={e => updateConfig({ binMethod: e.target.value as BinMethod })}
                          className="w-full px-2.5 py-1.5 bg-zinc-800/80 border border-zinc-700/50 rounded-lg text-white text-xs focus:border-emerald-600/50 focus:outline-none">
                          <option value="sturges">Sturges</option>
                          <option value="scott">Scott</option>
                          <option value="fd">Freedman-Diaconis</option>
                        </select>
                      </Field>
                    )}
                    {cfg.type === 'heatmap' && (
                      <Field label="Color Scale">
                        <select value={cfg.colorScale} onChange={e => updateConfig({ colorScale: e.target.value as ColorScale })}
                          className="w-full px-2.5 py-1.5 bg-zinc-800/80 border border-zinc-700/50 rounded-lg text-white text-xs focus:border-emerald-600/50 focus:outline-none">
                          <option value="viridis">Viridis</option>
                          <option value="plasma">Plasma</option>
                          <option value="coolwarm">Cool-Warm</option>
                        </select>
                      </Field>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'stats' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <StatCard label="Rows" value={active.raw.length.toLocaleString()} icon={<Table2 size={14} className="text-emerald-500" />} />
                <StatCard label="Columns" value={active.headers.length.toString()} icon={<Grid3x3 size={14} className="text-cyan-500" />} />
                <StatCard label="Numeric" value={Object.values(columnStats).filter(s => s.type === 'numeric').length.toString()} icon={<Hash size={14} className="text-amber-500" />} />
                <StatCard label="Categorical" value={Object.values(columnStats).filter(s => s.type === 'string').length.toString()} icon={<Type size={14} className="text-violet-500" />} />
              </div>

              <div className="bg-zinc-900/40 border border-zinc-800/60 rounded-2xl overflow-hidden">
                <div className="px-5 py-3 border-b border-zinc-800/50">
                  <h3 className="text-xs font-medium text-zinc-400 uppercase tracking-wider">Column Statistics</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-zinc-500 border-b border-zinc-800/40">
                        <th className="text-left py-2 px-4 font-medium">Column</th>
                        <th className="text-left py-2 px-3 font-medium">Type</th>
                        <th className="text-right py-2 px-3 font-medium">Missing</th>
                        <th className="text-right py-2 px-3 font-medium">Min</th>
                        <th className="text-right py-2 px-3 font-medium">Max</th>
                        <th className="text-right py-2 px-3 font-medium">Mean</th>
                        <th className="text-right py-2 px-3 font-medium">Median</th>
                        <th className="text-right py-2 px-3 font-medium">Std Dev</th>
                        <th className="text-right py-2 px-3 font-medium">Unique</th>
                        <th className="text-left py-2 px-3 font-medium">Mode</th>
                      </tr>
                    </thead>
                    <tbody>
                      {active.headers.map(h => {
                        const s = columnStats[h];
                        return (
                          <tr key={h} className="border-b border-zinc-800/20 hover:bg-zinc-800/10 transition-colors">
                            <td className="py-2 px-4 font-medium text-zinc-300 font-mono whitespace-nowrap">{h}</td>
                            <td className="py-2 px-3">
                              <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium ${
                                s.type === 'numeric' ? 'bg-cyan-500/10 text-cyan-400' :
                                s.type === 'date' ? 'bg-amber-500/10 text-amber-400' :
                                'bg-emerald-500/10 text-emerald-400'
                              }`}>
                                {s.type === 'numeric' ? <Hash size={8} /> : s.type === 'date' ? <Calendar size={8} /> : <Type size={8} />}
                                {s.type}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-right font-mono text-zinc-500">{s.missing > 0 ? <span className="text-amber-400">{s.missing}</span> : '0'}</td>
                            <td className="py-2 px-3 text-right font-mono text-zinc-400">{s.type === 'numeric' ? fmt(s.min) : '—'}</td>
                            <td className="py-2 px-3 text-right font-mono text-zinc-400">{s.type === 'numeric' ? fmt(s.max) : '—'}</td>
                            <td className="py-2 px-3 text-right font-mono text-zinc-400">{s.type === 'numeric' ? fmt(s.mean) : '—'}</td>
                            <td className="py-2 px-3 text-right font-mono text-zinc-400">{s.type === 'numeric' ? fmt(s.median) : '—'}</td>
                            <td className="py-2 px-3 text-right font-mono text-zinc-400">{s.type === 'numeric' ? fmt(s.stdDev) : '—'}</td>
                            <td className="py-2 px-3 text-right font-mono text-zinc-400">{s.unique !== undefined ? s.unique : '—'}</td>
                            <td className="py-2 px-3 font-mono text-zinc-500 max-w-[100px] truncate">{s.mode || '—'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {correlationMatrix.headers.length >= 2 && (
                <div className="bg-zinc-900/40 border border-zinc-800/60 rounded-2xl p-5">
                  <h3 className="text-xs font-medium text-zinc-400 uppercase tracking-wider mb-4">Correlation Matrix</h3>
                  <div className="overflow-auto max-h-[360px]">
                    <table className="text-[11px] border-collapse">
                      <thead>
                        <tr>
                          <th className="p-1.5" />
                          {correlationMatrix.headers.map(h => (
                            <th key={h} className="p-1.5 text-zinc-500 font-mono font-normal max-w-[80px] truncate">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {correlationMatrix.headers.map((h1, i) => (
                          <tr key={h1}>
                            <td className="p-1.5 text-zinc-400 font-mono font-medium whitespace-nowrap">{h1}</td>
                            {correlationMatrix.headers.map((h2, j) => {
                              const v = correlationMatrix.matrix[i][j];
                              const abs = Math.abs(v);
                              const color = v >= 0
                                ? `rgba(16,185,129,${abs * 0.6})`
                                : `rgba(239,68,68,${abs * 0.6})`;
                              return (
                                <td key={h2} className="p-1.5 text-center font-mono" style={{ backgroundColor: color }}>
                                  <span className="text-zinc-200">{v.toFixed(2)}</span>
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {showPreview && filteredData.length > 0 && (
                <div className="bg-zinc-900/40 border border-zinc-800/60 rounded-2xl p-5">
                  <h3 className="text-xs font-medium text-zinc-400 uppercase tracking-wider mb-3">Data Preview</h3>
                  <div className="overflow-x-auto rounded-lg border border-zinc-800/50">
                    <table className="w-full text-[11px]">
                      <thead>
                        <tr className="bg-zinc-800/30">
                          {active.headers.map(h => (
                            <th key={h} className="text-left py-2 px-3 font-medium text-zinc-400 whitespace-nowrap">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {filteredData.slice(0, 10).map((row, i) => (
                          <tr key={i} className="border-t border-zinc-800/30">
                            {active.headers.map(h => (
                              <td key={h} className={`py-1.5 px-3 font-mono ${active.columnTypes[h] === 'numeric' ? 'text-cyan-400/80' : 'text-zinc-400'}`}>
                                {row[h]}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'filters' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Filter size={14} className="text-zinc-500" />
                  <span className="text-xs text-zinc-400">
                    {active.filters.length === 0 ? 'No active filters' : `${active.filters.length} filter${active.filters.length > 1 ? 's' : ''} active`}
                    {active.filters.length > 0 && <span className="text-zinc-600"> — showing {filteredData.length.toLocaleString()} of {active.raw.length.toLocaleString()} rows</span>}
                  </span>
                </div>
                <button onClick={addFilter}
                  className="flex items-center gap-1 px-2.5 py-1 text-xs text-emerald-400 bg-emerald-600/10 border border-emerald-600/20 rounded-lg hover:bg-emerald-600/20 transition-colors">
                  <Plus size={12} /> Add Filter
                </button>
              </div>

              {active.filters.length === 0 && (
                <div className="flex flex-col items-center justify-center py-16 text-zinc-600 gap-2 bg-zinc-900/30 border border-zinc-800/50 rounded-2xl">
                  <Filter size={32} strokeWidth={1.2} />
                  <p className="text-sm">No filters applied</p>
                  <p className="text-xs text-zinc-700">Add filters to narrow down your dataset</p>
                </div>
              )}

              {active.filters.map((f, idx) => (
                <div key={idx} className="bg-zinc-900/40 border border-zinc-800/60 rounded-xl p-4 space-y-3">
                  <div className="flex items-center gap-3">
                    <select value={f.column}
                      onChange={e => {
                        const col = e.target.value;
                        const isNum = active.columnTypes[col] === 'numeric';
                        updateFilter(idx, { column: col, type: isNum ? 'range' : 'category', selectedValues: [], rangeMin: 0, rangeMax: 100 });
                      }}
                      className="px-2.5 py-1.5 bg-zinc-800/80 border border-zinc-700/50 rounded-lg text-white text-xs focus:border-emerald-600/50 focus:outline-none">
                      {active.headers.map(h => <option key={h} value={h}>{h}</option>)}
                    </select>
                    <span className="text-[10px] text-zinc-600 uppercase">{f.type === 'range' ? 'Range' : 'Category'}</span>
                    <button onClick={() => removeFilter(idx)} className="ml-auto text-zinc-600 hover:text-red-400 transition-colors">
                      <Trash2 size={13} />
                    </button>
                  </div>

                  {f.type === 'range' && (
                    <div className="flex items-center gap-3">
                      <input type="number" value={f.rangeMin} onChange={e => updateFilter(idx, { rangeMin: parseFloat(e.target.value) || 0 })}
                        className="w-28 px-2.5 py-1.5 bg-zinc-800/80 border border-zinc-700/50 rounded-lg text-white text-xs focus:border-emerald-600/50 focus:outline-none"
                        placeholder="Min" />
                      <span className="text-zinc-600 text-xs">to</span>
                      <input type="number" value={f.rangeMax} onChange={e => updateFilter(idx, { rangeMax: parseFloat(e.target.value) || 0 })}
                        className="w-28 px-2.5 py-1.5 bg-zinc-800/80 border border-zinc-700/50 rounded-lg text-white text-xs focus:border-emerald-600/50 focus:outline-none"
                        placeholder="Max" />
                    </div>
                  )}

                  {f.type === 'category' && (
                    <div className="flex flex-wrap gap-1.5 max-h-[120px] overflow-y-auto">
                      {categoryValues(f.column).map(v => (
                        <button key={v}
                          onClick={() => {
                            const next = f.selectedValues.includes(v)
                              ? f.selectedValues.filter(sv => sv !== v)
                              : [...f.selectedValues, v];
                            updateFilter(idx, { selectedValues: next });
                          }}
                          className={`px-2 py-0.5 rounded text-[11px] border transition-colors ${
                            f.selectedValues.includes(v)
                              ? 'bg-emerald-600/20 text-emerald-400 border-emerald-600/30'
                              : 'bg-zinc-800/50 text-zinc-500 border-zinc-800 hover:text-zinc-300'
                          }`}>
                          {v}
                        </button>
                      ))}
                      {categoryValues(f.column).length === 0 && (
                        <span className="text-xs text-zinc-600">No values found</span>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <label className="block text-[10px] font-medium text-zinc-500 uppercase tracking-wider">{label}</label>
      {children}
    </div>
  );
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button onClick={() => onChange(!value)} className="flex items-center justify-between w-full group">
      <span className="text-xs text-zinc-400 group-hover:text-zinc-300">{label}</span>
      {value
        ? <ToggleRight size={16} className="text-emerald-500" />
        : <ToggleLeft size={16} className="text-zinc-600" />
      }
    </button>
  );
}

function StatCard({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return (
    <div className="bg-zinc-900/40 border border-zinc-800/60 rounded-xl p-3 flex items-center gap-3">
      <div className="p-2 bg-zinc-800/50 rounded-lg">{icon}</div>
      <div>
        <p className="text-lg font-semibold text-white">{value}</p>
        <p className="text-[10px] text-zinc-500 uppercase tracking-wider">{label}</p>
      </div>
    </div>
  );
}
