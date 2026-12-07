import { Activity, CheckCircle2, Database, Loader2, RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { FeatureImportanceChart, PrecisionRecallChart, RocCurveChart } from "../components/charts/Charts";
import { PageHeader, SectionCard } from "../components/ui/Card";
import { KpiCard } from "../components/ui/KpiCard";
import { EmptyState, ErrorState, LoadingBlock } from "../components/ui/Skeleton";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useApi } from "../hooks/useApi";
import { apiError, modelApi, predictionApi, analyticsApi } from "../services/api";
import { dateTime, number, percent } from "../utils/format";

export function ModelMonitoringPage() {
  const { hasRole } = useAuth();
  const { push } = useToast();
  const [checking, setChecking] = useState(false);
  const status = useApi(() => modelApi.status(), []);
  const versions = useApi(() => modelApi.versions(), []);
  const stats = useApi(() => predictionApi.stats(), []);
  const summary = useApi(() => analyticsApi.summary(), []);

  const model = status.data;
  const metrics = model?.metrics;

  const runCheck = async () => {
    setChecking(true);
    try {
      const result = await modelApi.guardrailCheck();
      push(result.status === "healthy" ? "Guardrail check passed" : `Guardrail check: ${result.status}`, result.status === "healthy" ? "success" : "error");
      void status.reload();
    } catch (error) {
      push(apiError(error), "error");
    } finally {
      setChecking(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="MLOps"
        title="Model monitoring"
        subtitle="Honest hold-out metrics from the training run, live prediction volume and guardrail status. No metric on this page is fabricated."
        actions={
          <>
            <button type="button" className="btn-ghost" onClick={() => { void status.reload(); void versions.reload(); void stats.reload(); }}>
              <RefreshCw className={`h-4 w-4 ${status.loading ? "animate-spin" : ""}`} /> Refresh
            </button>
            {hasRole("admin") && (
              <button type="button" className="btn-primary" onClick={runCheck} disabled={checking}>
                {checking ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />} Run guardrail check
              </button>
            )}
          </>
        }
      />

      {status.error && <div className="mb-5"><ErrorState message={status.error} onRetry={status.reload} /></div>}

      <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Model status" value={model?.status ? model.status.toUpperCase() : "—"} icon={model?.status === "healthy" ? CheckCircle2 : ShieldAlert} tone={model?.status === "healthy" ? "emerald" : "rose"} loading={status.loading} hint={model?.algorithm ?? undefined} />
        <KpiCard label="ROC-AUC" value={metrics ? metrics.roc_auc.toFixed(4) : "—"} icon={Activity} tone="electric" loading={status.loading} hint="Hold-out test set" />
        <KpiCard label="Precision / recall" value={metrics ? `${metrics.precision.toFixed(2)} / ${metrics.recall.toFixed(2)}` : "—"} icon={ShieldCheck} tone="aqua" loading={status.loading} hint={metrics ? `At threshold ${metrics.decision_threshold}` : undefined} />
        <KpiCard label="F1 score" value={metrics ? metrics.f1.toFixed(4) : "—"} icon={Activity} tone="violet" loading={status.loading} hint={metrics ? `Accuracy ${metrics.accuracy.toFixed(4)}` : undefined} />
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <SectionCard title="ROC curve" subtitle="True positive vs false positive rate" delay={0.02}>
          {status.loading ? <LoadingBlock /> : metrics ? <RocCurveChart roc={metrics.roc_curve} /> : <EmptyState title="No metrics" description="Train the model to populate metrics." />}
        </SectionCard>
        <SectionCard title="Precision-recall curve" subtitle={`Average precision ${metrics ? metrics.average_precision.toFixed(4) : "—"}`} delay={0.05}>
          {status.loading ? <LoadingBlock /> : metrics ? <PrecisionRecallChart pr={metrics.pr_curve} /> : <EmptyState title="No metrics" />}
        </SectionCard>
        <SectionCard title="Confusion matrix" subtitle={`Test size ${metrics ? number(metrics.test_size) : "—"}`} delay={0.08}>
          {metrics ? (
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: "True negative", value: metrics.confusion_matrix.tn, tone: "border-emerald-400/25 bg-emerald-400/[0.06] text-emerald-200" },
                { label: "False positive", value: metrics.confusion_matrix.fp, tone: "border-amber-400/25 bg-amber-400/[0.06] text-amber-200" },
                { label: "False negative", value: metrics.confusion_matrix.fn, tone: "border-rose-400/25 bg-rose-400/[0.06] text-rose-200" },
                { label: "True positive", value: metrics.confusion_matrix.tp, tone: "border-emerald-400/25 bg-emerald-400/[0.06] text-emerald-200" },
              ].map((cell) => (
                <div key={cell.label} className={`rounded-xl border p-4 ${cell.tone}`}>
                  <p className="text-[10px] uppercase tracking-[0.14em] opacity-80">{cell.label}</p>
                  <p className="mt-1 font-display text-xl font-semibold">{number(cell.value)}</p>
                </div>
              ))}
            </div>
          ) : <EmptyState title="No metrics" />}
          {metrics && (
            <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] text-slate-400">
              <p>At 0.5 threshold: precision {metrics.metrics_at_0_5.precision.toFixed(3)}, recall {metrics.metrics_at_0_5.recall.toFixed(3)}</p>
              <p>Observed churn in test: {percent(metrics.positive_rate_test)}</p>
            </div>
          )}
        </SectionCard>

        <SectionCard title="Feature importance (gain)" className="xl:col-span-2" delay={0.1}>
          {status.loading ? <LoadingBlock /> : model?.feature_importance ? <FeatureImportanceChart data={model.feature_importance} /> : <EmptyState title="No importance data" />}
        </SectionCard>

        <SectionCard title="Live prediction volume" delay={0.12}>
          {stats.loading ? <LoadingBlock /> : stats.data ? (
            <div className="space-y-2">
              {[
                ["Total predictions", number(stats.data.total_predictions)],
                ["Last 24 hours", number(stats.data.predictions_last_24h)],
                ["Customers scored", number(stats.data.customers_scored)],
                ["Avg churn probability", percent(stats.data.avg_churn_probability)],
                ["Portfolio retention", summary.data ? `${summary.data.retention_rate.toFixed(1)}%` : "—"],
                ["Decision threshold", metrics ? String(metrics.decision_threshold) : "—"],
              ].map(([label, value]) => (
                <div key={String(label)} className="flex items-center justify-between rounded-lg border border-white/[0.06] px-3 py-2">
                  <span className="text-xs text-slate-400">{label}</span>
                  <span className="font-mono text-xs text-white">{value}</span>
                </div>
              ))}
            </div>
          ) : <EmptyState title="No prediction stats" />}
        </SectionCard>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-3">
        <SectionCard title="Dataset" subtitle="Synthetic portfolio used for training" delay={0.14}>
          {model?.dataset ? (
            <div className="space-y-2 text-xs text-slate-400">
              <p className="flex items-center gap-2"><Database className="h-4 w-4 text-aqua-300" /> {number(model.dataset.rows_after_clean)} rows after cleaning</p>
              <p>Observed churn rate: <span className="text-slate-200">{percent(model.dataset.churn_rate)}</span></p>
              <p>Synthetic data: <span className="text-slate-200">{model.dataset.synthetic ? "yes" : "no"}</span></p>
              <p className="break-all font-mono text-[10px] text-slate-600">SHA-256 {model.dataset.sha256}</p>
              <p className="leading-relaxed text-[10px] text-slate-600">{model.dataset.note}</p>
            </div>
          ) : <EmptyState title="No dataset metadata" />}
        </SectionCard>

        <SectionCard title="Model card" delay={0.16}>
          {model ? (
            <div className="space-y-2 text-xs text-slate-400">
              <p>Version: <span className="text-slate-200">{model.version}</span></p>
              <p>Algorithm: <span className="text-slate-200">{model.algorithm}</span></p>
              <p>Trained: <span className="text-slate-200">{dateTime(model.trained_at)}</span></p>
              <p>Features: <span className="text-slate-200">{model.feature_count}</span></p>
              <p>Artifact loaded: <span className="text-slate-200">{model.loaded ? "yes" : "no"}</span></p>
              <p>Avg latency: <span className="text-slate-200">{model.avg_latency_ms ? `${model.avg_latency_ms.toFixed(1)} ms` : "—"}</span></p>
              <p className="pt-1 leading-relaxed text-[10px] text-slate-600">Metrics are computed on a stratified hold-out split. The deployed threshold is selected on training folds to avoid test leakage.</p>
            </div>
          ) : <EmptyState title="Model not loaded" />}
        </SectionCard>

        <SectionCard title="Guardrails" delay={0.18}>
          <ul className="space-y-2 text-xs text-slate-400">
            <li className="flex items-start gap-2"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" /> ROC-AUC below 0.70 raises a degradation alert.</li>
            <li className="flex items-start gap-2"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" /> Missing artifacts disable predictions and raise a critical alert.</li>
            <li className="flex items-start gap-2"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" /> Failed prediction requests are logged as alerts.</li>
            <li className="flex items-start gap-2"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" /> Scores are advisory; humans own customer contact.</li>
          </ul>
          <p className="mt-3 text-[10px] text-slate-600">See docs/knowledge/model_governance.md for the full policy.</p>
        </SectionCard>
      </div>

      <SectionCard title="Registered model versions" subtitle="Model registry records" className="mt-5" delay={0.2}>
        {versions.error && <ErrorState message={versions.error} onRetry={versions.reload} />}
        {versions.loading && <LoadingBlock />}
        {versions.data && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse">
              <thead><tr><th className="table-head">Version</th><th className="table-head">Algorithm</th><th className="table-head">ROC-AUC</th><th className="table-head">Trained</th><th className="table-head">Active</th><th className="table-head">Notes</th></tr></thead>
              <tbody>
                {versions.data.map((row, index) => (
                  <tr key={String(row.id ?? index)}>
                    <td className="table-cell font-medium text-slate-100">{String(row.version ?? "—")}</td>
                    <td className="table-cell">{String(row.algorithm ?? "—")}</td>
                    <td className="table-cell">{typeof row.roc_auc === "number" ? row.roc_auc.toFixed(4) : "—"}</td>
                    <td className="table-cell text-xs">{row.trained_at ? dateTime(String(row.trained_at)) : "—"}</td>
                    <td className="table-cell">{row.is_active ? <span className="text-emerald-300">Active</span> : <span className="text-slate-500">Inactive</span>}</td>
                    <td className="table-cell max-w-[320px] truncate text-xs text-slate-500">{String(row.notes ?? row.artifact_path ?? "")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
