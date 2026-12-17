import { Bot, CheckCircle2, KeyRound, Loader2, Save, Server, ShieldCheck, Sparkles, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { PageHeader, SectionCard } from "../components/ui/Card";
import { ErrorState, LoadingBlock } from "../components/ui/Skeleton";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useApi } from "../hooks/useApi";
import { apiError, healthApi, settingsApi } from "../services/api";
import type { Thresholds } from "../types";
import { titleCase } from "../utils/format";

export function SettingsPage() {
  const { user, hasRole } = useAuth();
  const { push } = useToast();
  const settings = useApi(() => settingsApi.get(), []);
  const health = useApi(() => healthApi.get(), []);
  const [form, setForm] = useState<Thresholds | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (settings.data) setForm(settings.data.thresholds);
  }, [settings.data]);

  const editable = hasRole("admin");
  const set = (key: keyof Thresholds, value: number) => setForm((current) => (current ? { ...current, [key]: value } : current));

  const save = async () => {
    if (!form) return;
    setSaving(true);
    try {
      await settingsApi.update(form);
      push("Thresholds updated and audit-logged", "success");
      void settings.reload();
    } catch (error) {
      push(apiError(error), "error");
    } finally {
      setSaving(false);
    }
  };

  const ollama = settings.data?.ai.ollama;
  const rag = health.data?.ollama?.rag;

  return (
    <div>
      <PageHeader
        eyebrow="Configuration"
        title="Settings"
        subtitle="Risk bands, alert thresholds, model paths and AI service status. Changes are restricted to administrators and recorded in the audit log."
        actions={editable && form ? (
          <>
            <button type="button" className="btn-ghost" onClick={() => settings.data && setForm(settings.data.thresholds)}>Reset</button>
            <button type="button" className="btn-primary" onClick={save} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save thresholds
            </button>
          </>
        ) : undefined}
      />

      {settings.error && <div className="mb-5"><ErrorState message={settings.error} onRetry={settings.reload} /></div>}
      {settings.loading && <div className="glass"><LoadingBlock /></div>}

      {settings.data && form && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          <SectionCard title="Risk and alert thresholds" subtitle={editable ? "Editable by administrators" : "Read-only for your role"} className="xl:col-span-2" delay={0.02}>
            <div className="grid gap-4 sm:grid-cols-2">
              {([
                ["risk_low_max", "Low risk maximum", "Scores up to this value are low risk"],
                ["risk_medium_max", "Medium risk maximum", "Scores above this value are high risk"],
                ["alert_high_risk_threshold", "High-risk alert threshold", "Raise an alert at or above this score"],
                ["alert_critical_risk_threshold", "Critical alert threshold", "Raise a critical alert at or above this score"],
                ["prediction_threshold", "Decision threshold", "Probability above which a customer is flagged as churn"],
              ] as const).map(([key, label, hint]) => (
                <div key={key}>
                  <label className="label" htmlFor={key}>{label}</label>
                  <input
                    id={key}
                    type="number"
                    min={key === "prediction_threshold" ? 0 : 0}
                    max={key === "prediction_threshold" ? 1 : 100}
                    step={key === "prediction_threshold" ? 0.01 : 1}
                    className="input"
                    value={form[key]}
                    disabled={!editable}
                    onChange={(event) => set(key, Number(event.target.value))}
                  />
                  <p className="mt-1 text-[10px] text-slate-600">{hint}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 text-[11px] text-slate-400">
              Current bands: low 0–{form.risk_low_max}, medium {form.risk_low_max + 1}–{form.risk_medium_max}, high {form.risk_medium_max + 1}–100. Alerts fire at {form.alert_high_risk_threshold} and critical at {form.alert_critical_risk_threshold}.
            </div>
            {!editable && <p className="mt-2 text-[10px] text-amber-300">Sign in as an administrator to change these values.</p>}
          </SectionCard>

          <div className="space-y-5">
            <SectionCard title="AI services" delay={0.05}>
              <div className="space-y-3 text-xs text-slate-400">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5"><Bot className="h-3.5 w-3.5" /> Ollama</span>
                  <span className={ollama?.available ? "text-emerald-300" : "text-amber-300"}>{ollama?.available ? "online" : "offline"}</span>
                </div>
                <div className="flex items-center justify-between"><span>Model</span><span className="font-mono text-slate-200">{ollama?.model ?? "—"}</span></div>
                <div className="flex items-center justify-between"><span>Model pulled</span><span className={ollama?.model_present ? "text-emerald-300" : "text-amber-300"}>{ollama?.model_present ? "yes" : "no"}</span></div>
                <div className="flex items-center justify-between"><span>RAG backend</span><span className="text-slate-200">{rag?.backend ?? "—"}</span></div>
                <div className="flex items-center justify-between"><span>RAG chunks</span><span className="text-slate-200">{rag?.documents ?? 0}</span></div>
                <div className="flex items-center justify-between"><span>Base URL</span><span className="truncate font-mono text-[10px] text-slate-500">{ollama?.base_url ?? "—"}</span></div>
                {!ollama?.available && (
                  <p className="rounded-lg border border-amber-400/20 bg-amber-400/[0.05] p-2 text-[10px] leading-relaxed text-amber-200">
                    Ollama is offline, so chat answers use the deterministic grounded fallback. Pull the model with <code className="text-amber-100">ollama pull {ollama?.model ?? "qwen2.5:7b"}</code>.
                  </p>
                )}
              </div>
            </SectionCard>

            <SectionCard title="Security" delay={0.08}>
              <div className="space-y-2 text-xs text-slate-400">
                <p className="flex items-center gap-2"><KeyRound className="h-3.5 w-3.5 text-aqua-300" /> JWT bearer authentication</p>
                <p className="flex items-center gap-2"><ShieldCheck className="h-3.5 w-3.5 text-aqua-300" /> Role-based access: admin, analyst, viewer</p>
                <p className="flex items-center gap-2"><CheckCircle2 className="h-3.5 w-3.5 text-aqua-300" /> Write actions audit-logged with IP</p>
                <p className="flex items-center gap-2"><CheckCircle2 className="h-3.5 w-3.5 text-aqua-300" /> Passwords hashed (PBKDF2-SHA256)</p>
                <p className="mt-2 text-[10px] text-slate-600">Your role: {titleCase(user?.role ?? "viewer")}. Demo deployments use synthetic data only.</p>
              </div>
            </SectionCard>
          </div>

          <SectionCard title="Runtime" subtitle="Paths and environment" className="xl:col-span-2" delay={0.1}>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                ["Application", settings.data.app],
                ["Environment", settings.data.environment],
                ["Model artifact", settings.data.model.path],
                ["Model metadata", settings.data.model.metadata_path],
                ["Database", health.data?.database ?? "unknown"],
                ["Model health", health.data?.model ?? "unknown"],
              ].map(([label, value]) => (
                <div key={String(label)} className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                  <p className="text-[10px] uppercase tracking-[0.14em] text-slate-500">{label}</p>
                  <p className="mt-1 break-all font-mono text-[11px] text-slate-300">{String(value)}</p>
                </div>
              ))}
            </div>
          </SectionCard>

          <SectionCard title="Operational notes" delay={0.12}>
            <ul className="space-y-2 text-xs leading-relaxed text-slate-400">
              <li className="flex items-start gap-2"><Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-aqua-300" /> Threshold changes do not retrain the model.</li>
              <li className="flex items-start gap-2"><TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" /> Demo credentials are documented in the README and must not be used in production.</li>
              <li className="flex items-start gap-2"><Server className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" /> Set environment variables in .env; never commit secrets.</li>
              <li className="flex items-start gap-2"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" /> All recommendations require human approval.</li>
            </ul>
          </SectionCard>
        </div>
      )}
    </div>
  );
}
