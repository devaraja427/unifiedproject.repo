import { Loader2, Play, ShieldAlert } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { BucketBarChart, RiskDonut } from "../components/charts/Charts";
import { FeatureForm, defaultFeatures, type FeatureValues } from "../components/forms/FeatureForm";
import { PredictionResultPanel } from "../components/PredictionResultPanel";
import { RiskBadge } from "../components/ui/Badge";
import { PageHeader, SectionCard } from "../components/ui/Card";
import { RiskGauge } from "../components/ui/Gauge";
import { EmptyState, ErrorState, LoadingBlock } from "../components/ui/Skeleton";
import { useApi } from "../hooks/useApi";
import { apiError, analyticsApi, customerApi, predictionApi, settingsApi } from "../services/api";
import type { PredictionResult } from "../types";
import { currency, percent } from "../utils/format";

export function RiskScoringPage() {
  const [tab, setTab] = useState<"portfolio" | "calculator">("portfolio");
  const [features, setFeatures] = useState<FeatureValues>(defaultFeatures);
  const [result, setResult] = useState<PredictionResult | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const summary = useApi(() => analyticsApi.summary(), []);
  const trends = useApi(() => analyticsApi.trends(), []);
  const settings = useApi(() => settingsApi.get(), []);
  const highRisk = useApi(() => customerApi.list({ risk_level: "high", sort_by: "risk_score", sort_dir: "desc", page_size: 8 }), []);

  const score = async () => {
    setRunning(true);
    setError(null);
    try {
      const response = await predictionApi.predict({ features, persist: false });
      setResult(response);
    } catch (err) {
      setError(apiError(err));
    } finally {
      setRunning(false);
    }
  };

  const thresholds = settings.data?.thresholds;

  return (
    <div>
      <PageHeader
        eyebrow="Risk engine"
        title="Customer risk scoring"
        subtitle="A 0–100 score derived from the calibrated churn probability. Bands and alert thresholds are configurable by administrators."
        actions={
          <div className="flex gap-1 rounded-xl bg-white/[0.04] p-1">
            {(["portfolio", "calculator"] as const).map((value) => (
              <button key={value} type="button" onClick={() => setTab(value)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${tab === value ? "bg-electric-500/25 text-white" : "text-slate-500"}`}>
                {value === "portfolio" ? "Portfolio" : "Calculator"}
              </button>
            ))}
          </div>
        }
      />

      {tab === "portfolio" ? (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {[
              { label: "Low risk", value: summary.data?.low_risk_customers, tone: "text-emerald-300", band: thresholds ? `0–${thresholds.risk_low_max}` : "0–30" },
              { label: "Medium risk", value: summary.data?.medium_risk_customers, tone: "text-amber-300", band: thresholds ? `${thresholds.risk_low_max + 1}–${thresholds.risk_medium_max}` : "31–60" },
              { label: "High risk", value: summary.data?.high_risk_customers, tone: "text-rose-300", band: thresholds ? `${thresholds.risk_medium_max + 1}–100` : "61–100" },
            ].map((card) => (
              <div key={card.label} className="glass p-5">
                <p className="text-[11px] uppercase tracking-[0.16em] text-slate-500">{card.label}</p>
                <p className={`mt-1 font-display text-2xl font-semibold ${card.tone}`}>{card.value ?? "—"}</p>
                <p className="mt-1 text-[11px] text-slate-600">Score band {card.band}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            <SectionCard title="Risk distribution" subtitle="Current scoring bands" delay={0.05}>
              {trends.loading && <LoadingBlock />}
              {trends.error && <ErrorState message={trends.error} onRetry={trends.reload} />}
              {trends.data && <RiskDonut data={trends.data.risk_distribution} />}
            </SectionCard>
            <SectionCard title="Average churn probability by geography" delay={0.08}>
              {trends.loading && <LoadingBlock />}
              {trends.data && (
                <BucketBarChart
                  data={trends.data.avg_probability_by_geography.map((row) => ({ label: row.label, total: row.customers, churned: 0, churn_rate: row.avg_probability, avg_probability: row.avg_probability }))}
                  color="#22d3ee"
                  horizontal
                />
              )}
            </SectionCard>
          </div>

          <SectionCard
            title="Highest risk customers"
            subtitle="Ranked by stored risk score"
            action={<Link to="/customers?risk=high" className="btn-ghost !py-2 text-xs">Open customer list</Link>}
            delay={0.1}
          >
            {highRisk.error && <ErrorState message={highRisk.error} onRetry={highRisk.reload} />}
            {highRisk.loading && <LoadingBlock />}
            {highRisk.data && (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] border-collapse">
                  <thead><tr><th className="table-head">Customer</th><th className="table-head">Geography</th><th className="table-head">Balance</th><th className="table-head">Churn probability</th><th className="table-head">Score</th><th className="table-head">Risk</th></tr></thead>
                  <tbody>
                    {highRisk.data.items.map((customer) => (
                      <tr key={customer.id} className="hover:bg-white/[0.03]">
                        <td className="table-cell"><Link to={`/customers/${customer.id}`} className="text-slate-100 hover:text-aqua-300">{customer.full_name}</Link><p className="text-[11px] text-slate-500">{customer.customer_ref}</p></td>
                        <td className="table-cell">{customer.geography}</td>
                        <td className="table-cell">{currency(customer.balance, true)}</td>
                        <td className="table-cell">{customer.churn_probability !== null && customer.churn_probability !== undefined ? percent(customer.churn_probability) : "—"}</td>
                        <td className="table-cell font-semibold text-white">{customer.risk_score ?? "—"}</td>
                        <td className="table-cell"><RiskBadge level={customer.risk_level} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            <SectionCard title="How the score is produced" delay={0.12}>
              <ol className="space-y-3 text-sm text-slate-300">
                {[
                  "The customer's ten features are validated by the API.",
                  "XGBoost returns a calibrated churn probability.",
                  "The probability is multiplied by 100 and rounded to a 0–100 score.",
                  "The score is mapped to a configurable risk band and compared with alert thresholds.",
                  "SHAP values explain which features moved the probability up or down.",
                ].map((step, index) => (
                  <li key={step} className="flex gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-electric-500/20 text-[11px] font-bold text-aqua-300">{index + 1}</span>
                    {step}
                  </li>
                ))}
              </ol>
            </SectionCard>
            <SectionCard title="Configuration" subtitle="Read-only for your role" delay={0.14}>
              {settings.loading && <LoadingBlock />}
              {settings.error && <ErrorState message={settings.error} onRetry={settings.reload} />}
              {thresholds && (
                <div className="grid gap-2 text-sm">
                  {[
                    ["Low risk maximum", thresholds.risk_low_max],
                    ["Medium risk maximum", thresholds.risk_medium_max],
                    ["High-risk alert threshold", thresholds.alert_high_risk_threshold],
                    ["Critical alert threshold", thresholds.alert_critical_risk_threshold],
                    ["Decision threshold", thresholds.prediction_threshold],
                  ].map(([label, value]) => (
                    <div key={String(label)} className="flex items-center justify-between rounded-lg border border-white/[0.06] px-3 py-2">
                      <span className="text-xs text-slate-400">{label}</span>
                      <span className="font-mono text-xs text-white">{String(value)}</span>
                    </div>
                  ))}
                  <p className="mt-1 text-[10px] text-slate-600">Administrators can change these in Settings. Changing a band does not retrain the model.</p>
                </div>
              )}
            </SectionCard>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <SectionCard title="Risk calculator" subtitle="What-if scores are not stored" delay={0.02}>
            <FeatureForm value={features} onChange={setFeatures} />
            {error && <p className="mt-3 rounded-lg border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">{error}</p>}
            <button type="button" onClick={score} disabled={running} className="btn-primary mt-4 w-full">
              {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Calculate risk
            </button>
            <p className="mt-2 text-center text-[10px] text-slate-600">Scores use the live model but are never persisted.</p>
          </SectionCard>
          <SectionCard title="Result" delay={0.05}>
            {result ? (
              <PredictionResultPanel result={result} />
            ) : (
              <div className="flex flex-col items-center py-8">
                <RiskGauge score={0} level="low" caption="awaiting input" />
                <EmptyState icon={<ShieldAlert className="h-5 w-5" />} title="No score yet" description="Adjust the profile and calculate the risk score." />
              </div>
            )}
          </SectionCard>
        </div>
      )}
    </div>
  );
}
