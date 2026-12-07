export type Role = "admin" | "analyst" | "viewer";
export type RiskLevel = "low" | "medium" | "high";
export type Language = "en" | "hi" | "kn";

export interface User {
  id: number;
  email: string;
  full_name: string;
  role: Role;
  is_active: boolean;
  created_at: string;
  last_login_at?: string | null;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: User;
}

export interface Customer {
  id: number;
  customer_ref: string;
  first_name: string;
  last_name: string;
  full_name: string;
  email?: string | null;
  age: number;
  gender: "Male" | "Female";
  geography: "France" | "Germany" | "Spain";
  credit_score: number;
  tenure: number;
  balance: number;
  num_products: number;
  has_credit_card: boolean;
  is_active_member: boolean;
  estimated_salary: number;
  created_at: string;
  churn_probability?: number | null;
  risk_score?: number | null;
  risk_level?: RiskLevel | null;
  last_predicted_at?: string | null;
}

export interface Transaction {
  id: number;
  amount: number;
  transaction_type: string;
  channel: string;
  description?: string | null;
  occurred_at: string;
}

export interface Prediction {
  id: number;
  customer_id: number | null;
  churn_probability: number;
  prediction: number;
  risk_score: number;
  risk_level: RiskLevel;
  top_factors?: ShapFactor[] | null;
  explanation?: string | null;
  created_at: string;
}

export interface Recommendation {
  id: number;
  headline: string;
  rationale: string;
  priority: string;
  actions?: string[] | null;
  status: string;
  created_at: string;
}

export interface CustomerDetail extends Customer {
  transactions: Transaction[];
  prediction_history: Prediction[];
  recommendations: Recommendation[];
}

export interface ShapFactor {
  feature: string;
  label: string;
  value: string | number | boolean;
  contribution: number;
  direction: "increases" | "decreases";
}

export interface PredictionResult {
  prediction_id: number | null;
  customer_id: number | null;
  customer_ref?: string | null;
  churn_probability: number;
  risk_score: number;
  risk_level: RiskLevel;
  prediction: number;
  prediction_label: string;
  thresholds: { low_max: number; medium_max: number; decision_threshold: number };
  top_factors: ShapFactor[];
  protective_factors: ShapFactor[];
  explanation: string;
  retention: Recommendation | null;
  model_version: string;
  scored_at: string;
  latency_ms: number;
  persisted: boolean;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  pages: number;
}

export interface Summary {
  total_customers: number;
  active_customers: number;
  predicted_churn_customers: number;
  high_risk_customers: number;
  medium_risk_customers: number;
  low_risk_customers: number;
  avg_churn_probability: number;
  retention_rate: number;
  total_balance_at_risk: number;
  unread_alerts: number;
  as_of: string;
}

export interface TrendPoint {
  period: string;
  churn_rate: number;
  avg_probability: number;
  high_risk: number;
  scored: number;
}

export interface Bucket {
  label: string;
  total: number;
  churned: number;
  churn_rate: number;
  avg_probability: number;
}

export interface Trends {
  monthly: TrendPoint[];
  churn_vs_retained: { churned: number; retained: number; unscored: number };
  by_geography: Bucket[];
  by_age_group: Bucket[];
  by_gender: Bucket[];
  by_balance_band: Bucket[];
  by_tenure: Bucket[];
  risk_distribution: Bucket[];
  avg_probability_by_geography: { label: string; avg_probability: number; customers: number }[];
}

export interface Alert {
  id: number;
  customer_id: number | null;
  customer_ref?: string | null;
  prediction_id: number | null;
  category: string;
  severity: "info" | "warning" | "high" | "critical";
  title: string;
  description: string;
  is_read: boolean;
  acknowledged_by?: string | null;
  created_at: string;
}

export interface SourceRef {
  title: string;
  kind: "document" | "data";
  reference: string;
  snippet?: string | null;
}

export interface ChatResponse {
  session_id: string;
  answer: string;
  mode: "ollama" | "fallback";
  model: string;
  sources: SourceRef[];
  language: string;
  created_at: string;
}

export interface ChatMessage {
  id: number;
  session_id: string;
  role: string;
  content: string;
  language: string;
  sources?: SourceRef[] | null;
  mode?: string | null;
  created_at: string;
}

export interface ModelStatus {
  loaded: boolean;
  version: string | null;
  algorithm: string | null;
  trained_at: string | null;
  metrics: {
    accuracy: number;
    precision: number;
    recall: number;
    f1: number;
    roc_auc: number;
    average_precision: number;
    confusion_matrix: { tn: number; fp: number; fn: number; tp: number };
    decision_threshold: number;
    metrics_at_0_5: { accuracy: number; precision: number; recall: number; f1: number };
    roc_curve: { x: number[]; y: number[] };
    pr_curve: { x: number[]; y: number[] };
    test_size: number;
    positive_rate_test: number;
  } | null;
  feature_importance: { feature: string; importance: number }[] | null;
  feature_count: number;
  dataset: {
    rows_after_clean: number;
    churn_rate: number;
    synthetic: boolean;
    note: string;
    sha256: string;
  } | null;
  decision_threshold: number | null;
  db_active_version?: string | null;
  predictions_last_24h: number;
  avg_latency_ms?: number | null;
  status: "healthy" | "degraded" | "unavailable";
}

export interface Thresholds {
  risk_low_max: number;
  risk_medium_max: number;
  alert_high_risk_threshold: number;
  alert_critical_risk_threshold: number;
  prediction_threshold: number;
}

export interface SettingsPayload {
  thresholds: Thresholds;
  model: { path: string; metadata_path: string };
  ai: {
    ollama: {
      available: boolean;
      model: string;
      model_present: boolean;
      models: string[];
      base_url: string;
      error?: string;
    };
    rag_enabled: boolean;
  };
  environment: string;
  app: string;
  role: Role;
}

export interface AuditLog {
  id: number;
  user_id: number | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, unknown> | null;
  ip_address: string | null;
  created_at: string;
}

export interface AdminStats {
  database: { dialect: string; url_masked: string };
  counts: { users: number; customers: number; predictions: number; alerts: number; unread_alerts: number };
  roles: Record<string, number>;
  active_model: { version: string | null; trained_at: string | null };
  environment: string;
  server_time: string;
}

export interface GlobalShap {
  sample_size: number;
  ranking: { feature: string; mean_abs_shap: number; direction: string }[];
}

export interface VoiceStatus {
  available: boolean;
  engine: string;
  detail: string;
}

export interface TranscribeResult {
  transcript: string | null;
  language: string;
  engine: string;
  available: boolean;
  detail: string;
}
