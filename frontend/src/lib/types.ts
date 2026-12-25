export type EvidenceClassification =
  | "DIRECT_SUPPORT"
  | "PARTIAL_SUPPORT";

export type IntentionType =
  | "support"
  | "verify"
  | "topic"
  | "question";

export interface User {
  id: string;
  email: string;
  full_name: string;
  institution?: string | null;
  has_institutional_access: boolean;
  default_citation_style: "apa7" | "ieee" | "mla" | "chicago" | "harvard";
  preferred_theme: "light" | "dark" | "system";
  has_gemini_key?: boolean;
  gemini_key_hint?: string | null;
  gemini_onboarding_done?: boolean;
  created_at: string;
}

export interface ProviderStatus {
  id: string;
  name: string;
  base_url: string;
  description: string;
  requires_api_key: boolean;
  configured: boolean;
  operational: boolean;
  supports_full_text_discovery: boolean;
  rate_limit_rpm: number;
  notes: string;
}

export interface ProvidersResponse {
  providers: ProviderStatus[];
  google_scholar: { supported: boolean; reason: string };
  llm: {
    configured: boolean;
    provider: string | null;
    model: string | null;
    mode_label: string;
  };
  pdf_processing: {
    pymupdf: boolean;
    grobid_configured: boolean;
    ocr_fallback_enabled: boolean;
  };
}

export interface HighlightRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  nx0: number;
  ny0: number;
  nx1: number;
  ny1: number;
  page: number;
  page_width: number;
  page_height: number;
}

export interface EvidenceItem {
  verification_id: string;
  claim_id: string;
  claim_text: string;
  passage_id: string;
  exact_text: string;
  surrounding_context?: string | null;
  section_heading?: string | null;
  page_number?: number | null;
  source_type: "pdf_full_text" | "abstract";
  coordinates: HighlightRect[];
  coordinates_verified: boolean;
  extraction_method: string;
  classification: EvidenceClassification;
  relationship_type?: string | null;
  study_type?: string | null;
  confidence: number;
  explanation: string;
  limitations?: string | null;
  verification_status: string;
  verification_method: string;
  model_name?: string | null;
}

export interface CitationEntry {
  parenthetical: string;
  narrative: string;
  reference_entry: string;
  doi_url?: string | null;
  warnings: string[];
}

export interface PaperAuthor {
  full_name: string;
  family_name?: string | null;
  given_name?: string | null;
  is_corporate: boolean;
}

export interface PaperResult {
  paper_id: string;
  rank: number;
  title: string;
  authors: PaperAuthor[];
  publication_year?: number | null;
  publication_date?: string | null;
  journal?: string | null;
  publisher?: string | null;
  volume?: string | null;
  issue?: string | null;
  pages?: string | null;
  publication_type: string;
  doi?: string | null;
  doi_url?: string | null;
  citation_count?: number | null;
  abstract?: string | null;
  is_open_access: boolean;
  access_status: string;
  oa_license?: string | null;
  source_url?: string | null;
  pdf_url?: string | null;
  relevance_score: number;
  evidence_strength: EvidenceClassification;
  verification_status: string;
  source_providers: string[];
  matched_queries: string[];
  metadata_warnings: string[];
  evidence: EvidenceItem[];
  citations: Record<string, CitationEntry>;
  pdf: {
    download_status: string;
    page_count?: number | null;
    is_scanned: boolean;
    ocr_applied: boolean;
    extraction_engine?: string | null;
    has_original_pdf: boolean;
    has_annotated_pdf: boolean;
    annotation_count: number;
    applied_annotation_count: number;
    error_message?: string | null;
  };
}

export interface ResearchQueryDetail {
  id: string;
  title: string;
  project_id?: string | null;
  intention: IntentionType;
  raw_input: string;
  uploaded_filename?: string | null;
  status: "pending" | "running" | "completed" | "failed";
  progress_percent: number;
  progress_stage: string;
  progress_log: Array<{
    timestamp: string;
    stage: string;
    percent: number;
    detail?: string | null;
  }>;
  provider_statuses: Record<
    string,
    {
      name: string;
      ok: boolean;
      returned: number;
      total_found: number;
      rate_limited: boolean;
      error?: string | null;
    }
  >;
  analysis_summary: {
    classification_counts?: Record<string, number>;
    pdfs_analyzed?: number;
    abstract_only_count?: number;
    filtered_out_count?: number;
    summary_note?: string;
    supporting_found?: number;
  };
  verification_method: string;
  total_raw_results: number;
  total_deduplicated: number;
  total_verified_pdfs: number;
  error_message?: string | null;
  created_at: string;
  completed_at?: string | null;
  configuration?: {
    date_mode: string;
    date_from?: string | null;
    date_to?: string | null;
    database_mode: string;
    selected_databases: string[];
    access_filter: string;
    institutional_access: string;
    output_preferences: string[];
    citation_styles: string[];
  };
  claims: Array<{
    id: string;
    text: string;
    concepts: string[];
    entities: string[];
    search_queries: string[];
    ambiguities: string[];
  }>;
  results: PaperResult[];
}

export interface ResearchQuerySummary {
  id: string;
  title: string;
  project_id?: string | null;
  intention: IntentionType;
  status: string;
  progress_percent: number;
  total_deduplicated: number;
  total_verified_pdfs: number;
  verification_method: string;
  created_at: string;
  completed_at?: string | null;
}

export interface ProjectSummary {
  id: string;
  title: string;
  description?: string | null;
  query_count: number;
  paper_count: number;
  note_count: number;
  created_at: string;
  updated_at: string;
}
