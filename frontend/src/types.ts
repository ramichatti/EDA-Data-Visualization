export type SemanticType =
  | "numeric"
  | "categorical"
  | "boolean"
  | "datetime"
  | "text"
  | "identifier"
  | "constant"
  | "empty";

export type Severity = "high" | "medium" | "low";

export interface DatasetInfo {
  id: string;
  name: string;
  rows: number;
  columns: number;
  source: {
    kind?: string;
    kind_label?: string;
    filename?: string;
    size?: number | null;
    encoding?: string;
    delimiter?: string;
    sheet?: string;
    table?: string;
    bad_lines?: number;
    [k: string]: unknown;
  };
  created_at: number;
  has_ai_explanation: boolean;
}

export interface NumericStats {
  mean: number | null;
  std: number | null;
  min: number | null;
  max: number | null;
  sum: number | null;
  median: number | null;
  q1: number | null;
  q3: number | null;
  p5: number | null;
  p95: number | null;
  iqr: number | null;
  skew: number | null;
  kurtosis: number | null;
  cv: number | null;
  zeros: number;
  negatives: number;
  outliers: number;
  outliers_pct: number;
  outlier_bounds: [number | null, number | null];
  outlier_sample: number[];
  is_integer: boolean;
  histogram:
    | { type: "discrete"; labels: number[]; counts: number[] }
    | { type: "continuous"; edges: number[]; counts: number[]; clipped: number };
  box: { min: number; q1: number; median: number; q3: number; max: number };
}

export interface DatetimeStats {
  min: string;
  max: string;
  span_days: number;
  future: number;
  before_1900: number;
  has_time: boolean;
  timeline: { granularity: string; labels: string[]; counts: number[] };
  weekday: number[];
}

export interface TopValues {
  values: { value: string | number | boolean | null; count: number; pct: number }[];
  others: number;
}

export interface ColumnProfile {
  name: string;
  dtype: string;
  count: number;
  missing: number;
  missing_pct: number;
  empty_strings: number;
  placeholders: number;
  unique: number;
  unique_pct: number;
  memory: number;
  stored_as_text: boolean;
  patterns: Record<string, number>;
  semantic_type: SemanticType;
  semantic_label: string;
  numeric?: NumericStats;
  datetime?: DatetimeStats;
  top?: TopValues;
  text?: { min_length: number; max_length: number; mean_length: number };
  variants?: { normalized: string; variants: string[] }[];
  quality: { completeness: number; validity: number; consistency: number; score: number; issues: number };
}

export interface Issue {
  column: string | null;
  code: string;
  severity: Severity;
  message: string;
  recommendation: string;
  count: number;
  pct: number;
}

export interface Insight {
  level: "warning" | "info" | "tip" | "success";
  title: string;
  detail: string;
  column: string | null;
}

export interface CorrPair {
  a: string;
  b: string;
  pearson: number;
  spearman: number;
  strength: string;
  direction: string;
}

export interface Profile {
  dataset: DatasetInfo;
  summary: string;
  elapsed_ms: number;
  overview: {
    rows: number;
    columns: number;
    cells: number;
    missing_cells: number;
    missing_pct: number;
    duplicate_rows: number;
    duplicate_pct: number;
    empty_rows: number;
    memory: number;
    memory_human: string;
    type_counts: Record<string, number>;
    type_labels: Record<string, string>;
  };
  quality: {
    score: number;
    grade: string;
    label: string;
    dimensions: { completeness: number; uniqueness: number; validity: number; consistency: number };
    issues: Issue[];
    issue_counts: Record<Severity, number>;
  };
  columns: ColumnProfile[];
  correlations: {
    numeric_columns: string[];
    pearson: (number | null)[][] | null;
    spearman: (number | null)[][] | null;
    pairs: CorrPair[];
    categorical: {
      columns: string[];
      matrix: (number | null)[][];
      pairs: { a: string; b: string; cramers_v: number; strength: string }[];
    } | null;
  };
  missing_matrix: { columns: string[]; row_index?: number[]; rows: number[][] };
  insights: Insight[];
}

export interface Health {
  status: string;
  version: string;
  ai_configured: boolean;
  ai_model: string;
  formats: string[];
  kinds: Record<string, string>;
  databases: Record<string, { label: string; port: number | null }>;
  max_upload_mb: number;
}

export interface SqlResult {
  columns?: string[];
  rows?: unknown[][];
  row_count?: number;
  truncated?: boolean;
  elapsed_ms?: number;
  error?: string;
}

export interface ToolCall {
  id: string;
  query: string;
  purpose: string;
  result?: SqlResult;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  tools?: ToolCall[];
  error?: string;
  pending?: boolean;
}

export type PageId =
  | "home"
  | "overview"
  | "data"
  | "columns"
  | "quality"
  | "correlations"
  | "visualize"
  | "assistant"
  | "guide";
