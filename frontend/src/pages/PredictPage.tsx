import { Loader2, Play, RotateCcw, Search, Sparkles, Wand2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { FeatureForm, defaultFeatures, type FeatureValues } from "../components/forms/FeatureForm";
import { PredictionResultPanel } from "../components/PredictionResultPanel";
import { PageHeader, SectionCard } from "../components/ui/Card";
import { EmptyState, ErrorState, LoadingBlock } from "../components/ui/Skeleton";
import { useToast } from "../context/ToastContext";
import { useApi } from "../hooks/useApi";
import { apiError, customerApi, predictionApi } from "../services/api";
import type { PredictionResult } from "../types";
import { currency, percent } from "../utils/format";

export function PredictPage() {
  const { push } = useToast();
  const [mode, setMode] = useState<"existing" | "whatif">("existing");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [features, setFeatures] = useState<FeatureValues>(defaultFeatures);
  const [persist, setPersist] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PredictionResult | null>(null);

  const customers = useApi(() => customerApi.list({ q: search || undefined, page_size: 50, sort_by: "churn_probability", sort_dir: "desc" }), [search]);

  const selectedCustomer = useMemo(
    () => customers.data?.items.find((customer) => customer.id === selectedId) ?? null,
    [customers.data, selectedId],
  );

  const chooseCustomer = (id: number) => {
    setSelectedId(id);
    const customer = customers.data?.items.find((item) => item.id === id);
    if (customer) {
      setFeatures({
        credit_score: customer.credit_score,
        geography: customer.geography,
        gender: customer.gender,
        age: customer.age,
        tenure: customer.tenure,
        balance: customer.balance,
        num_products: customer.num_products,
        has_credit_card: customer.has_credit_card,
        is_active_member: customer.is_active_member,
        estimated_salary: customer.estimated_salary,
      });
    }
  };

  const run = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const payload =
        mode === "existing" && selectedId
          ? { customer_id: selectedId, persist }
          : { features, persist: false };
      const response = await predictionApi.predict(payload);
      setResult(response);
      push(
        `Scored ${(response.churn_probability * 100).toFixed(1)}% · ${response.risk_level} risk`,
        "success",
      );
    } catch (err) {
      setError(apiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Prediction studio"
        title="Churn prediction"
        subtitle="Score an existing customer or run a what-if scenario. The XGBoost model returns a calibrated probability, risk score, SHAP factors and a retention recommendation."
        actions={
          <button type="button" className="btn-ghost" onClick={() => { setFeatures(defaultFeatures); setSelectedId(null); setResult(null); setError(null); }}>
            <RotateCcw className="h-4 w-4" /> Reset
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
        <SectionCard className="xl:col-span-2" title="Input" subtitle={mode === "existing" ? "Pick a portfolio customer" : "Enter feature values"} delay={0.02}>
          <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-white/[0.04] p-1">
            <button type="button" onClick={() => setMode("existing")} className={`rounded-lg py-2 text-xs font-semibold ${mode === "existing" ? "bg-electric-500/25 text-white" : "text-slate-500"}`}>
              Existing customer
            </button>
            <button type="button" onClick={() => setMode("whatif")} className={`rounded-lg py-2 text-xs font-semibold ${mode === "whatif" ? "bg-electric-500/25 text-white" : "text-slate-500"}`}>
              What-if scenario
            </button>
          </div>

          {mode === "existing" && (
            <div className="mb-4 space-y-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input className="input pl-9" placeholder="Search customers" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Search customers to score" />
              </div>
              {customers.loading && <LoadingBlock label="Loading customers" />}
              {customers.error && <ErrorState message={customers.error} onRetry={customers.reload} />}
              {customers.data && (
                <div className="max-h-64 space-y-1 overflow-y-auto rounded-xl border border-white/[0.07] bg-navy-950/50 p-2">
                  {customers.data.items.map((customer) => (
                    <button
                      key={customer.id}
                      type="button"
                      onClick={() => chooseCustomer(customer.id)}
                      className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-xs transition ${
                        selectedId === customer.id ? "bg-electric-500/20 text-white" : "text-slate-300 hover:bg-white/[0.04]"
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{customer.full_name}</span>
                        <span className="block text-[10px] text-slate-500">{customer.customer_ref} · {customer.geography} · {currency(customer.balance, true)}</span>
                      </span>
                      <span className={`shrink-0 text-[11px] font-semibold ${customer.risk_level === "high" ? "text-rose-300" : customer.risk_level === "medium" ? "text-amber-300" : "text-emerald-300"}`}>
                        {customer.churn_probability !== null && customer.churn_probability !== undefined ? percent(customer.churn_probability) : "—"}
                      </span>
                    </button>
                  ))}
                  {!customers.data.items.length && <p className="p-3 text-xs text-slate-500">No customers found.</p>}
                </div>
              )}
              {selectedCustomer && (
                <p className="rounded-lg border border-aqua-400/20 bg-aqua-400/[0.05] px-3 py-2 text-[11px] text-aqua-200">
                  Selected {selectedCustomer.full_name} ({selectedCustomer.customer_ref}). The API will use the stored features.
                </p>
              )}
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input type="checkbox" checked={persist} onChange={(event) => setPersist(event.target.checked)} className="h-3.5 w-3.5 accent-aqua-400" />
                Store this prediction, risk score and alerts
              </label>
            </div>
          )}

          <FeatureForm value={features} onChange={setFeatures} disabled={mode === "existing" && !!selectedId} />

          {mode === "whatif" && (
            <p className="mt-3 rounded-lg border border-amber-400/20 bg-amber-400/[0.05] px-3 py-2 text-[11px] text-amber-200">
              What-if scenarios are never stored and do not raise alerts.
            </p>
          )}
          {error && <p role="alert" className="mt-3 rounded-lg border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">{error}</p>}

          <button type="button" onClick={run} disabled={submitting || (mode === "existing" && !selectedId)} className="btn-primary mt-4 w-full">
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            {submitting ? "Scoring…" : "Run prediction"}
          </button>
          <p className="mt-2 text-center text-[10px] text-slate-600">
            {mode === "existing" ? "Select a customer above to enable scoring." : "What-if scores use the live model but are not persisted."}
          </p>
        </SectionCard>

        <SectionCard className="xl:col-span-3" title="Model output" subtitle="Calibrated probability, risk band, SHAP drivers and next best action" delay={0.06}>
          {result ? (
            <PredictionResultPanel result={result} />
          ) : (
            <EmptyState
              icon={<Sparkles className="h-5 w-5" />}
              title="No prediction yet"
              description="Choose a customer or build a what-if profile, then run the model. Results include SHAP-based reasons and a retention plan."
              action={
                <div className="mt-2 flex flex-wrap justify-center gap-2">
                  <Link to="/models" className="btn-ghost text-xs"><Wand2 className="h-3.5 w-3.5" /> Model metrics</Link>
                  <Link to="/explainability" className="btn-ghost text-xs"><Wand2 className="h-3.5 w-3.5" /> Global explanations</Link>
                </div>
              }
            />
          )}
        </SectionCard>
      </div>
    </div>
  );
}
