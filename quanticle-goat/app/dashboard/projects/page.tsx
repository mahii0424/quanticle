'use client';

import { useState, useMemo, useCallback } from 'react';
import {
  Plus, Trash2, Search, FolderOpen, FlaskConical, Calendar, Tag,
  ChevronDown, ChevronUp, Edit3, Check, X, FileJson,
  FileSpreadsheet, Printer, BarChart3, TrendingUp, Target,
  Microscope, BookOpen, Users, ClipboardList, Filter,
  Play, Pause, CheckCircle2, Hash,
  ArrowRight, Beaker, Activity, Zap, ListFilter, Timer,
  LineChart as LineChartIcon, Lightbulb
} from 'lucide-react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, BarChart, Bar
} from 'recharts';
import Papa from 'papaparse';

type ProjectStatus = 'active' | 'paused' | 'completed';
type ExperimentStatus = 'completed' | 'in-progress' | 'planned';
type SortKey = 'date' | 'title' | 'status';
type SortDir = 'asc' | 'desc';
type ExpSortKey = 'date' | 'title';
type TabId = 'projects' | 'timeline' | 'stats';

interface ExperimentLog {
  id: string;
  date: string;
  title: string;
  hypothesis: string;
  methodology: string;
  materials: string;
  procedure: string;
  results: string;
  conclusion: string;
  tags: string[];
  notes: string;
  status: ExperimentStatus;
}

interface Project {
  id: string;
  title: string;
  description: string;
  startDate: string;
  status: ProjectStatus;
  experiments: ExperimentLog[];
  createdAt: number;
}

interface ProjectTemplate {
  id: string;
  name: string;
  description: string;
  icon: typeof FlaskConical;
  color: string;
  bgColor: string;
  borderColor: string;
  experiments: Omit<ExperimentLog, 'id'>[];
}

const STATUS_CONFIG: Record<ProjectStatus, { label: string; color: string; bg: string; border: string; icon: typeof Play }> = {
  active: { label: 'Active', color: 'text-emerald-400', bg: 'bg-emerald-500/15', border: 'border-emerald-500/30', icon: Play },
  paused: { label: 'Paused', color: 'text-amber-400', bg: 'bg-amber-500/15', border: 'border-amber-500/30', icon: Pause },
  completed: { label: 'Completed', color: 'text-cyan-400', bg: 'bg-cyan-500/15', border: 'border-cyan-500/30', icon: CheckCircle2 },
};

const EXP_STATUS_CONFIG: Record<ExperimentStatus, { label: string; color: string; bg: string; dot: string }> = {
  completed: { label: 'Completed', color: 'text-emerald-400', bg: 'bg-emerald-500/15', dot: 'bg-emerald-400' },
  'in-progress': { label: 'In Progress', color: 'text-amber-400', bg: 'bg-amber-500/15', dot: 'bg-amber-400' },
  planned: { label: 'Planned', color: 'text-zinc-400', bg: 'bg-zinc-500/15', dot: 'bg-zinc-400' },
};

const TAG_COLORS = [
  'bg-emerald-500/15 text-emerald-400 border-emerald-500/20',
  'bg-cyan-500/15 text-cyan-400 border-cyan-500/20',
  'bg-violet-500/15 text-violet-400 border-violet-500/20',
  'bg-amber-500/15 text-amber-400 border-amber-500/20',
  'bg-rose-500/15 text-rose-400 border-rose-500/20',
  'bg-teal-500/15 text-teal-400 border-teal-500/20',
  'bg-indigo-500/15 text-indigo-400 border-indigo-500/20',
  'bg-pink-500/15 text-pink-400 border-pink-500/20',
];

const CHART_COLORS = ['#10b981', '#06b6d4', '#8b5cf6', '#f59e0b', '#ef4444', '#ec4899', '#14b8a6', '#6366f1'];

const TEMPLATES: ProjectTemplate[] = [
  {
    id: 'clinical-trial',
    name: 'Clinical Trial',
    description: 'Structured template for clinical research with patient cohorts and outcome measures.',
    icon: Users,
    color: 'text-emerald-400',
    bgColor: 'bg-emerald-500/5',
    borderColor: 'border-emerald-500/20',
    experiments: [
      { date: '', title: 'Patient Screening & Enrollment', hypothesis: '', methodology: 'Screening based on inclusion/exclusion criteria', materials: 'Consent forms, medical records', procedure: 'Initial screening, eligibility assessment, informed consent', results: '', conclusion: '', tags: ['screening', 'enrollment'], notes: '', status: 'planned' },
      { date: '', title: 'Baseline Assessment', hypothesis: '', methodology: 'Standardized clinical assessment protocols', materials: 'Assessment tools, lab equipment', procedure: 'Baseline measurements, lab work, imaging', results: '', conclusion: '', tags: ['baseline', 'assessment'], notes: '', status: 'planned' },
      { date: '', title: 'Intervention Phase', hypothesis: '', methodology: 'Randomized controlled trial design', materials: 'Treatment protocol, monitoring equipment', procedure: 'Administer treatment, monitor adverse events', results: '', conclusion: '', tags: ['intervention', 'treatment'], notes: '', status: 'planned' },
      { date: '', title: 'Follow-up & Outcome Analysis', hypothesis: '', methodology: 'Pre-specified outcome measures at defined intervals', materials: 'Follow-up protocols, statistical software', procedure: 'Follow-up assessments, data collection, analysis', results: '', conclusion: '', tags: ['follow-up', 'analysis'], notes: '', status: 'planned' },
    ],
  },
  {
    id: 'lab-study',
    name: 'Lab Study',
    description: 'Wet-lab experiment template with controls, replicates, and data collection.',
    icon: Microscope,
    color: 'text-cyan-400',
    bgColor: 'bg-cyan-500/5',
    borderColor: 'border-cyan-500/20',
    experiments: [
      { date: '', title: 'Pilot Experiment', hypothesis: '', methodology: 'Small-scale pilot to validate protocol', materials: 'Reagents, samples, equipment', procedure: 'Run pilot with positive/negative controls', results: '', conclusion: '', tags: ['pilot', 'validation'], notes: '', status: 'planned' },
      { date: '', title: 'Main Experiment - Batch 1', hypothesis: '', methodology: 'Full-scale experiment with biological replicates', materials: 'Reagents, samples, equipment', procedure: 'Execute protocol, collect data points', results: '', conclusion: '', tags: ['experiment', 'batch-1'], notes: '', status: 'planned' },
      { date: '', title: 'Main Experiment - Batch 2', hypothesis: '', methodology: 'Replication of Batch 1 with adjusted parameters', materials: 'Reagents, samples, equipment', procedure: 'Execute protocol with modifications', results: '', conclusion: '', tags: ['experiment', 'batch-2'], notes: '', status: 'planned' },
      { date: '', title: 'Data Analysis & Interpretation', hypothesis: '', methodology: 'Statistical analysis of all replicates', materials: 'Statistical software, visualization tools', procedure: 'Compile data, run statistical tests, generate figures', results: '', conclusion: '', tags: ['analysis', 'statistics'], notes: '', status: 'planned' },
    ],
  },
  {
    id: 'literature-review',
    name: 'Literature Review',
    description: 'Systematic literature analysis with search strategy and synthesis.',
    icon: BookOpen,
    color: 'text-violet-400',
    bgColor: 'bg-violet-500/5',
    borderColor: 'border-violet-500/20',
    experiments: [
      { date: '', title: 'Search Strategy Definition', hypothesis: '', methodology: 'Define databases, keywords, and inclusion criteria', materials: 'Database access, reference manager', procedure: 'Develop search strings, define criteria', results: '', conclusion: '', tags: ['search', 'methodology'], notes: '', status: 'planned' },
      { date: '', title: 'Initial Screening', hypothesis: '', methodology: 'Title and abstract screening against criteria', materials: 'Reference manager, screening rubric', procedure: 'Screen identified studies, remove duplicates', results: '', conclusion: '', tags: ['screening', 'selection'], notes: '', status: 'planned' },
      { date: '', title: 'Full-Text Review & Extraction', hypothesis: '', methodology: 'Detailed review and data extraction', materials: 'Extraction forms, full-text access', procedure: 'Read full texts, extract data points', results: '', conclusion: '', tags: ['extraction', 'analysis'], notes: '', status: 'planned' },
      { date: '', title: 'Synthesis & Writing', hypothesis: '', methodology: 'Narrative/meta-analytic synthesis', materials: 'Writing tools, visualization software', procedure: 'Synthesize findings, write report', results: '', conclusion: '', tags: ['synthesis', 'writing'], notes: '', status: 'planned' },
    ],
  },
  {
    id: 'survey-study',
    name: 'Survey Study',
    description: 'Survey-based research with instrument design, distribution, and analysis.',
    icon: ClipboardList,
    color: 'text-amber-400',
    bgColor: 'bg-amber-500/5',
    borderColor: 'border-amber-500/20',
    experiments: [
      { date: '', title: 'Instrument Design', hypothesis: '', methodology: 'Design survey instrument with validated scales', materials: 'Survey platform, scale references', procedure: 'Draft questions, pilot test, revise', results: '', conclusion: '', tags: ['design', 'instrument'], notes: '', status: 'planned' },
      { date: '', title: 'Pilot Testing', hypothesis: '', methodology: 'Small-scale pilot with target population subset', materials: 'Survey instrument, participant pool', procedure: 'Administer pilot, collect feedback, analyze responses', results: '', conclusion: '', tags: ['pilot', 'testing'], notes: '', status: 'planned' },
      { date: '', title: 'Full Distribution', hypothesis: '', methodology: 'Large-scale survey distribution', materials: 'Survey platform, recruitment materials', procedure: 'Distribute survey, monitor response rate', results: '', conclusion: '', tags: ['distribution', 'collection'], notes: '', status: 'planned' },
      { date: '', title: 'Analysis & Reporting', hypothesis: '', methodology: 'Descriptive and inferential statistics', materials: 'Statistical software, reporting tools', procedure: 'Clean data, run analyses, generate report', results: '', conclusion: '', tags: ['analysis', 'reporting'], notes: '', status: 'planned' },
    ],
  },
];

function getTagColor(tag: string): string {
  let hash = 0;
  for (let i = 0; i < tag.length; i++) hash = ((hash << 5) - hash) + tag.charCodeAt(i);
  return TAG_COLORS[Math.abs(hash) % TAG_COLORS.length];
}

function StatCard({ label, value, icon: Icon, accent }: { label: string; value: string | number; icon: typeof FlaskConical; accent: string }) {
  return (
    <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-5 hover:border-zinc-700 transition-colors">
      <div className="flex items-center gap-3 mb-3">
        <div className={`p-2 rounded-lg ${accent}`}>
          <Icon size={18} />
        </div>
        <span className="text-xs font-medium text-zinc-500 uppercase tracking-wider">{label}</span>
      </div>
      <p className="text-2xl font-bold text-white">{value}</p>
    </div>
  );
}

const EMPTY_EXPERIMENT: Omit<ExperimentLog, 'id'> = {
  date: '2026-06-22',
  title: '',
  hypothesis: '',
  methodology: '',
  materials: '',
  procedure: '',
  results: '',
  conclusion: '',
  tags: [],
  notes: '',
  status: 'in-progress' as ExperimentStatus,
};

const NOW = 1750550400000;

const INITIAL_PROJECTS: Project[] = [
  {
    id: '1',
    title: 'CRISPR Efficiency Study',
    description: 'Comparing CRISPR-Cas9 efficiency across different cell lines with varying guide RNA concentrations.',
    startDate: '2026-01-15',
    status: 'active',
    createdAt: NOW - 86400000 * 30,
    experiments: [
      { id: '1', date: '2026-03-10', title: 'Guide RNA Concentration Test', hypothesis: 'Higher guide RNA concentration increases editing efficiency', methodology: 'Flow cytometry analysis of GFP+ cells', materials: 'CRISPR-Cas9 plasmids, HEK293 cells, FACS reagents', procedure: 'Transfect cells with varying gRNA concentrations, analyze after 48h', results: '2.3x increase in editing at 100nM vs 50nM', conclusion: 'Guide RNA concentration positively correlates with efficiency up to 100nM', tags: ['CRISPR', 'optimization', 'flow-cytometry'], notes: 'Need to verify with replicates', status: 'completed' },
      { id: '2', date: '2026-04-22', title: 'Off-Target Analysis', hypothesis: 'Higher gRNA concentration increases off-target effects', methodology: 'Whole-genome sequencing of edited clones', materials: 'NGS library prep kit, sequencing reagents', procedure: 'Isolate single-cell clones, perform WGS, analyze off-target sites', results: '', conclusion: '', tags: ['CRISPR', 'off-target', 'sequencing'], notes: 'Samples sent for sequencing', status: 'in-progress' },
      { id: '3', date: '2026-06-15', title: 'Cell Line Comparison', hypothesis: 'Editing efficiency varies across cell lines', methodology: 'Compare editing in HEK293, HeLa, and iPSC lines', materials: 'Cell lines, transfection reagents, analysis kits', procedure: 'Transfect all three lines with optimized protocol', results: '', conclusion: '', tags: ['cell-lines', 'comparison'], notes: '', status: 'planned' },
    ],
  },
  {
    id: '2',
    title: 'Nanoparticle Drug Delivery',
    description: 'Developing lipid nanoparticle formulations for targeted mRNA delivery to tumor microenvironments.',
    startDate: '2026-02-01',
    status: 'active',
    createdAt: NOW - 86400000 * 20,
    experiments: [
      { id: '4', date: '2026-05-01', title: 'LNP Formulation Screen', hypothesis: 'Ionizable lipid structure affects encapsulation efficiency', methodology: 'Microfluidic mixing with varying lipid compositions', materials: 'Lipids, mRNA cargo, microfluidic device', procedure: 'Screen 20 formulations, measure size and encapsulation', results: '3 formulations showed >90% encapsulation efficiency', conclusion: 'Lipid tail length of C14 optimal for this mRNA cargo', tags: ['nanoparticle', 'formulation', 'mRNA'], notes: 'Top 3 formulations selected for in vivo testing', status: 'completed' },
      { id: '5', date: '2026-06-01', title: 'Stability Study', hypothesis: 'Lyophilized LNPs maintain stability at 4C for 6 months', methodology: 'Accelerated stability testing per ICH guidelines', materials: 'Lyophilizer, DLS instrument, TEM', procedure: 'Store at various conditions, test monthly', results: '', conclusion: '', tags: ['stability', 'formulation'], notes: 'Month 1 and 2 data collected', status: 'in-progress' },
    ],
  },
  {
    id: '3',
    title: 'Microbiome-Gut-Brain Axis',
    description: 'Investigating the relationship between gut microbiome composition and neurological outcomes.',
    startDate: '2025-09-01',
    status: 'completed',
    createdAt: NOW - 86400000 * 90,
    experiments: [
      { id: '6', date: '2025-10-15', title: '16S rRNA Sequencing', hypothesis: 'Specific bacterial taxa correlate with behavioral scores', methodology: '16S rRNA amplicon sequencing of fecal samples', materials: 'DNA extraction kit, PCR reagents, sequencing primers', procedure: 'Extract DNA, amplify 16S, sequence on MiSeq', results: 'Identified 5 taxa significantly correlated with anxiety scores', conclusion: 'Bacteroides and Lactobacillus species show strongest correlation', tags: ['microbiome', 'sequencing', '16S'], notes: '', status: 'completed' },
    ],
  },
];

export default function ProjectsPage() {
  const [projects, setProjects] = useState<Project[]>(INITIAL_PROJECTS);

  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(projects[0]?.id || null);
  const [activeTab, setActiveTab] = useState<TabId>('projects');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<ProjectStatus | 'all'>('all');
  const [sortKey, setSortKey] = useState<SortKey>('date');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [expSortKey, setExpSortKey] = useState<ExpSortKey>('date');
  const [expSortDir, setExpSortDir] = useState<SortDir>('desc');
  const [showNewProject, setShowNewProject] = useState(false);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [expandedExperimentId, setExpandedExperimentId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [dateRangeStart, setDateRangeStart] = useState('');
  const [dateRangeEnd, setDateRangeEnd] = useState('');
  const [showExpForm, setShowExpForm] = useState(false);
  const [editingExpId, setEditingExpId] = useState<string | null>(null);
  const [showTemplates, setShowTemplates] = useState(false);
  const [timelineExpandedId, setTimelineExpandedId] = useState<string | null>(null);

  const [newProject, setNewProject] = useState({ title: '', description: '', startDate: '2026-06-22', status: 'active' as ProjectStatus });
  const [editProject, setEditProject] = useState({ title: '', description: '', startDate: '', status: 'active' as ProjectStatus });
  const [newExperiment, setNewExperiment] = useState<Omit<ExperimentLog, 'id'>>({ ...EMPTY_EXPERIMENT });
  const [editExperiment, setEditExperiment] = useState<Omit<ExperimentLog, 'id'>>({ ...EMPTY_EXPERIMENT });
  const [newExpTags, setNewExpTags] = useState('');
  const [editExpTags, setEditExpTags] = useState('');

  const selectedProject = useMemo(() => projects.find(p => p.id === selectedProjectId) || null, [projects, selectedProjectId]);

  const statusCounts = useMemo(() => {
    const counts: Record<ProjectStatus, number> = { active: 0, paused: 0, completed: 0 };
    projects.forEach(p => { counts[p.status as ProjectStatus] = (counts[p.status as ProjectStatus] || 0) + 1; });
    return counts;
  }, [projects]);

  const filteredProjects = useMemo(() => {
    let result = projects;
    if (statusFilter !== 'all') result = result.filter(p => p.status === statusFilter);
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(p => p.title.toLowerCase().includes(q) || p.description.toLowerCase().includes(q));
    }
    return [...result].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'title') cmp = a.title.localeCompare(b.title);
      else if (sortKey === 'status') {
        const order: Record<string, number> = { active: 0, paused: 1, completed: 2 };
        cmp = (order[a.status] ?? 0) - (order[b.status] ?? 0);
      } else cmp = (a.startDate || '').localeCompare(b.startDate || '');
      return sortDir === 'desc' ? -cmp : cmp;
    });
  }, [projects, statusFilter, searchQuery, sortKey, sortDir]);

  const filteredExperiments = useMemo(() => {
    if (!selectedProject) return [];
    let result = selectedProject.experiments;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(exp =>
        Object.values(exp).some(v =>
          Array.isArray(v) ? v.some(t => t.toLowerCase().includes(q)) : String(v).toLowerCase().includes(q)
        )
      );
    }
    if (tagFilter) result = result.filter(exp => exp.tags.includes(tagFilter));
    if (dateRangeStart) result = result.filter(exp => exp.date >= dateRangeStart);
    if (dateRangeEnd) result = result.filter(exp => exp.date <= dateRangeEnd);
    return [...result].sort((a, b) => {
      const cmp = expSortKey === 'title' ? a.title.localeCompare(b.title) : (a.date || '').localeCompare(b.date || '');
      return expSortDir === 'desc' ? -cmp : cmp;
    });
  }, [selectedProject, searchQuery, tagFilter, dateRangeStart, dateRangeEnd, expSortKey, expSortDir]);

  const allTags = useMemo(() => {
    if (!selectedProject) return [];
    const map: Record<string, number> = {};
    selectedProject.experiments.forEach(exp => exp.tags.forEach(t => { map[t] = (map[t] || 0) + 1; }));
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [selectedProject]);

  const projectStats = useMemo(() => {
    if (!selectedProject) return null;
    const exps = selectedProject.experiments;
    const total = exps.length;
    const completed = exps.filter(e => e.status === 'completed').length;
    const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;
    const withConclusion = exps.filter(e => e.conclusion && e.conclusion.trim().length > 0).length;
    const conclusionRate = total > 0 ? Math.round((withConclusion / total) * 100) : 0;

    const monthMap: Record<string, number> = {};
    exps.forEach(e => {
      if (e.date) {
        const month = e.date.slice(0, 7);
        monthMap[month] = (monthMap[month] || 0) + 1;
      }
    });
    const monthlyData = Object.entries(monthMap)
      .map(([month, count]) => ({ month, count }))
      .sort((a, b) => a.month.localeCompare(b.month));

    const sortedByDate = [...exps].filter(e => e.date).sort((a, b) => a.date.localeCompare(b.date));
    const lastExpDate = sortedByDate.length > 0 ? sortedByDate[sortedByDate.length - 1].date : null;
    let daysSinceLast = '';
    if (lastExpDate) {
      const diff = Math.floor((NOW - new Date(lastExpDate).getTime()) / 86400000);
      daysSinceLast = diff === 0 ? 'Today' : diff === 1 ? '1 day ago' : `${diff} days ago`;
    }

    const tagCounts: Record<string, number> = {};
    exps.forEach(e => e.tags.forEach(t => { tagCounts[t] = (tagCounts[t] || 0) + 1; }));
    const topTags = Object.entries(tagCounts).sort((a, b) => b[1] - a[1]).slice(0, 8);

    return { total, completed, completionRate, withConclusion, conclusionRate, monthlyData, daysSinceLast, topTags };
  }, [selectedProject]);

  const allExperimentsTimeline = useMemo(() => {
    if (!selectedProject) return [];
    return [...selectedProject.experiments]
      .filter(e => e.date)
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [selectedProject]);

  const addProject = useCallback(() => {
    if (!newProject.title.trim()) return;
    const proj: Project = {
      ...newProject,
      id: crypto.randomUUID?.() || Date.now().toString(),
      experiments: [],
      createdAt: Date.now(),
    };
    setProjects(prev => [...prev, proj]);
    setNewProject({ title: '', description: '', startDate: new Date().toISOString().split('T')[0], status: 'active' });
    setShowNewProject(false);
    setSelectedProjectId(proj.id);
  }, [newProject]);

  const createFromTemplate = useCallback((template: ProjectTemplate) => {
    const proj: Project = {
      id: crypto.randomUUID?.() || Date.now().toString(),
      title: `${template.name} - New`,
      description: template.description,
      startDate: new Date().toISOString().split('T')[0],
      status: 'active',
      createdAt: Date.now(),
      experiments: template.experiments.map((exp, i) => ({
        ...exp,
        id: crypto.randomUUID?.() || `${Date.now()}-${i}`,
      })),
    };
    setProjects(prev => [...prev, proj]);
    setSelectedProjectId(proj.id);
    setShowTemplates(false);
  }, []);

  const updateProject = useCallback(() => {
    if (!editingProjectId) return;
    setProjects(prev => prev.map(p => p.id === editingProjectId ? { ...p, ...editProject } : p));
    setEditingProjectId(null);
  }, [editingProjectId, editProject]);

  const deleteProject = useCallback((id: string) => {
    setProjects(prev => prev.filter(p => p.id !== id));
    setDeleteConfirmId(null);
    if (selectedProjectId === id) {
      const remaining = projects.filter(p => p.id !== id);
      setSelectedProjectId(remaining[0]?.id || null);
    }
  }, [projects, selectedProjectId]);

  const startEditProject = useCallback((project: Project) => {
    setEditingProjectId(project.id);
    setEditProject({ title: project.title, description: project.description, startDate: project.startDate, status: project.status as ProjectStatus });
  }, []);

  const addExperiment = useCallback(() => {
    if (!selectedProjectId || !newExperiment.title.trim()) return;
    const exp: ExperimentLog = {
      ...newExperiment,
      id: crypto.randomUUID?.() || Date.now().toString(),
      tags: newExpTags.split(',').map(t => t.trim()).filter(Boolean),
    };
    setProjects(prev => prev.map(p => p.id === selectedProjectId ? { ...p, experiments: [...p.experiments, exp] } : p));
    setNewExperiment({ ...EMPTY_EXPERIMENT });
    setNewExpTags('');
    setShowExpForm(false);
  }, [selectedProjectId, newExperiment, newExpTags]);

  const startEditExperiment = useCallback((exp: ExperimentLog) => {
    setEditingExpId(exp.id);
    setEditExperiment({ date: exp.date, title: exp.title, hypothesis: exp.hypothesis, methodology: exp.methodology, materials: exp.materials, procedure: exp.procedure, results: exp.results, conclusion: exp.conclusion, tags: exp.tags, notes: exp.notes, status: exp.status });
    setEditExpTags(exp.tags.join(', '));
  }, []);

  const updateExperiment = useCallback(() => {
    if (!selectedProjectId || !editingExpId) return;
    setProjects(prev => prev.map(p => {
      if (p.id !== selectedProjectId) return p;
      return {
        ...p,
        experiments: p.experiments.map(e => e.id === editingExpId ? {
          ...editExperiment,
          id: editingExpId,
          tags: editExpTags.split(',').map(t => t.trim()).filter(Boolean),
        } : e),
      };
    }));
    setEditingExpId(null);
  }, [selectedProjectId, editingExpId, editExperiment, editExpTags]);

  const deleteExperiment = useCallback((expId: string) => {
    if (!selectedProjectId) return;
    setProjects(prev => prev.map(p => p.id === selectedProjectId ? { ...p, experiments: p.experiments.filter(e => e.id !== expId) } : p));
    if (expandedExperimentId === expId) setExpandedExperimentId(null);
  }, [selectedProjectId, expandedExperimentId]);

  const exportProjectJSON = useCallback(() => {
    if (!selectedProject) return;
    const data = JSON.stringify(selectedProject, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedProject.title.replace(/\s+/g, '_').toLowerCase()}_project.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [selectedProject]);

  const exportExperimentsCSV = useCallback(() => {
    if (!selectedProject || selectedProject.experiments.length === 0) return;
    const rows = selectedProject.experiments.map(exp => ({
      Date: exp.date,
      Title: exp.title,
      Hypothesis: exp.hypothesis,
      Methodology: exp.methodology,
      Materials: exp.materials,
      Procedure: exp.procedure,
      Results: exp.results,
      Conclusion: exp.conclusion,
      Tags: exp.tags.join('; '),
      Notes: exp.notes,
      Status: exp.status,
    }));
    const csv = Papa.unparse(rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedProject.title.replace(/\s+/g, '_').toLowerCase()}_experiments.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [selectedProject]);

  const handlePrint = useCallback(() => {
    window.print();
  }, []);

  const cycleSort = useCallback((key: SortKey) => {
    if (sortKey === key) setSortDir(prev => prev === 'asc' ? 'desc' : 'asc');
    else { setSortKey(key); setSortDir('desc'); }
  }, [sortKey]);

  const tabs: { id: TabId; label: string; icon: typeof FolderOpen }[] = [
    { id: 'projects', label: 'Projects', icon: FolderOpen },
    { id: 'timeline', label: 'Timeline', icon: Activity },
    { id: 'stats', label: 'Statistics', icon: BarChart3 },
  ];

  const inputClass = 'w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-xl text-white text-sm placeholder:text-zinc-600 focus:outline-none focus:border-emerald-500/50 transition-colors';
  const inputClassSm = 'w-full px-3 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white text-sm placeholder:text-zinc-600 focus:outline-none focus:border-emerald-500/50 transition-colors';
  const selectClass = 'w-full px-3 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white text-sm focus:outline-none focus:border-emerald-500/50 transition-colors appearance-none';

  return (
    <div className="max-w-6xl">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white mb-2">Projects</h1>
          <p className="text-zinc-400">Manage research projects, experiments, and analytics.</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setShowTemplates(!showTemplates)} className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-semibold rounded-xl transition-colors flex items-center gap-2 text-sm border border-zinc-700">
            <Zap size={16} /> Templates
          </button>
          <button onClick={() => setShowNewProject(!showNewProject)} className="px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-zinc-950 font-semibold rounded-xl transition-colors flex items-center gap-2 text-sm">
            <Plus size={16} /> New Project
          </button>
        </div>
      </div>

      {showTemplates && (
        <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-6 mb-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-white">Project Templates</h3>
            <button onClick={() => setShowTemplates(false)} className="text-zinc-500 hover:text-zinc-300 transition-colors"><X size={18} /></button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {TEMPLATES.map(template => (
              <button
                key={template.id}
                onClick={() => createFromTemplate(template)}
                className={`${template.bgColor} border ${template.borderColor} rounded-xl p-5 text-left hover:scale-[1.01] transition-all group`}
              >
                <div className="flex items-center gap-3 mb-2">
                  <template.icon size={20} className={template.color} />
                  <h4 className="text-sm font-semibold text-white group-hover:text-emerald-400 transition-colors">{template.name}</h4>
                </div>
                <p className="text-xs text-zinc-400 mb-3">{template.description}</p>
                <div className="flex items-center gap-1 text-[10px] text-zinc-500">
                  <FlaskConical size={10} />
                  <span>{template.experiments.length} pre-built experiments</span>
                  <ArrowRight size={10} className="ml-auto group-hover:translate-x-1 transition-transform" />
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {showNewProject && (
        <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-6 mb-6">
          <h3 className="text-lg font-semibold text-white mb-4">New Project</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
            <input type="text" placeholder="Project title" value={newProject.title} onChange={e => setNewProject({ ...newProject, title: e.target.value })} className={inputClass} />
            <div className="grid grid-cols-2 gap-3">
              <input type="date" value={newProject.startDate} onChange={e => setNewProject({ ...newProject, startDate: e.target.value })} className={inputClassSm} />
              <select value={newProject.status} onChange={e => setNewProject({ ...newProject, status: e.target.value as ProjectStatus })} className={selectClass}>
                <option value="active">Active</option>
                <option value="paused">Paused</option>
                <option value="completed">Completed</option>
              </select>
            </div>
            <textarea placeholder="Description" value={newProject.description} onChange={e => setNewProject({ ...newProject, description: e.target.value })} rows={2} className={`${inputClass} col-span-2 resize-none`} />
          </div>
          <div className="flex gap-2">
            <button onClick={addProject} className="px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-zinc-950 font-semibold rounded-lg text-sm transition-colors">Create</button>
            <button onClick={() => setShowNewProject(false)} className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg text-sm transition-colors">Cancel</button>
          </div>
        </div>
      )}

      <div className="flex items-center gap-1 mb-6 bg-zinc-900/50 border border-zinc-800 rounded-xl p-1 w-fit">
        {tabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
              activeTab === tab.id ? 'bg-emerald-500/15 text-emerald-400' : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50'
            }`}
          >
            <tab.icon size={16} />
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'projects' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-4">
            <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-4">
              <div className="relative mb-3">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                <input type="text" placeholder="Search projects..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="w-full pl-9 pr-3 py-2 bg-zinc-800/80 border border-zinc-700/50 rounded-lg text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-emerald-500/50 transition-colors" />
              </div>
              <div className="flex flex-wrap gap-1.5 mb-3">
                <button onClick={() => setStatusFilter('all')} className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${statusFilter === 'all' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-zinc-800/80 text-zinc-400 hover:text-zinc-200'}`}>
                  All <span className="ml-1 opacity-60">{projects.length}</span>
                </button>
                {(Object.entries(STATUS_CONFIG) as [ProjectStatus, typeof STATUS_CONFIG.active][]).map(([key, config]) => (
                  <button key={key} onClick={() => setStatusFilter(key)} className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${statusFilter === key ? `${config.bg} ${config.color}` : 'bg-zinc-800/80 text-zinc-400 hover:text-zinc-200'}`}>
                    {config.label} <span className="ml-1 opacity-60">{statusCounts[key]}</span>
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <Filter size={12} className="text-zinc-500" />
                {(['date', 'title', 'status'] as SortKey[]).map(key => (
                  <button key={key} onClick={() => cycleSort(key)} className={`flex items-center gap-1 px-2 py-1 rounded text-[10px] font-medium transition-colors uppercase tracking-wider ${sortKey === key ? 'bg-emerald-500/15 text-emerald-400' : 'text-zinc-500 hover:text-zinc-300'}`}>
                    {key}
                    {sortKey === key && (sortDir === 'desc' ? <ChevronDown size={8} /> : <ChevronUp size={8} />)}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              {filteredProjects.map(project => {
                const cfg = STATUS_CONFIG[project.status as ProjectStatus];
                const StatusIcon = cfg.icon;
                return (
                  <div
                    key={project.id}
                    onClick={() => setSelectedProjectId(project.id)}
                    className={`p-4 rounded-xl border cursor-pointer transition-all duration-200 group ${
                      selectedProjectId === project.id ? 'bg-emerald-500/5 border-emerald-500/30 ring-1 ring-emerald-500/10' : 'bg-zinc-900/50 border-zinc-800 hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider ${cfg.bg} ${cfg.color}`}>
                            <StatusIcon size={8} />
                            {cfg.label}
                          </span>
                        </div>
                        <h3 className="text-sm font-semibold text-white truncate group-hover:text-emerald-400 transition-colors">{project.title}</h3>
                        <p className="text-xs text-zinc-500 mt-1 truncate">{project.description}</p>
                        <div className="flex items-center gap-3 mt-2 text-[10px] text-zinc-600">
                          <span className="flex items-center gap-1"><FlaskConical size={10} />{project.experiments.length} experiments</span>
                          {project.startDate && <span className="flex items-center gap-1"><Calendar size={10} />{project.startDate}</span>}
                        </div>
                      </div>
                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
                        <button onClick={(e) => { e.stopPropagation(); startEditProject(project); }} className="p-1.5 rounded-lg text-zinc-500 hover:text-cyan-400 hover:bg-cyan-500/10 transition-colors">
                          <Edit3 size={12} />
                        </button>
                        <button onClick={(e) => { e.stopPropagation(); setDeleteConfirmId(project.id); }} className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors">
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>

                    {editingProjectId === project.id && (
                      <div className="mt-3 pt-3 border-t border-zinc-800 space-y-2" onClick={e => e.stopPropagation()}>
                        <input type="text" value={editProject.title} onChange={e => setEditProject({ ...editProject, title: e.target.value })} className={inputClassSm} />
                        <textarea value={editProject.description} onChange={e => setEditProject({ ...editProject, description: e.target.value })} rows={2} className={`${inputClassSm} resize-none`} />
                        <div className="grid grid-cols-2 gap-2">
                          <input type="date" value={editProject.startDate} onChange={e => setEditProject({ ...editProject, startDate: e.target.value })} className={inputClassSm} />
                          <select value={editProject.status} onChange={e => setEditProject({ ...editProject, status: e.target.value as ProjectStatus })} className={selectClass}>
                            <option value="active">Active</option>
                            <option value="paused">Paused</option>
                            <option value="completed">Completed</option>
                          </select>
                        </div>
                        <div className="flex gap-2">
                          <button onClick={updateProject} className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-zinc-950 font-semibold rounded-lg text-xs transition-colors flex items-center gap-1"><Check size={12} /> Save</button>
                          <button onClick={() => setEditingProjectId(null)} className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg text-xs transition-colors">Cancel</button>
                        </div>
                      </div>
                    )}

                    {deleteConfirmId === project.id && (
                      <div className="mt-3 pt-3 border-t border-rose-500/20" onClick={e => e.stopPropagation()}>
                        <p className="text-xs text-rose-400 mb-2">Delete this project and all its experiments?</p>
                        <div className="flex gap-2">
                          <button onClick={() => deleteProject(project.id)} className="px-3 py-1.5 bg-rose-500/20 hover:bg-rose-500/30 text-rose-400 font-semibold rounded-lg text-xs transition-colors">Delete</button>
                          <button onClick={() => setDeleteConfirmId(null)} className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg text-xs transition-colors">Cancel</button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
              {filteredProjects.length === 0 && (
                <div className="text-center py-12">
                  <FolderOpen size={32} className="mx-auto mb-3 text-zinc-700" />
                  <p className="text-sm text-zinc-500">{projects.length === 0 ? 'No projects yet' : 'No projects match your filters'}</p>
                  <p className="text-xs text-zinc-600 mt-1">{projects.length === 0 ? 'Create your first project or start from a template' : 'Try adjusting your search or filter'}</p>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-2">
            {selectedProject ? (
              <div className="space-y-4">
                <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-6">
                  <div className="flex items-start justify-between mb-4">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider ${STATUS_CONFIG[selectedProject.status as ProjectStatus].bg} ${STATUS_CONFIG[selectedProject.status as ProjectStatus].color}`}>
                          {STATUS_CONFIG[selectedProject.status as ProjectStatus].label}
                        </span>
                        <span className="text-xs text-zinc-600">{selectedProject.experiments.length} experiments</span>
                      </div>
                      <h3 className="text-lg font-semibold text-white">{selectedProject.title}</h3>
                      <p className="text-sm text-zinc-400 mt-1">{selectedProject.description}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button onClick={exportProjectJSON} className="p-2 rounded-lg text-zinc-500 hover:text-cyan-400 hover:bg-cyan-500/10 transition-colors" title="Export JSON">
                        <FileJson size={16} />
                      </button>
                      <button onClick={exportExperimentsCSV} disabled={selectedProject.experiments.length === 0} className="p-2 rounded-lg text-zinc-500 hover:text-emerald-400 hover:bg-emerald-500/10 transition-colors disabled:opacity-30" title="Export CSV">
                        <FileSpreadsheet size={16} />
                      </button>
                      <button onClick={handlePrint} className="p-2 rounded-lg text-zinc-500 hover:text-violet-400 hover:bg-violet-500/10 transition-colors" title="Print">
                        <Printer size={16} />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <div className="relative flex-1 min-w-[200px]">
                      <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                      <input type="text" placeholder="Search experiments..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="w-full pl-9 pr-3 py-2 bg-zinc-800/80 border border-zinc-700/50 rounded-lg text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-emerald-500/50 transition-colors" />
                    </div>
                    <select value={expSortKey} onChange={e => setExpSortKey(e.target.value as ExpSortKey)} className={`${selectClass} w-auto`}>
                      <option value="date">Sort by Date</option>
                      <option value="title">Sort by Title</option>
                    </select>
                    <button onClick={() => setExpSortDir(prev => prev === 'asc' ? 'desc' : 'asc')} className="px-3 py-2 bg-zinc-800/80 border border-zinc-700/50 rounded-lg text-zinc-400 hover:text-zinc-200 transition-colors">
                      {expSortDir === 'desc' ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 mt-3">
                    <input type="date" value={dateRangeStart} onChange={e => setDateRangeStart(e.target.value)} className="px-2 py-1.5 bg-zinc-800/80 border border-zinc-700/50 rounded-lg text-xs text-zinc-400 focus:outline-none focus:border-emerald-500/50" placeholder="From" />
                    <span className="text-zinc-600 text-xs">to</span>
                    <input type="date" value={dateRangeEnd} onChange={e => setDateRangeEnd(e.target.value)} className="px-2 py-1.5 bg-zinc-800/80 border border-zinc-700/50 rounded-lg text-xs text-zinc-400 focus:outline-none focus:border-emerald-500/50" placeholder="To" />
                    {(dateRangeStart || dateRangeEnd || tagFilter) && (
                      <button onClick={() => { setDateRangeStart(''); setDateRangeEnd(''); setTagFilter(null); }} className="px-2 py-1.5 text-xs text-rose-400 hover:text-rose-300 transition-colors">
                        Clear filters
                      </button>
                    )}
                  </div>

                  {allTags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-3">
                      <Tag size={12} className="text-zinc-600 mt-0.5" />
                      {allTags.slice(0, 12).map(([tag, count]) => (
                        <button
                          key={tag}
                          onClick={() => setTagFilter(tagFilter === tag ? null : tag)}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium border transition-all ${
                            tagFilter === tag ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' : getTagColor(tag)
                          }`}
                        >
                          {tag}
                          <span className="opacity-50">{count}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {!showExpForm && !editingExpId && (
                  <button onClick={() => setShowExpForm(true)} className="w-full p-4 border border-dashed border-zinc-700 rounded-2xl text-zinc-500 hover:text-emerald-400 hover:border-emerald-500/30 transition-all flex items-center justify-center gap-2 text-sm">
                    <Plus size={16} /> Add Experiment
                  </button>
                )}

                {(showExpForm || editingExpId) && (
                  <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-6">
                    <div className="flex items-center justify-between mb-4">
                      <h4 className="text-sm font-semibold text-white">{editingExpId ? 'Edit Experiment' : 'New Experiment'}</h4>
                      <button onClick={() => { setShowExpForm(false); setEditingExpId(null); }} className="text-zinc-500 hover:text-zinc-300 transition-colors"><X size={16} /></button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1 block">Title</label>
                        <input type="text" placeholder="Experiment title" value={editingExpId ? editExperiment.title : newExperiment.title} onChange={e => editingExpId ? setEditExperiment({ ...editExperiment, title: e.target.value }) : setNewExperiment({ ...newExperiment, title: e.target.value })} className={inputClassSm} />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1 block">Date</label>
                          <input type="date" value={editingExpId ? editExperiment.date : newExperiment.date} onChange={e => editingExpId ? setEditExperiment({ ...editExperiment, date: e.target.value }) : setNewExperiment({ ...newExperiment, date: e.target.value })} className={inputClassSm} />
                        </div>
                        <div>
                          <label className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1 block">Status</label>
                          <select value={editingExpId ? editExperiment.status : newExperiment.status} onChange={e => editingExpId ? setEditExperiment({ ...editExperiment, status: e.target.value as ExperimentStatus }) : setNewExperiment({ ...newExperiment, status: e.target.value as ExperimentStatus })} className={selectClass}>
                            <option value="planned">Planned</option>
                            <option value="in-progress">In Progress</option>
                            <option value="completed">Completed</option>
                          </select>
                        </div>
                      </div>
                      <div className="md:col-span-2">
                        <label className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1 block">Hypothesis</label>
                        <textarea placeholder="What do you expect to find?" value={editingExpId ? editExperiment.hypothesis : newExperiment.hypothesis} onChange={e => editingExpId ? setEditExperiment({ ...editExperiment, hypothesis: e.target.value }) : setNewExperiment({ ...newExperiment, hypothesis: e.target.value })} rows={2} className={`${inputClassSm} resize-none`} />
                      </div>
                      <div>
                        <label className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1 block">Methodology</label>
                        <textarea placeholder="Methods and approach" value={editingExpId ? editExperiment.methodology : newExperiment.methodology} onChange={e => editingExpId ? setEditExperiment({ ...editExperiment, methodology: e.target.value }) : setNewExperiment({ ...newExperiment, methodology: e.target.value })} rows={2} className={`${inputClassSm} resize-none`} />
                      </div>
                      <div>
                        <label className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1 block">Materials</label>
                        <textarea placeholder="Equipment, reagents, samples" value={editingExpId ? editExperiment.materials : newExperiment.materials} onChange={e => editingExpId ? setEditExperiment({ ...editExperiment, materials: e.target.value }) : setNewExperiment({ ...newExperiment, materials: e.target.value })} rows={2} className={`${inputClassSm} resize-none`} />
                      </div>
                      <div className="md:col-span-2">
                        <label className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1 block">Procedure</label>
                        <textarea placeholder="Step-by-step procedure" value={editingExpId ? editExperiment.procedure : newExperiment.procedure} onChange={e => editingExpId ? setEditExperiment({ ...editExperiment, procedure: e.target.value }) : setNewExperiment({ ...newExperiment, procedure: e.target.value })} rows={2} className={`${inputClassSm} resize-none`} />
                      </div>
                      <div>
                        <label className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1 block">Results</label>
                        <textarea placeholder="What did you observe?" value={editingExpId ? editExperiment.results : newExperiment.results} onChange={e => editingExpId ? setEditExperiment({ ...editExperiment, results: e.target.value }) : setNewExperiment({ ...newExperiment, results: e.target.value })} rows={2} className={`${inputClassSm} resize-none`} />
                      </div>
                      <div>
                        <label className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1 block">Conclusion</label>
                        <textarea placeholder="What do the results mean?" value={editingExpId ? editExperiment.conclusion : newExperiment.conclusion} onChange={e => editingExpId ? setEditExperiment({ ...editExperiment, conclusion: e.target.value }) : setNewExperiment({ ...newExperiment, conclusion: e.target.value })} rows={2} className={`${inputClassSm} resize-none`} />
                      </div>
                      <div>
                        <label className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1 block">Tags (comma-separated)</label>
                        <input type="text" placeholder="tag1, tag2, tag3" value={editingExpId ? editExpTags : newExpTags} onChange={e => editingExpId ? setEditExpTags(e.target.value) : setNewExpTags(e.target.value)} className={inputClassSm} />
                      </div>
                      <div>
                        <label className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1 block">Notes</label>
                        <textarea placeholder="Additional notes" value={editingExpId ? editExperiment.notes : newExperiment.notes} onChange={e => editingExpId ? setEditExperiment({ ...editExperiment, notes: e.target.value }) : setNewExperiment({ ...newExperiment, notes: e.target.value })} rows={2} className={`${inputClassSm} resize-none`} />
                      </div>
                    </div>
                    <div className="flex gap-2 mt-4 pt-4 border-t border-zinc-800">
                      {editingExpId ? (
                        <>
                          <button onClick={updateExperiment} className="px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-zinc-950 font-semibold rounded-lg text-sm transition-colors flex items-center gap-1.5"><Check size={14} /> Save Changes</button>
                          <button onClick={() => setEditingExpId(null)} className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg text-sm transition-colors">Cancel</button>
                        </>
                      ) : (
                        <>
                          <button onClick={addExperiment} className="px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-zinc-950 font-semibold rounded-lg text-sm transition-colors flex items-center gap-1.5"><Plus size={14} /> Add Experiment</button>
                          <button onClick={() => setShowExpForm(false)} className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg text-sm transition-colors">Cancel</button>
                        </>
                      )}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  {filteredExperiments.map(exp => {
                    const expCfg = EXP_STATUS_CONFIG[exp.status];
                    return (
                      <div key={exp.id} className={`bg-zinc-900/50 border rounded-xl transition-all ${expandedExperimentId === exp.id ? 'border-zinc-700' : 'border-zinc-800 hover:border-zinc-700'}`}>
                        <div
                          className="p-4 cursor-pointer"
                          onClick={() => setExpandedExperimentId(expandedExperimentId === exp.id ? null : exp.id)}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0 flex-1">
                              <div className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${expCfg.dot}`} />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 mb-1">
                                  <h4 className="text-sm font-semibold text-white truncate">{exp.title || 'Untitled Experiment'}</h4>
                                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${expCfg.bg} ${expCfg.color}`}>{expCfg.label}</span>
                                </div>
                                <div className="flex items-center gap-3 text-xs text-zinc-500">
                                  <span className="flex items-center gap-1 font-mono"><Calendar size={10} />{exp.date}</span>
                                  {exp.methodology && <span className="truncate max-w-[200px]">{exp.methodology}</span>}
                                </div>
                                {exp.tags.length > 0 && (
                                  <div className="flex gap-1 mt-2 flex-wrap">
                                    {exp.tags.map((tag, i) => (
                                      <span key={i} className={`text-[10px] px-1.5 py-0.5 rounded border ${getTagColor(tag)}`}>{tag}</span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-0.5 flex-shrink-0">
                              {editingExpId !== exp.id && (
                                <>
                                  <button onClick={(e) => { e.stopPropagation(); startEditExperiment(exp); }} className="p-1.5 rounded-lg text-zinc-500 hover:text-cyan-400 hover:bg-cyan-500/10 transition-colors"><Edit3 size={12} /></button>
                                  <button onClick={(e) => { e.stopPropagation(); deleteExperiment(exp.id); }} className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"><Trash2 size={12} /></button>
                                </>
                              )}
                              {expandedExperimentId === exp.id ? <ChevronUp size={14} className="text-zinc-500" /> : <ChevronDown size={14} className="text-zinc-500" />}
                            </div>
                          </div>
                        </div>

                        {editingExpId === exp.id && (
                          <div className="border-t border-zinc-800 p-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              <div>
                                <label className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1 block">Title</label>
                                <input type="text" value={editExperiment.title} onChange={e => setEditExperiment({ ...editExperiment, title: e.target.value })} className={inputClassSm} />
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <label className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1 block">Date</label>
                                  <input type="date" value={editExperiment.date} onChange={e => setEditExperiment({ ...editExperiment, date: e.target.value })} className={inputClassSm} />
                                </div>
                                <div>
                                  <label className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1 block">Status</label>
                                  <select value={editExperiment.status} onChange={e => setEditExperiment({ ...editExperiment, status: e.target.value as ExperimentStatus })} className={selectClass}>
                                    <option value="planned">Planned</option>
                                    <option value="in-progress">In Progress</option>
                                    <option value="completed">Completed</option>
                                  </select>
                                </div>
                              </div>
                              <div className="md:col-span-2">
                                <label className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1 block">Hypothesis</label>
                                <textarea value={editExperiment.hypothesis} onChange={e => setEditExperiment({ ...editExperiment, hypothesis: e.target.value })} rows={2} className={`${inputClassSm} resize-none`} />
                              </div>
                              <div>
                                <label className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1 block">Methodology</label>
                                <textarea value={editExperiment.methodology} onChange={e => setEditExperiment({ ...editExperiment, methodology: e.target.value })} rows={2} className={`${inputClassSm} resize-none`} />
                              </div>
                              <div>
                                <label className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1 block">Materials</label>
                                <textarea value={editExperiment.materials} onChange={e => setEditExperiment({ ...editExperiment, materials: e.target.value })} rows={2} className={`${inputClassSm} resize-none`} />
                              </div>
                              <div className="md:col-span-2">
                                <label className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1 block">Procedure</label>
                                <textarea value={editExperiment.procedure} onChange={e => setEditExperiment({ ...editExperiment, procedure: e.target.value })} rows={2} className={`${inputClassSm} resize-none`} />
                              </div>
                              <div>
                                <label className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1 block">Results</label>
                                <textarea value={editExperiment.results} onChange={e => setEditExperiment({ ...editExperiment, results: e.target.value })} rows={2} className={`${inputClassSm} resize-none`} />
                              </div>
                              <div>
                                <label className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1 block">Conclusion</label>
                                <textarea value={editExperiment.conclusion} onChange={e => setEditExperiment({ ...editExperiment, conclusion: e.target.value })} rows={2} className={`${inputClassSm} resize-none`} />
                              </div>
                              <div>
                                <label className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1 block">Tags</label>
                                <input type="text" value={editExpTags} onChange={e => setEditExpTags(e.target.value)} className={inputClassSm} />
                              </div>
                              <div>
                                <label className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1 block">Notes</label>
                                <textarea value={editExperiment.notes} onChange={e => setEditExperiment({ ...editExperiment, notes: e.target.value })} rows={2} className={`${inputClassSm} resize-none`} />
                              </div>
                            </div>
                            <div className="flex gap-2 mt-4">
                              <button onClick={updateExperiment} className="px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-zinc-950 font-semibold rounded-lg text-sm transition-colors flex items-center gap-1.5"><Check size={14} /> Save</button>
                              <button onClick={() => setEditingExpId(null)} className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg text-sm transition-colors">Cancel</button>
                            </div>
                          </div>
                        )}

                        {expandedExperimentId === exp.id && editingExpId !== exp.id && (
                          <div className="border-t border-zinc-800 p-4 space-y-3">
                            {exp.hypothesis && (
                              <div>
                                <h5 className="text-[10px] text-zinc-500 uppercase tracking-wider font-semibold mb-1 flex items-center gap-1"><Target size={10} /> Hypothesis</h5>
                                <p className="text-sm text-zinc-300">{exp.hypothesis}</p>
                              </div>
                            )}
                            {exp.methodology && (
                              <div>
                                <h5 className="text-[10px] text-zinc-500 uppercase tracking-wider font-semibold mb-1 flex items-center gap-1"><Beaker size={10} /> Methodology</h5>
                                <p className="text-sm text-zinc-300">{exp.methodology}</p>
                              </div>
                            )}
                            {exp.materials && (
                              <div>
                                <h5 className="text-[10px] text-zinc-500 uppercase tracking-wider font-semibold mb-1">Materials</h5>
                                <p className="text-sm text-zinc-300">{exp.materials}</p>
                              </div>
                            )}
                            {exp.procedure && (
                              <div>
                                <h5 className="text-[10px] text-zinc-500 uppercase tracking-wider font-semibold mb-1 flex items-center gap-1"><ClipboardList size={10} /> Procedure</h5>
                                <p className="text-sm text-zinc-300">{exp.procedure}</p>
                              </div>
                            )}
                            {exp.results && (
                              <div>
                                <h5 className="text-[10px] text-zinc-500 uppercase tracking-wider font-semibold mb-1 flex items-center gap-1"><TrendingUp size={10} /> Results</h5>
                                <p className="text-sm text-zinc-300">{exp.results}</p>
                              </div>
                            )}
                            {exp.conclusion && (
                              <div>
                                <h5 className="text-[10px] text-zinc-500 uppercase tracking-wider font-semibold mb-1 flex items-center gap-1"><Lightbulb size={10} /> Conclusion</h5>
                                <p className="text-sm text-zinc-300">{exp.conclusion}</p>
                              </div>
                            )}
                            {exp.notes && (
                              <div>
                                <h5 className="text-[10px] text-zinc-500 uppercase tracking-wider font-semibold mb-1">Notes</h5>
                                <p className="text-sm text-zinc-400 italic">{exp.notes}</p>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {filteredExperiments.length === 0 && selectedProject.experiments.length > 0 && (
                    <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-8 text-center">
                      <ListFilter size={32} className="mx-auto mb-2 text-zinc-700" />
                      <p className="text-sm text-zinc-500">No experiments match your filters</p>
                      <button onClick={() => { setSearchQuery(''); setTagFilter(null); setDateRangeStart(''); setDateRangeEnd(''); }} className="text-xs text-emerald-400 hover:text-emerald-300 mt-2 transition-colors">Clear all filters</button>
                    </div>
                  )}

                  {selectedProject.experiments.length === 0 && (
                    <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-12 text-center">
                      <FlaskConical size={40} className="mx-auto mb-3 text-zinc-700" />
                      <p className="text-zinc-500 text-sm mb-1">No experiments yet</p>
                      <p className="text-zinc-600 text-xs mb-4">Add your first experiment to start tracking your research</p>
                      <button onClick={() => setShowExpForm(true)} className="px-4 py-2 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 text-sm font-medium rounded-lg transition-colors flex items-center gap-2 mx-auto">
                        <Plus size={14} /> Add First Experiment
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-16 text-center">
                <FolderOpen size={48} className="mx-auto mb-3 text-zinc-700" />
                <p className="text-zinc-500 mb-2">Select a project to view details</p>
                <p className="text-zinc-600 text-sm">Or create a new project to get started</p>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'timeline' && (
        <div>
          {selectedProject ? (
            <div>
              <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-6 mb-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-semibold text-white">{selectedProject.title}</h2>
                    <p className="text-sm text-zinc-400 mt-1">
                      {allExperimentsTimeline.length} experiment{allExperimentsTimeline.length !== 1 ? 's' : ''} in chronological order
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-zinc-500">
                    <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-emerald-400" /> Completed</span>
                    <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-amber-400" /> In Progress</span>
                    <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-zinc-400" /> Planned</span>
                  </div>
                </div>
              </div>

              {allExperimentsTimeline.length === 0 ? (
                <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-16 text-center">
                  <Activity size={48} className="mx-auto mb-3 text-zinc-700" />
                  <p className="text-zinc-500 mb-2">No experiments with dates</p>
                  <p className="text-zinc-600 text-sm">Add experiments with dates to see the timeline</p>
                </div>
              ) : (
                <div className="relative">
                  <div className="absolute left-[23px] top-0 bottom-0 w-px bg-zinc-800" />
                  <div className="space-y-4">
                    {allExperimentsTimeline.map((exp) => {
                      const expCfg = EXP_STATUS_CONFIG[exp.status];
                      const isExpanded = timelineExpandedId === exp.id;
                      return (
                        <div key={exp.id} className="relative flex gap-4">
                          <div className="relative z-10 flex flex-col items-center flex-shrink-0">
                            <div className={`w-[12px] h-[12px] rounded-full border-2 mt-2 ${
                              exp.status === 'completed' ? 'bg-emerald-400 border-emerald-400/30' :
                              exp.status === 'in-progress' ? 'bg-amber-400 border-amber-400/30' :
                              'bg-zinc-700 border-zinc-600'
                            }`} />
                          </div>
                          <div className="flex-1 pb-4">
                            <div
                              className={`bg-zinc-900/50 border rounded-xl transition-all cursor-pointer ${
                                isExpanded ? 'border-zinc-700' : 'border-zinc-800 hover:border-zinc-700'
                              }`}
                              onClick={() => setTimelineExpandedId(isExpanded ? null : exp.id)}
                            >
                              <div className="p-4">
                                <div className="flex items-start justify-between gap-3">
                                  <div>
                                    <div className="flex items-center gap-2 mb-1">
                                      <span className="text-xs font-mono text-zinc-500">{exp.date}</span>
                                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${expCfg.bg} ${expCfg.color}`}>{expCfg.label}</span>
                                    </div>
                                    <h4 className="text-sm font-semibold text-white">{exp.title || 'Untitled Experiment'}</h4>
                                    {exp.hypothesis && <p className="text-xs text-zinc-400 mt-1 line-clamp-2">{exp.hypothesis}</p>}
                                  </div>
                                  {isExpanded ? <ChevronUp size={16} className="text-zinc-500 flex-shrink-0" /> : <ChevronDown size={16} className="text-zinc-500 flex-shrink-0" />}
                                </div>
                                {exp.tags.length > 0 && (
                                  <div className="flex gap-1 mt-2 flex-wrap">
                                    {exp.tags.map((tag, i) => (
                                      <span key={i} className={`text-[10px] px-1.5 py-0.5 rounded border ${getTagColor(tag)}`}>{tag}</span>
                                    ))}
                                  </div>
                                )}
                              </div>

                              {isExpanded && (
                                <div className="border-t border-zinc-800 p-4 space-y-3">
                                  {exp.methodology && (
                                    <div><h5 className="text-[10px] text-zinc-500 uppercase tracking-wider font-semibold mb-1">Methodology</h5><p className="text-sm text-zinc-300">{exp.methodology}</p></div>
                                  )}
                                  {exp.materials && (
                                    <div><h5 className="text-[10px] text-zinc-500 uppercase tracking-wider font-semibold mb-1">Materials</h5><p className="text-sm text-zinc-300">{exp.materials}</p></div>
                                  )}
                                  {exp.procedure && (
                                    <div><h5 className="text-[10px] text-zinc-500 uppercase tracking-wider font-semibold mb-1">Procedure</h5><p className="text-sm text-zinc-300">{exp.procedure}</p></div>
                                  )}
                                  {exp.results && (
                                    <div><h5 className="text-[10px] text-zinc-500 uppercase tracking-wider font-semibold mb-1">Results</h5><p className="text-sm text-zinc-300">{exp.results}</p></div>
                                  )}
                                  {exp.conclusion && (
                                    <div><h5 className="text-[10px] text-zinc-500 uppercase tracking-wider font-semibold mb-1">Conclusion</h5><p className="text-sm text-zinc-300">{exp.conclusion}</p></div>
                                  )}
                                  {exp.notes && (
                                    <div><h5 className="text-[10px] text-zinc-500 uppercase tracking-wider font-semibold mb-1">Notes</h5><p className="text-sm text-zinc-400 italic">{exp.notes}</p></div>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-16 text-center">
              <Activity size={48} className="mx-auto mb-3 text-zinc-700" />
              <p className="text-zinc-500">Select a project to view its timeline</p>
            </div>
          )}
        </div>
      )}

      {activeTab === 'stats' && (
        <div>
          {selectedProject && projectStats ? (
            <div className="space-y-6">
              <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-semibold text-white">{selectedProject.title}</h2>
                  <div className="flex items-center gap-1.5">
                    <button onClick={exportProjectJSON} className="p-2 rounded-lg text-zinc-500 hover:text-cyan-400 hover:bg-cyan-500/10 transition-colors" title="Export JSON"><FileJson size={16} /></button>
                    <button onClick={exportExperimentsCSV} disabled={selectedProject.experiments.length === 0} className="p-2 rounded-lg text-zinc-500 hover:text-emerald-400 hover:bg-emerald-500/10 transition-colors disabled:opacity-30" title="Export CSV"><FileSpreadsheet size={16} /></button>
                    <button onClick={handlePrint} className="p-2 rounded-lg text-zinc-500 hover:text-violet-400 hover:bg-violet-500/10 transition-colors" title="Print"><Printer size={16} /></button>
                  </div>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                  <StatCard label="Total Experiments" value={projectStats.total} icon={FlaskConical} accent="bg-emerald-500/15 text-emerald-400" />
                  <StatCard label="Completed" value={projectStats.completed} icon={CheckCircle2} accent="bg-cyan-500/15 text-cyan-400" />
                  <StatCard label="Completion Rate" value={`${projectStats.completionRate}%`} icon={Target} accent="bg-violet-500/15 text-violet-400" />
                  <StatCard label="With Conclusion" value={`${projectStats.conclusionRate}%`} icon={TrendingUp} accent="bg-amber-500/15 text-amber-400" />
                  <StatCard label="Last Experiment" value={projectStats.daysSinceLast || 'N/A'} icon={Timer} accent="bg-rose-500/15 text-rose-400" />
                </div>
              </div>

              {selectedProject.experiments.length === 0 ? (
                <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-16 text-center">
                  <BarChart3 size={48} className="mx-auto text-zinc-700 mb-4" />
                  <h3 className="text-lg font-semibold text-zinc-400 mb-2">No data yet</h3>
                  <p className="text-sm text-zinc-600">Add experiments to this project to see statistics and charts.</p>
                </div>
              ) : (
                <>
                  {projectStats.monthlyData.length > 0 && (
                    <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-6">
                      <h3 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider mb-4 flex items-center gap-2">
                        <LineChartIcon size={14} />
                        Experiments Per Month
                      </h3>
                      <ResponsiveContainer width="100%" height={280}>
                        <LineChart data={projectStats.monthlyData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                          <XAxis dataKey="month" stroke="#71717a" fontSize={11} />
                          <YAxis stroke="#71717a" fontSize={11} allowDecimals={false} />
                          <Tooltip
                            contentStyle={{ backgroundColor: '#18181b', border: '1px solid #27272a', borderRadius: '8px', fontSize: '12px' }}
                            labelStyle={{ color: '#a1a1aa' }}
                          />
                          <Line type="monotone" dataKey="count" stroke="#10b981" strokeWidth={2} dot={{ fill: '#10b981', r: 4 }} activeDot={{ r: 6, fill: '#10b981' }} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {projectStats.topTags.length > 0 && (
                      <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-6">
                        <h3 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider mb-4 flex items-center gap-2">
                          <Tag size={14} /> Most Common Tags
                        </h3>
                        <div className="space-y-2">
                          {projectStats.topTags.map(([tag, count], i) => {
                            const maxCount = projectStats.topTags[0][1];
                            const pct = (count / maxCount) * 100;
                            return (
                              <div key={tag} className="flex items-center gap-3">
                                <span className={`text-xs font-medium px-2 py-0.5 rounded border ${getTagColor(tag)} min-w-[80px] text-center`}>{tag}</span>
                                <div className="flex-1 h-2 bg-zinc-800 rounded-full overflow-hidden">
                                  <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }} />
                                </div>
                                <span className="text-xs text-zinc-500 w-6 text-right">{count}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-6">
                      <h3 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider mb-4 flex items-center gap-2">
                        <Hash size={14} /> Status Distribution
                      </h3>
                      {projectStats.total > 0 && (
                        <ResponsiveContainer width="100%" height={200}>
                          <BarChart data={[
                            { name: 'Completed', value: selectedProject.experiments.filter(e => e.status === 'completed').length },
                            { name: 'In Progress', value: selectedProject.experiments.filter(e => e.status === 'in-progress').length },
                            { name: 'Planned', value: selectedProject.experiments.filter(e => e.status === 'planned').length },
                          ]}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                            <XAxis dataKey="name" stroke="#71717a" fontSize={11} />
                            <YAxis stroke="#71717a" fontSize={11} allowDecimals={false} />
                            <Tooltip contentStyle={{ backgroundColor: '#18181b', border: '1px solid #27272a', borderRadius: '8px', fontSize: '12px' }} />
                            <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                              <Cell fill="#10b981" />
                              <Cell fill="#f59e0b" />
                              <Cell fill="#71717a" />
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-16 text-center">
              <BarChart3 size={48} className="mx-auto mb-3 text-zinc-700" />
              <p className="text-zinc-500">Select a project to view statistics</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
