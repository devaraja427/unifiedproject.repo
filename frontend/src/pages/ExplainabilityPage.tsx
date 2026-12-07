import { BrainCircuit, Info, Loader2, Search, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { GlobalShapChart, ShapContributionChart } from "../components/charts/Charts";
import { RiskBadge } from "../components/ui/Badge";
import { PageHeader, SectionCard } from "../components/ui/Card";
import { EmptyState, ErrorState, LoadingBlock } from "../components/ui/Skeleton";
import { useApi } from "../hooks/useApi";
import { apiError, customerApi, modelApi, predictionApi } from "../services/api";
import type { PredictionResult } from "../types";
import { percent, titleCase } from "../utils/format";

export function ExplainabilityPage() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(params.get("customer") ? Number(params.get("customer")) : null);
  const [result, setResult] = useState<PredictionResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const status = useApi(() => modelApi.status(), []);
  const globalShap = useApi(() => modelApi.globalShap(), []);
  const customers = useApi(() => customerApi.list({ q: search || undefined, page_size: 30 }), [search]);

  useEffect(() => {
    if (!selectedId) return;
    setLoading(true);
    setError(null);
    predictionApi
      .predict({ customer_id: selectedId, persist: false })
      .then(setResult)
      .catch((err) => setError(apiError(err)))
      .finally(() => setLoading(false));
  }, [selectedId]);

  const choose = (id: number) => {
    setSelectedId(id);
    setParams({ customer: String(id) });
  };

  return (
    <div>
      <PageHeader
        eyebrow="Explainable AI"
        title="SHAP explainability"
        subtitle="Global feature importance across the portfolio and per-customer attributions. Values are computed by the live model, not hand-written."
      />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <SectionCard title="Global SHAP importance" subtitle="Mean absolute SHAP value over a training sample" delay={0.02}>
          {globalShap.loading && <LoadingBlock />}
          {globalShap.error && <ErrorState message={globalShap.error} onRetry={globalShap.reload} />}
          {globalShap.data && (
            <>
              <GlobalShapChart ranking={globalShap.data.ranking} />
              <p className="mt-2 text-[10px] text-slate-600">Sample size {globalShap.data.sample_size}. Red features tend to increase churn, cyan features tend to reduce it.</p>
            </>
          )}
        </SectionCard>

        <SectionCard title="Model gain importance" subtitle="XGBoost split gain from the training run" delay={0.05}>
          {status.loading && <LoadingBlock />}
          {status.error && <ErrorState message={status.error} onRetry={status.reload} />}
          {status.data?.feature_importance && (
            <div className="space-y-2">
              {status.data.feature_importance.slice(0, 10).map((row) => {
                const max = status.data?.feature_importance?.[0]?.importance ?? 1;
                return (
                  <div key={row.feature}>
                    <div className="mb-1 flex justify-between text-[11px]">
                      <span className="text-slate-300">{row.feature.replace(/_/g, " ")}</span>
                      <span className="font-mono text-slate-500">{row.importance.toFixed(4)}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                      <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-aqua-400" style={{ width: `${(row.importance / max) * 100}%` }} />
                    </div>
                  </div>
                );
              })}
              <p className="pt-1 text-[10px] text-slate-600">Gain importance describes the whole model; SHAP describes each prediction.</p>
            </div>
          )}
        </SectionCard>
      </div>

      <SectionCard title="Individual customer explanation" subtitle="Pick a customer to compute fresh SHAP values" className="mt-5" delay={0.08}>
        <div className="grid gap-5 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input className="input pl-9" placeholder="Search customers" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Search customers for explanation" />
            </div>
            <div className="mt-3 max-h-72 space-y-1 overflow-y-auto rounded-xl border border-white/[0.07] bg-navy-950/50 p-2">
              {customers.loading && <LoadingBlock label="Loading" />}
              {customers.data?.items.map((customer) => (
                <button key={customer.id} type="button" onClick={() => choose(customer.id)} className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs ${selectedId === customer.id ? "bg-electric-500/20 text-white" : "text-slate-300 hover:bg-white/[0.04]"}`}>
                  <span className="min-w-0"><span className="block truncate">{customer.full_name}</span><span className="text-[10px] text-slate-500">{customer.customer_ref}</span></span>
                  <span className="shrink-0 text-[10px] text-slate-500">{customer.risk_score ?? "—"}</span>
                </button>
              ))}
            </div>
            <p className="mt-2 flex items-start gap-1.5 text-[10px] leading-relaxed text-slate-600">
              <Info className="mt-0.5 h-3 w-3 shrink-0" /> Explanations are computed with persist=false, so viewing them does not create predictions or alerts.
            </p>
          </div>

          <div className="lg:col-span-3">
            {loading && <LoadingBlock label="Computing SHAP values" />}
            {error && <ErrorState message={error} />}
            {!loading && !error && result && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-4">
                  <div>
                    <p className="text-sm font-medium text-slate-100">{result.customer_ref ?? "Customer"}</p>
                    <p className="text-[11px] text-slate-500">{result.prediction_label} · {percent(result.churn_probability)} churn probability</p>
                  </div>
                  <RiskBadge level={result.risk_level} score={result.risk_score} />
                </div>
                <ShapContributionChart factors={[...result.top_factors, ...result.protective_factors].slice(0, 8)} height={260} />
                <p className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 text-sm leading-relaxed text-slate-300">{result.explanation}</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-rose-400/15 bg-rose-400/[0.04] p-3">
                    <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-rose-300">Increases risk</p>
                    {result.top_factors.slice(0, 4).map((factor) => (
                      <p key={factor.feature} className="flex justify-between text-xs text-slate-300"><span>{titleCase(factor.label)}</span><span className="text-rose-300">+{factor.contribution.toFixed(3)}</span></p>
                    ))}
                  </div>
                  <div className="rounded-xl border border-emerald-400/15 bg-emerald-400/[0.04] p-3">
                    <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-emerald-300">Reduces risk</p>
                    {result.protective_factors.slice(0, 4).map((factor) => (
                      <p key={factor.feature} className="flex justify-between text-xs text-slate-300"><span>{titleCase(factor.label)}</span><span className="text-emerald-300">{factor.contribution.toFixed(3)}</span></p>
                    ))}
                    {!result.protective_factors.length && <p className="text-xs text-slate-500">No protective factors above threshold.</p>}
                  </div>
                </div>
              </div>
            )}
            {!loading && !error && !result && (
              <EmptyState icon={<BrainCircuit className="h-5 w-5" />} title="Select a customer" description="Choose a customer on the left to compute their SHAP explanation." />
            )}
          </div>
        </div>
      </SectionCard>

      <SectionCard title="Reading SHAP values" className="mt-5" delay={0.1}>
        <div className="grid gap-4 text-sm text-slate-300 md:grid-cols-3">
          <div><p className="font-medium text-white">Log-odds, not euros</p><p className="mt-1 text-xs leading-relaxed text-slate-400">A positive value pushes the churn probability up; a negative value pushes it down. Values are additive with the model base value.</p></div>
          <div><p className="font-medium text-white">Model behaviour, not causation</p><p className="mt-1 text-xs leading-relaxed text-slate-400">SHAP describes what the model learned. It does not prove that changing a feature would change real customer behaviour.</p></div>
          <div><p className="font-medium text-white">Grounded narrative</p><p className="mt-1 text-xs leading-relaxed text-slate-400">The written explanation is generated from the same SHAP values that are shown. No reason is invented for a factor the model did not use.</p></div>
        </div>
        <p className="mt-4 flex items-center gap-1.5 text-[10px] text-slate-600"><Sparkles className="h-3 w-3" /> Model version {status.data?.version ?? "—"} · trained {status.data?.trained_at ? new Date(status.data.trained_at).toLocaleDateString("en-GB") : "—"}</p>
      </SectionCard>
    </div>
  );
}
