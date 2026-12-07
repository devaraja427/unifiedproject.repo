import axios, { AxiosError } from "axios";
import type {
  AdminStats,
  Alert,
  AuditLog,
  AuthResponse,
  ChatMessage,
  ChatResponse,
  Customer,
  CustomerDetail,
  GlobalShap,
  Language,
  ModelStatus,
  Paginated,
  PredictionResult,
  SettingsPayload,
  Summary,
  Thresholds,
  TranscribeResult,
  Trends,
  User,
  VoiceStatus,
} from "../types";

const TOKEN_KEY = "bankguard.token";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api",
  timeout: 45000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    const status = error.response?.status;
    const url = error.config?.url ?? "";
    if (status === 401 && !url.includes("/auth/login") && !url.includes("/auth/register")) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem("bankguard.user");
      if (!window.location.pathname.startsWith("/login")) {
        window.location.assign("/login?expired=1");
      }
    }
    return Promise.reject(error);
  },
);

export function apiError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const detail = (error.response?.data as { detail?: unknown } | undefined)?.detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail)) return detail.map((d) => String((d as { msg?: string }).msg ?? d)).join("; ");
    if (error.code === "ECONNABORTED") return "The request timed out. Please retry.";
    if (!error.response) return "Cannot reach the BankGuard API. Is the backend running?";
    return `Request failed (${error.response.status}).`;
  }
  return error instanceof Error ? error.message : "Unexpected error";
}

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export const authApi = {
  login: (email: string, password: string) =>
    api.post<AuthResponse>("/auth/login", { email, password }).then((r) => r.data),
  register: (email: string, password: string, full_name: string) =>
    api.post<AuthResponse>("/auth/register", { email, password, full_name }).then((r) => r.data),
  me: () => api.get<User>("/auth/me").then((r) => r.data),
  users: () => api.get<User[]>("/auth/users").then((r) => r.data),
  createUser: (payload: { email: string; password: string; full_name: string; role: string }) =>
    api.post<User>("/auth/users", payload).then((r) => r.data),
  updateRole: (id: number, role: string) =>
    api.patch<User>(`/auth/users/${id}/role`, { role }).then((r) => r.data),
  toggleStatus: (id: number) => api.patch<User>(`/auth/users/${id}/status`).then((r) => r.data),
};

export const analyticsApi = {
  summary: () => api.get<Summary>("/analytics/summary").then((r) => r.data),
  trends: () => api.get<Trends>("/analytics/churn-trends").then((r) => r.data),
  riskDistribution: () =>
    api.get<{ thresholds: { low_max: number; medium_max: number }; distribution: Trends["risk_distribution"]; churn_vs_retained: Trends["churn_vs_retained"] }>("/analytics/risk-distribution").then((r) => r.data),
};

export interface CustomerQuery {
  q?: string;
  page?: number;
  page_size?: number;
  sort_by?: string;
  sort_dir?: "asc" | "desc";
  geography?: string;
  gender?: string;
  risk_level?: string;
  active_only?: boolean;
  min_probability?: number;
}

export const customerApi = {
  list: (params: CustomerQuery) =>
    api.get<Paginated<Customer>>("/customers", { params }).then((r) => r.data),
  detail: (id: number) => api.get<CustomerDetail>(`/customers/${id}`).then((r) => r.data),
  create: (payload: Record<string, unknown>) =>
    api.post<Customer>("/customers", payload).then((r) => r.data),
  exportUrl: (params: CustomerQuery) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") query.set(key, String(value));
    });
    return `/api/customers/export?${query.toString()}`;
  },
  downloadExport: async (params: CustomerQuery) => {
    const response = await api.get("/customers/export", { params, responseType: "blob" });
    const url = URL.createObjectURL(response.data as Blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `bankguard-customers-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
};

export interface PredictionInput {
  customer_id?: number | null;
  features?: {
    credit_score: number;
    geography: string;
    gender: string;
    age: number;
    tenure: number;
    balance: number;
    num_products: number;
    has_credit_card: boolean;
    is_active_member: boolean;
    estimated_salary: number;
  };
  persist?: boolean;
}

export const predictionApi = {
  predict: (payload: PredictionInput) =>
    api.post<PredictionResult>("/predict", payload).then((r) => r.data),
  list: (params: Record<string, unknown> = {}) =>
    api.get<Paginated<{ id: number; customer_id: number | null; churn_probability: number; risk_score: number; risk_level: string; created_at: string }>>("/predictions", { params }).then((r) => r.data),
  stats: () =>
    api
      .get<{ total_predictions: number; predictions_last_24h: number; avg_churn_probability: number; customers_scored: number }>("/predictions/stats/overview")
      .then((r) => r.data),
};

export const alertApi = {
  list: (params: Record<string, unknown> = {}) =>
    api.get<Paginated<Alert>>("/alerts", { params }).then((r) => r.data),
  update: (id: number, is_read: boolean) =>
    api.patch<Alert>(`/alerts/${id}`, { is_read }).then((r) => r.data),
  readAll: () => api.post<{ updated: number }>("/alerts/read-all").then((r) => r.data),
};

export const modelApi = {
  status: () => api.get<ModelStatus>("/models/status").then((r) => r.data),
  versions: () => api.get<Record<string, unknown>[]>("/models/versions").then((r) => r.data),
  guardrailCheck: () => api.post("/models/check").then((r) => r.data),
  globalShap: () => api.get<GlobalShap>("/models/shap-global").then((r) => r.data),
};

export const retentionApi = {
  recommend: (payload: { customer_id?: number; features?: PredictionInput["features"]; churn_probability?: number }) =>
    api.post("/retention/recommend", payload).then((r) => r.data),
  list: (params: Record<string, unknown> = {}) => api.get("/retention/recommendations", { params }).then((r) => r.data),
};

export const chatApi = {
  send: (message: string, language: Language, sessionId?: string | null) =>
    api.post<ChatResponse>("/chat", { message, language, session_id: sessionId }).then((r) => r.data),
  history: (sessionId?: string | null) =>
    api.get<ChatMessage[]>("/chat/history", { params: sessionId ? { session_id: sessionId } : {} }).then((r) => r.data),
  sessions: () => api.get<{ session_id: string; last_message: string; updated_at: string }[]>("/chat/sessions").then((r) => r.data),
};

export const voiceApi = {
  status: () => api.get<VoiceStatus>("/voice/status").then((r) => r.data),
  transcribe: (blob: Blob, language: Language) => {
    const form = new FormData();
    form.append("file", blob, "speech.webm");
    form.append("language", language);
    return api.post<TranscribeResult>("/voice/transcribe", form).then((r) => r.data);
  },
};

export const settingsApi = {
  get: () => api.get<SettingsPayload>("/settings").then((r) => r.data),
  update: (thresholds: Thresholds) => api.put("/settings", thresholds).then((r) => r.data),
  auditLogs: (params: Record<string, unknown> = {}) =>
    api.get<Paginated<AuditLog>>("/audit-logs", { params }).then((r) => r.data),
  adminStats: () => api.get<AdminStats>("/admin/stats").then((r) => r.data),
};

export const healthApi = {
  get: () => api.get("/health").then((r) => r.data),
};
