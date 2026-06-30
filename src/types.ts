/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  tier: "private" | "personal" | "pod" | "professional";
  storage_used_mb: number;
  reading_level?: "high_school" | "undergraduate" | "graduate";
  onboarding_json?: {
    topic: string;
    goal: string;
    roadmap: any[];
    completed_at: string;
  } | null;
  xp?: number;
  level?: number;
  streak_days?: number;
}

export interface Project {
  id: string;
  user_id: string;
  title: string;
  description: string;
  status: "active" | "archived";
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
  extracted_text?: string | null;
  verified_claims?: {
    claim: string;
    verdict: "supported" | "unsupported" | "partial" | "not_found";
    pmid: string | null;
    citation: string | null;
  }[] | null;
  user_notes?: string | null;
  notes_updated_at?: string | null;
  summary_json?: {
    background: string;
    objectives: string;
    methods: string;
    key_results: string;
    limitations: string;
    conclusions: string;
  } | null;
}

export interface Manuscript {
  id: string;
  user_id: string;
  project_id?: string;
  title: string;
  content: string;
  citations: Array<{
    pmid: string;
    title: string;
    authors: string;
    year: number;
    url: string;
  }>;
  word_count: number;
  created_at: string;
  updated_at: string;
}

export interface Protocol {
  id: string;
  user_id: string;
  type: string;
  inputs: Record<string, string>;
  output_markdown: string;
}

export interface AutopilotResult {
  inner_loop_summary: string;
  outer_loop_synthesis: string;
  next_experiment: string;
  evidence_gaps: string[];
  readiness_score: number;
}

export interface Hypothesis {
  id: string;
  user_id: string;
  project_id: string;
  hypothesis_text: string;
  confidence_score: number;
  status: 'in_progress' | 'supported' | 'refuted';
  created_at: string;
  updated_at: string;
}

export interface HypothesisEvaluation {
  id: string;
  hypothesis_id: string;
  user_id: string;
  evidence_type: 'log' | 'paper';
  evidence_id: string;
  evidence_title: string;
  verdict: 'supporting' | 'contradicting' | 'neutral';
  confidence: number;
  explanation: string;
  created_at: string;
}
