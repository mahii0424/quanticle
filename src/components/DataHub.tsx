import React, { useState, useMemo } from "react";
import Papa from "papaparse";
import { ResponsiveContainer, LineChart, Line, BarChart, Bar, ScatterChart, Scatter, AreaChart, Area, XAxis, YAxis, Tooltip, Legend, CartesianGrid } from "recharts";
import { Database, FileSpreadsheet, Play, Activity, AlertCircle, RefreshCw, Sparkles, Search, Trash2, Download, Table, BarChart3, Check, X, TrendingUp } from "lucide-react";
import { fetchWithErrorHandling } from "../utils/fetchWithErrorHandling";
import AIResponseRenderer from "./AIResponseRenderer";
import CitationStrip from "./CitationStrip";
import { useAuth } from "../contexts/AuthContext";

export default function DataHub() {
  const { accessToken } = useAuth();
  const [csvData, setCsvData] = useState<any[]>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [xAxisKey, setXAxisKey] = useState("");
  const [yAxisKey, setYAxisKey] = useState("");
  const [chartType, setChartType] = useState<"line" | "bar" | "scatter" | "area">("line");
  const [errorStatus, setErrorStatus] = useState<string | null>(null);

  // New state variables
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState<"chart" | "table">("chart");
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  // Real-time row filtering based on column values
  const filteredData = useMemo(() => {
    return csvData.filter((row) => {
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return headers.some((h) => {
        const val = row[h];
        return val !== undefined && val !== null && String(val).toLowerCase().includes(q);
      });
    });
  }, [csvData, searchQuery, headers]);

  // Download CSV of the currently viewed experimental dataset (respects filtering)
  const handleDownloadCSV = () => {
    const dataToDownload = filteredData.length > 0 ? filteredData : csvData;
    if (!dataToDownload || dataToDownload.length === 0) return;
    try {
      const csvContent = Papa.unparse(dataToDownload);
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", searchQuery.trim() ? "filtered_experimental_data.csv" : "experimental_dataset.csv");
      link.style.visibility = "hidden";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error("Failed to download CSV", err);
    }
  };

  // Clear loaded dataset completely from local state
  const handleClearData = () => {
    setCsvData([]);
    setHeaders([]);
    setXAxisKey("");
    setYAxisKey("");
    setSearchQuery("");
    setErrorStatus(null);
    setShowClearConfirm(false);
  };

  const exportToCSV = () => {
    if (!csvData || csvData.length === 0) return;
    try {
      const csvContent = Papa.unparse(csvData);
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", "processed_data.csv");
      link.style.visibility = "hidden";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error("Failed to export to CSV", err);
    }
  };

  // AI draft states
  const [draftWriteup, setDraftWriteup] = useState<string | null>(null);
  const [loadingDraft, setLoadingDraft] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);

  // Statistical analysis states
  const [aiInterpretation, setAiInterpretation] = useState<string | null>(null);
  const [loadingInterpretation, setLoadingInterpretation] = useState(false);
  const [aiResult, setAiResult] = useState<{ structured: any; recommendedChart?: string; citations?: any[] } | null>(null);
  const [chartSwitchNotice, setChartSwitchNotice] = useState<string | null>(null);
  const [loadingStructuredInterpretation, setLoadingStructuredInterpretation] = useState(false);

  React.useEffect(() => {
    setDraftWriteup(null);
    setDraftError(null);
    setAiInterpretation(null);
  }, [csvData]);

  // Compute descriptive statistics for numeric columns
  const descriptiveStats = useMemo(() => {
    if (!csvData.length || !headers.length) return {};

    const stats: Record<string, { mean: number; median: number; stdDev: number; min: number; max: number; q1: number; q3: number }> = {};

    headers.forEach(header => {
      const values = csvData
        .map(row => parseFloat(row[header]))
        .filter(val => !isNaN(val));

      if (values.length > 0) {
        values.sort((a, b) => a - b);
        const mean = values.reduce((sum, val) => sum + val, 0) / values.length;
        const median = values.length % 2 === 0
          ? (values[values.length / 2 - 1] + values[values.length / 2]) / 2
          : values[Math.floor(values.length / 2)];
        const variance = values.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / values.length;
        const stdDev = Math.sqrt(variance);
        const min = values[0];
        const max = values[values.length - 1];
        const q1 = values[Math.floor(values.length * 0.25)];
        const q3 = values[Math.floor(values.length * 0.75)];

        stats[header] = { mean, median, stdDev, min, max, q1, q3 };
      }
    });

    return stats;
  }, [csvData, headers]);

  // Get numeric columns for histograms
  const numericColumns = useMemo(() => {
    return Object.keys(descriptiveStats);
  }, [descriptiveStats]);

  // Compute histogram data for a column
  const getHistogramData = (column: string, bins: number = 10) => {
    const values = csvData
      .map(row => parseFloat(row[column]))
      .filter(val => !isNaN(val));

    if (values.length === 0) return [];

    const min = Math.min(...values);
    const max = Math.max(...values);
    const binWidth = (max - min) / bins;

    const histogram = Array(bins).fill(0).map((_, i) => ({
      bin: `${(min + i * binWidth).toFixed(1)}`,
      count: 0
    }));

    values.forEach(val => {
      const binIndex = Math.min(Math.floor((val - min) / binWidth), bins - 1);
      histogram[binIndex].count++;
    });

    return histogram;
  };

  // Compute correlation matrix for numeric columns
  const correlationMatrix = useMemo(() => {
    const cols = numericColumns;
    if (cols.length < 2 || cols.length > 8) return null;

    const matrix: Record<string, Record<string, number>> = {};

    cols.forEach(col1 => {
      matrix[col1] = {};
      cols.forEach(col2 => {
        const values1 = csvData.map(row => parseFloat(row[col1])).filter(v => !isNaN(v));
        const values2 = csvData.map(row => parseFloat(row[col2])).filter(v => !isNaN(v));

        if (values1.length === values2.length && values1.length > 1) {
          const mean1 = values1.reduce((s, v) => s + v, 0) / values1.length;
          const mean2 = values2.reduce((s, v) => s + v, 0) / values2.length;

          let numerator = 0;
          let denom1 = 0;
          let denom2 = 0;

          for (let i = 0; i < values1.length; i++) {
            const diff1 = values1[i] - mean1;
            const diff2 = values2[i] - mean2;
            numerator += diff1 * diff2;
            denom1 += diff1 * diff1;
            denom2 += diff2 * diff2;
          }

          const correlation = numerator / Math.sqrt(denom1 * denom2);
          matrix[col1][col2] = isNaN(correlation) ? 0 : correlation;
        } else {
          matrix[col1][col2] = 0;
        }
      });
    });

    return matrix;
  }, [csvData, numericColumns]);

  // Detect outliers (values > 3 std dev from mean)
  const outliers = useMemo(() => {
    const outlierRows: any[] = [];

    csvData.forEach((row, rowIndex) => {
      numericColumns.forEach(col => {
        const val = parseFloat(row[col]);
        if (!isNaN(val) && descriptiveStats[col]) {
          const { mean, stdDev } = descriptiveStats[col];
          if (Math.abs(val - mean) > 3 * stdDev) {
            outlierRows.push({
              rowIndex,
              column: col,
              value: val,
              mean,
              stdDev,
              zScore: Math.abs((val - mean) / stdDev)
            });
          }
        }
      });
    });

    return outlierRows;
  }, [csvData, numericColumns, descriptiveStats]);

  // AI interpretation
  const handleRunStatisticalAnalysis = async () => {
    if (Object.keys(descriptiveStats).length === 0) return;
    setLoadingStructuredInterpretation(true);
    setAiResult(null);
    try {
      const res = await fetch('/api/ai/data/interpret', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': accessToken ? `Bearer ${accessToken}` : '' },
        body: JSON.stringify({ stats: descriptiveStats, rawData: csvData, headers, xKey: xAxisKey, yKey: yAxisKey })
      });
      const data = await res.json();
      if (data.structured) {
        setAiResult(data);
        if (data.recommendedChart && data.recommendedChart !== chartType && ['line','bar','scatter','area'].includes(data.recommendedChart)) {
          setChartType(data.recommendedChart as any);
          setChartSwitchNotice(`AI switched to ${data.recommendedChart} chart — better for this data type`);
          setTimeout(() => setChartSwitchNotice(null), 5000);
        }
      }
    } catch (err) { console.error('[DataHub] AI analysis failed:', err); }
    finally { setLoadingStructuredInterpretation(false); }
  };

  // Deprecated: replaced by handleRunStatisticalAnalysis which returns full structured output
  const handleGetAIInterpretation = handleRunStatisticalAnalysis;

  const handleDraftAIResults = async () => {
    if (!csvData || csvData.length === 0) return;
    setLoadingDraft(true);
    setDraftError(null);
    setDraftWriteup(null);

    // Compute basic statistics
    let avgY = 0;
    let minY = Infinity;
    let maxY = -Infinity;
    
    try {
      const yVals = csvData.map(r => Number(r[yAxisKey])).filter(v => !isNaN(v));
      if (yVals.length > 0) {
        avgY = yVals.reduce((sum, v) => sum + v, 0) / yVals.length;
        minY = Math.min(...yVals);
        maxY = Math.max(...yVals);
      }
    } catch {}

    const summaryStats = {
      sampleCount: csvData.length,
      averageY: avgY.toFixed(3),
      minY: minY === Infinity ? 0 : minY.toFixed(3),
      maxY: maxY === -Infinity ? 0 : maxY.toFixed(3),
    };

    try {
      const result = await fetchWithErrorHandling<{ writeup: string }>("/api/ai/data/interpret", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          headers: headers,
          sampleData: csvData.slice(0, 10), // first 10 rows
          xAxis: xAxisKey,
          yAxis: yAxisKey,
          summaryStats
        })
      }, accessToken);

      if (!result.success) {
        throw new Error(result.userMessage);
      }

      setDraftWriteup(result.data.writeup);
    } catch (err: any) {
      setDraftError(err.message || "Something went wrong writing statistical sections.");
    } finally {
      setLoadingDraft(false);
    }
  };

  // File parsing mechanism
  const handleCSVUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    Papa.parse(file, {
      header: true,
      dynamicTyping: true,
      skipEmptyLines: true,
      complete: (results) => {
        if (results.data && results.data.length > 0) {
          const firstRow = results.data[0] as any;
          const detectedHeaders = Object.keys(firstRow);
          
          setHeaders(detectedHeaders);
          setCsvData(results.data);
          
          // Autofill defaults
          setXAxisKey(detectedHeaders[0] || "");
          setYAxisKey(detectedHeaders[1] || detectedHeaders[0] || "");
          // Auto-detect best columns for chart
          const firstTextCol = detectedHeaders.find(h => typeof results.data[0][h] === "string" || isNaN(Number(results.data[0][h])));
          const firstNumericCol = detectedHeaders.find(h => !isNaN(Number(results.data[0][h])) && results.data[0][h] !== "");
          if (firstTextCol) setXAxisKey(firstTextCol);
          if (firstNumericCol) setYAxisKey(firstNumericCol);
          setErrorStatus(null);
        } else {
          setErrorStatus("The chosen CSV contains empty rows or failed compliance checks.");
        }
      },
      error: (err) => {
        setErrorStatus(`Parse Error: ${err.message}`);
      }
    });
  };


  return (
    <div id="data-hub-canvas" className="space-y-6">
      
      {/* Title */}
      <div className="p-6 bg-slate-900/50 border border-slate-800 rounded-xl">
        <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
          <Database className="w-5 h-5 text-teal-400" />
          Data Hub & Grid Analyzer
        </h2>
        <p className="text-slate-400 text-sm mt-1">
          Upload experimental CSV grids, select numerical axes configurations, and plot customizable charts locally using Recharts.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-left">
        
        {/* CSV Upload / axis configuration column */}
        <div className="lg:col-span-4 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4 h-fit">
          <h3 className="font-semibold text-xs text-slate-400 uppercase tracking-wider pb-2 border-b border-slate-800/80">
            Configure Grid Inputs
          </h3>

          {errorStatus && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs rounded-lg flex gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{errorStatus}</span>
            </div>
          )}

          {/* Manual Input File Selector */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-400 uppercase leading-snug">
              1. Import CSV Spreadsheet
            </label>
            <div className="relative border border-slate-800 hover:border-teal-500/30 rounded-lg p-3 bg-slate-950/40 text-center cursor-pointer transition-all">
              <input
                type="file"
                accept=".csv"
                onChange={handleCSVUpload}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
              <span className="text-xs text-slate-300 font-medium">Click to Select CSV File</span>
              <p className="text-[10px] text-slate-500 mt-0.5">Spreadsheets parsed secure locally.</p>
            </div>
          </div>

          {/* Selectors */}
          {headers.length > 0 && (
            <div className="space-y-3.5 pt-3 border-t border-slate-800/80 animate-fade-in">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">Parameters Mapping</span>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">X-AXIS PIXEL (Horizontal)</label>
                <select
                  value={xAxisKey}
                  onChange={(e) => setXAxisKey(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-xs text-slate-200"
                >
                  {headers.map(h => <option key={h} value={h}>{h}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">Y-AXIS PLOT (Vertical)</label>
                <select
                  value={yAxisKey}
                  onChange={(e) => setYAxisKey(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-xs text-slate-200"
                >
                  {headers.map(h => <option key={h} value={h}>{h}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1 text-left">CHART TEMPLATE TYPE</label>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                  {(["line", "bar", "scatter", "area"] as const).map(type => (
                    <button
                      key={type}
                      onClick={() => setChartType(type)}
                      className={`py-1.5 rounded text-xs font-semibold uppercase tracking-wider cursor-pointer border ${
                        chartType === type
                          ? "bg-teal-500/15 border-teal-500 text-teal-400"
                          : "bg-slate-950/20 border-slate-850 text-slate-500 hover:text-slate-350"
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

        </div>

        {/* Plotting Column */}
        <div className="lg:col-span-8 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4 relative overflow-hidden">
          
          {/* Custom Clear Data Confirmation Dialog */}
          {showClearConfirm && (
            <div className="absolute inset-0 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center z-50 p-4">
              <div className="bg-slate-900 border-2 border-slate-800 rounded-xl p-6 max-w-sm w-full space-y-4 shadow-2xl animate-fade-in text-center">
                <div className="mx-auto w-12 h-12 rounded-full bg-rose-500/10 flex items-center justify-center border border-rose-500/20 text-rose-500 animate-pulse">
                  <Trash2 className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-100">Clear All Loaded Data?</h4>
                  <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                    This will wipe the currently loaded dataset from local state and reset your active analysis workspace. This action cannot be undone.
                  </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                  <button
                    onClick={() => setShowClearConfirm(false)}
                    className="py-2 bg-slate-800 hover:bg-slate-750 text-slate-300 font-semibold rounded text-xs transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleClearData}
                    className="py-2 bg-rose-600 hover:bg-rose-500 text-white font-semibold rounded text-xs transition-colors cursor-pointer"
                  >
                    Yes, Wipe Data
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Header & View Switcher */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <h3 className="font-semibold text-slate-200 text-xs flex items-center gap-1.5 uppercase tracking-wider">
              {viewMode === "chart" ? <Activity className="w-3.5 h-3.5 text-teal-400" /> : <Table className="w-3.5 h-3.5 text-teal-400" />}
              {viewMode === "chart" ? "Dynamic Plotting Canvas" : "Experimental Grid Ledger"}
            </h3>
            
            <div className="flex bg-slate-950 p-0.5 border border-slate-850 rounded-lg">
              <button
                onClick={() => setViewMode("chart")}
                className={`px-3 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-all ${
                  viewMode === "chart"
                    ? "bg-teal-500/15 text-teal-400 font-bold border border-teal-500/20"
                    : "text-slate-500 hover:text-slate-300 border border-transparent"
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                Chart View
              </button>
              <button
                onClick={() => setViewMode("table")}
                className={`px-3 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-all ${
                  viewMode === "table"
                    ? "bg-teal-500/15 text-teal-400 font-bold border border-teal-500/20"
                    : "text-slate-500 hover:text-slate-300 border border-transparent"
                }`}
              >
                <Table className="w-3.5 h-3.5" />
                Data Table
              </button>
            </div>
          </div>

          {csvData.length > 0 ? (
            <div className="space-y-5">
              
              {/* Controls bar (Search, Clear, Download) present above the main workspace */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-950/40 p-3 border border-slate-850 rounded-lg">
                <div className="relative flex-1 max-w-sm">
                  <span className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none">
                    <Search className="w-3.5 h-3.5 text-slate-500" />
                  </span>
                  <input
                    type="text"
                    placeholder="Search column values (real-time)..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 hover:border-slate-700 focus:border-teal-500/50 rounded pl-8.5 pr-2.5 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none transition-colors"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery("")}
                      className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-500 hover:text-slate-300"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={handleDownloadCSV}
                    className="px-3 py-1.5 bg-slate-900 hover:bg-slate-850 text-teal-400 border border-slate-800 hover:border-teal-500/30 font-mono font-bold text-[10px] rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors"
                    title="Download CSV"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download CSV
                  </button>
                  
                  <button
                    onClick={() => setShowClearConfirm(true)}
                    className="px-3 py-1.5 bg-slate-900 hover:bg-rose-950/20 text-rose-400 border border-slate-800 hover:border-rose-500/30 font-mono font-bold text-[10px] rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors"
                    title="Wipe active loaded dataset"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear Data
                  </button>
                </div>
              </div>

              {/* Toggleable view: Chart vs Table */}
              {viewMode === "chart" ? (
                <div className="space-y-4">
                  <div className="h-[280px]">
                    <ResponsiveContainer width="100%" height="100%">
                      {chartType === "line" ? (
                        <LineChart data={filteredData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                          <XAxis dataKey={xAxisKey} stroke="#64748b" fontSize={10} />
                          <YAxis stroke="#64748b" fontSize={10} />
                          <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155" }} />
                          <Legend verticalAlign="top" height={36} />
                          <Line type="monotone" dataKey={yAxisKey} stroke="#14b8a6" strokeWidth={3} dot={{ fill: "#14b8a6", radius: 3 }} />
                        </LineChart>
                      ) : chartType === "bar" ? (
                        <BarChart data={filteredData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                          <XAxis dataKey={xAxisKey} stroke="#64748b" fontSize={10} />
                          <YAxis stroke="#64748b" fontSize={10} />
                          <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155" }} />
                          <Legend verticalAlign="top" height={36} />
                          <Bar dataKey={yAxisKey} fill="#14b8a6" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      ) : chartType === "area" ? (
                        <AreaChart data={filteredData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                          <XAxis dataKey={xAxisKey} stroke="#64748b" fontSize={10} />
                          <YAxis stroke="#64748b" fontSize={10} />
                          <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155" }} />
                          <Legend verticalAlign="top" height={36} />
                          <Area type="monotone" dataKey={yAxisKey} stroke="#14b8a6" fill="#14b8a6" fillOpacity={0.15} />
                        </AreaChart>
                      ) : (
                        <ScatterChart margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                          <XAxis type="number" dataKey={xAxisKey} name={xAxisKey} stroke="#64748b" fontSize={10} />
                          <YAxis type="number" dataKey={yAxisKey} name={yAxisKey} stroke="#64748b" fontSize={10} />
                          <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155" }} />
                          <Legend verticalAlign="top" height={36} />
                          <Scatter name={`${xAxisKey} vs ${yAxisKey}`} data={filteredData} fill="#14b8a6" />
                        </ScatterChart>
                      )}
                    </ResponsiveContainer>
                  </div>
                  
                  {/* Small preview footer */}
                  <div className="text-[10px] text-slate-500 flex justify-between items-center bg-slate-950/20 p-2 rounded border border-slate-850/40">
                    <span>Showing plot of {filteredData.length} records.</span>
                    {searchQuery && <span className="text-teal-400 font-mono">Filter: "{searchQuery}"</span>}
                  </div>
                </div>
              ) : (
                <div className="space-y-3 animate-fade-in">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">
                      Data Table View ({filteredData.length} of {csvData.length} rows)
                    </span>
                    {searchQuery && (
                      <span className="text-[10px] font-mono text-teal-400 bg-teal-500/10 px-2 py-0.5 rounded">
                        Filtered dataset
                      </span>
                    )}
                  </div>
                  
                  <div className="overflow-x-auto rounded-lg border border-slate-850 max-h-[350px] overflow-y-auto">
                    <table className="w-full text-left text-xs bg-slate-950/40 text-slate-400 relative">
                      <thead className="sticky top-0 bg-slate-950 z-10 border-b border-slate-850">
                        <tr className="font-mono uppercase text-[10px]">
                          {headers.map(h => <th key={h} className="px-3.5 py-2.5 text-slate-400 bg-slate-955">{h}</th>)}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-900">
                        {filteredData.length > 0 ? (
                          filteredData.map((row, idx) => (
                            <tr key={idx} className="hover:bg-slate-950/30 transition-colors">
                              {headers.map(h => <td key={h} className="px-3.5 py-2 font-mono text-slate-300">{row[h]}</td>)}
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={headers.length} className="px-3.5 py-8 text-center text-slate-500 font-mono">
                              No matching experimental rows found for query "{searchQuery}".
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Statistical Analysis Section */}
              {Object.keys(descriptiveStats).length > 0 && (
                <div className="pt-5 border-t border-slate-800/80 space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h4 className="text-xs font-bold text-slate-200 flex items-center gap-1.5 uppercase tracking-wider font-sans">
                        <TrendingUp className="w-3.5 h-3.5 text-teal-400" />
                        Statistical Analysis
                      </h4>
                      <p className="text-[10px] text-slate-500">
                        Descriptive statistics, distributions, correlations, and outlier detection.
                      </p>
                    </div>
                    <button
                      onClick={handleRunStatisticalAnalysis}
                      disabled={loadingStructuredInterpretation}
                      className="px-4 py-2 bg-[#00C2A8] hover:bg-[#00a896] text-black font-bold text-sm rounded-lg flex items-center gap-1.5 cursor-pointer transition-all disabled:opacity-50"
                    >
                      <Sparkles className="w-4 h-4" />
                      {loadingStructuredInterpretation ? "ANALYZING..." : "Run Statistical Analysis"}
                    </button>
                  </div>

                  {/* Descriptive Statistics Table */}
                  <div className="bg-slate-950/40 border border-slate-800 rounded-lg overflow-hidden">
                    <div className="px-4 py-2 border-b border-slate-800 bg-slate-950">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Descriptive Statistics</span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-950/60">
                          <tr className="font-mono text-[10px] text-slate-500">
                            <th className="px-3 py-2">Column</th>
                            <th className="px-3 py-2">Mean</th>
                            <th className="px-3 py-2">Median</th>
                            <th className="px-3 py-2">Std Dev</th>
                            <th className="px-3 py-2">Min</th>
                            <th className="px-3 py-2">Max</th>
                            <th className="px-3 py-2">Q1</th>
                            <th className="px-3 py-2">Q3</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/50">
                          {Object.entries(descriptiveStats).map(([col, stats]) => (
                            <tr key={col} className="hover:bg-slate-950/30">
                              <td className="px-3 py-2 font-mono text-teal-400">{col}</td>
                              <td className="px-3 py-2 text-slate-300">{stats.mean.toFixed(3)}</td>
                              <td className="px-3 py-2 text-slate-300">{stats.median.toFixed(3)}</td>
                              <td className="px-3 py-2 text-slate-300">{stats.stdDev.toFixed(3)}</td>
                              <td className="px-3 py-2 text-slate-300">{stats.min.toFixed(3)}</td>
                              <td className="px-3 py-2 text-slate-300">{stats.max.toFixed(3)}</td>
                              <td className="px-3 py-2 text-slate-300">{stats.q1.toFixed(3)}</td>
                              <td className="px-3 py-2 text-slate-300">{stats.q3.toFixed(3)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Distribution Histograms */}
                  {numericColumns.length > 0 && (
                    <div className="bg-slate-950/40 border border-slate-800 rounded-lg p-4 space-y-4">
                      <div className="px-2 pb-2 border-b border-slate-800">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Distribution Plots</span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {numericColumns.slice(0, 4).map(col => {
                          const histData = getHistogramData(col);
                          return (
                            <div key={col} className="space-y-2">
                              <span className="text-[10px] font-mono text-slate-400">{col}</span>
                              <div className="h-32">
                                <ResponsiveContainer width="100%" height="100%">
                                  <BarChart data={histData} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                                    <XAxis dataKey="bin" stroke="#64748b" fontSize={8} tickFormatter={(v) => v.split('.')[0]} />
                                    <YAxis stroke="#64748b" fontSize={8} />
                                    <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155", fontSize: 10 }} />
                                    <Bar dataKey="count" fill="#14b8a6" radius={[2, 2, 0, 0]} />
                                  </BarChart>
                                </ResponsiveContainer>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Correlation Heatmap */}
                  {correlationMatrix && (
                    <div className="bg-slate-950/40 border border-slate-800 rounded-lg p-4 space-y-4">
                      <div className="px-2 pb-2 border-b border-slate-800">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Correlation Matrix</span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="font-mono text-[10px] text-slate-500">
                              <th className="px-2 py-1"></th>
                              {numericColumns.map(col => (
                                <th key={col} className="px-2 py-1 text-teal-400">{col.substring(0, 8)}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {numericColumns.map(rowCol => (
                              <tr key={rowCol} className="font-mono">
                                <td className="px-2 py-1 text-teal-400">{rowCol.substring(0, 8)}</td>
                                {numericColumns.map(colCol => {
                                  const corr = correlationMatrix[rowCol][colCol];
                                  const bgColor = corr > 0.5 ? 'rgba(20, 184, 166, 0.3)' : corr < -0.5 ? 'rgba(239, 68, 68, 0.3)' : 'rgba(100, 116, 139, 0.1)';
                                  const textColor = Math.abs(corr) > 0.5 ? '#14b8a6' : '#64748b';
                                  return (
                                    <td key={colCol} className="px-2 py-1 text-center" style={{ backgroundColor: bgColor, color: textColor }}>
                                      {corr.toFixed(2)}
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

                  {/* Outlier Detection */}
                  {outliers.length > 0 && (
                    <div className="bg-slate-950/40 border border-slate-800 rounded-lg overflow-hidden">
                      <div className="px-4 py-2 border-b border-slate-800 bg-slate-950 flex items-center justify-between">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Outlier Detection (Z {'>'} 3)</span>
                        <span className="text-[10px] font-mono text-rose-400">{outliers.length} outliers</span>
                      </div>
                      <div className="overflow-x-auto max-h-48 overflow-y-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-950/60 sticky top-0">
                            <tr className="font-mono text-[10px] text-slate-500">
                              <th className="px-3 py-2">Row</th>
                              <th className="px-3 py-2">Column</th>
                              <th className="px-3 py-2">Value</th>
                              <th className="px-3 py-2">Mean</th>
                              <th className="px-3 py-2">Z-Score</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800/50">
                            {outliers.slice(0, 20).map((outlier, idx) => (
                              <tr key={idx} className="hover:bg-slate-950/30">
                                <td className="px-3 py-2 text-slate-300">{outlier.rowIndex + 1}</td>
                                <td className="px-3 py-2 font-mono text-teal-400">{outlier.column}</td>
                                <td className="px-3 py-2 text-slate-300">{outlier.value.toFixed(3)}</td>
                                <td className="px-3 py-2 text-slate-400">{outlier.mean.toFixed(3)}</td>
                                <td className="px-3 py-2 font-mono text-rose-400">{outlier.zScore.toFixed(2)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Chart Switch Notice */}
                  {chartSwitchNotice && (
                    <div className="bg-amber-950/30 border border-amber-500/30 text-amber-400 text-xs p-3 rounded-lg">
                      {chartSwitchNotice}
                    </div>
                  )}

                  {/* AI Structured Analysis */}
                  {aiResult?.structured && (
                    <div className="bg-gradient-to-r from-teal-500/10 to-emerald-500/10 border border-teal-500/20 rounded-lg p-4 space-y-3">
                      <div className="flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-teal-400" />
                        <span className="text-[10px] font-bold text-teal-400 uppercase tracking-wider">Statistical Analysis</span>
                      </div>
                      <AIResponseRenderer
                        response={aiResult.structured}
                        onFollowUp={(q) => window.dispatchEvent(new CustomEvent('helix-prefill', { detail: { question: q } }))}
                      />
                      {aiResult.citations && <CitationStrip citations={aiResult.citations} />}
                    </div>
                  )}
                  {aiInterpretation && !aiResult && (
                    <div className="bg-gradient-to-r from-teal-500/10 to-emerald-500/10 border border-teal-500/20 rounded-lg p-4 space-y-2">
                      <div className="flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-teal-400" />
                        <span className="text-[10px] font-bold text-teal-400 uppercase tracking-wider">AI Interpretation</span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">{aiInterpretation}</p>
                    </div>
                  )}
                </div>
              )}

              {/* AI Draft Section */}
              <div id="ai-draft-card" className="pt-5 border-t border-slate-800/80 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h4 className="text-xs font-bold text-slate-200 flex items-center gap-1.5 uppercase tracking-wider font-sans">
                      <Sparkles className="w-3.5 h-3.5 text-teal-400 animate-pulse" />
                      AI Results & Statistical Discussions
                    </h4>
                    <p className="text-[10px] text-slate-500">
                      Auto-synthesizes correlation matrices, scatter spreads, confidence bands, and mathematical parameters using Gemini.
                    </p>
                  </div>
                  <button
                    onClick={handleDraftAIResults}
                    disabled={loadingDraft}
                    className="px-3 py-1.5 bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-slate-950 font-bold text-[10.5px] rounded-lg flex items-center gap-1.5 cursor-pointer transition-all disabled:opacity-50 font-mono"
                  >
                    {loadingDraft ? "COMPILING..." : "DRAFT SECTION"}
                    <Sparkles className="w-3 h-3" />
                  </button>
                </div>

                {draftWriteup && (
                  <div className="p-4 bg-slate-950 border border-slate-850 rounded-lg text-slate-300 text-xs leading-relaxed whitespace-pre-line font-sans animate-fade-in relative">
                    <span className="text-[8.5px] uppercase font-bold text-teal-400 font-mono tracking-widest block mb-1.5 border-b border-slate-850 pb-1">
                      MANUSCRIPT RESULTS & DISCUSSION
                    </span>
                    {draftWriteup}
                  </div>
                )}

                {draftError && (
                  <div className="p-3 bg-red-900/10 border border-red-500/20 text-red-400 text-[10px] rounded-lg font-mono">
                    ⚠️ Error: {draftError}
                  </div>
                )}
              </div>

            </div>
          ) : (
            <div className="p-8 text-center bg-slate-900/10 border-2 border-dashed border-slate-800 rounded-xl flex flex-col justify-center items-center h-full min-h-[350px]">
              <Database className="w-8 h-8 text-slate-700 mb-2 animate-bounce" />
              <span className="text-slate-400 text-xs font-semibold">Spreadsheet Plotter Dormant</span>
              <p className="text-slate-500 text-[11px] max-w-sm mt-1">
                Upload a structured comma-separated spreadsheet or trigger our pre-populated kinetics datasets on the left to activate visual rendering.
              </p>
            </div>
          )}

        </div>

      </div>

    </div>
  );
}
