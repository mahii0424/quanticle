export type Tier = 'private' | 'personal' | 'pod' | 'professional';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  tier: Tier;
  gap_searches_this_month: number;
  gap_reset_date: string;
  storage_used_mb: number;
}

export interface Project {
  id: string;
  user_id: string;
  title: string;
  description: string;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface ExperimentLog {
  id: string;
  project_id: string;
  user_id: string;
  date: string;
  hypothesis: string;
  methodology: string;
  result: string;
  conclusion: string;
  tags: string[];
}

export interface Paper {
  id: string;
  user_id: string;
  project_id: string;
  title: string;
  authors: string;
  doi: string;
  year: number;
  journal: string;
  abstract: string;
  pdf_path: string;
  summary_json: PaperSummary | null;
}

export interface PaperSummary {
  background: string;
  objectives: string;
  methods: string;
  key_results: string;
  limitations: string;
  conclusions: string;
}

export interface Protocol {
  id: string;
  user_id: string;
  type: string;
  inputs: Record<string, unknown>;
  output_markdown: string;
}

export interface SystematicReview {
  id: string;
  user_id: string;
  pico_json: PICOData;
  search_string_pubmed: string;
  search_string_scopus: string;
  screening_counts: Record<string, number>;
  prisma_data: Record<string, unknown>;
}

export interface PICOData {
  population: string;
  intervention: string;
  comparison: string;
  outcome: string;
}

export interface MetaAnalysis {
  id: string;
  user_id: string;
  studies: StudyData[];
  pooled_effect: number;
  heterogeneity_json: HeterogeneityData;
}

export interface StudyData {
  id: string;
  name: string;
  treatment_events: number;
  treatment_total: number;
  control_events: number;
  control_total: number;
}

export interface HeterogeneityData {
  i_squared: number;
  q_stat: number;
  tau_squared: number;
  p_value: number;
}

export interface GapSession {
  id: string;
  user_id: string;
  domain: string;
  gaps_json: ResearchGap[];
}

export interface ResearchGap {
  question: string;
  gap_explanation: string;
  pubmed_search_string: string;
}

export interface WaitlistEntry {
  id: string;
  email: string;
  source?: string;
}

export interface LicenseKey {
  id: string;
  key: string;
  tier: Tier;
  redeemed_by: string | null;
  batch_name: string;
}
