import { Clock, Info, ShieldCheck, TrendingDown, TrendingUp } from "lucide-react";
import { ShapContributionChart } from "./charts/Charts";
import { RiskBadge } from "./ui/Badge";
import { RiskGauge } from "./ui/Gauge";
import type { PredictionResult } from "../types";
import { percent, scorePercent } from "../utils/format";

export function PredictionResultPanel({ result }: { result: PredictionResult }) {
  return (
    <div className="space-y-5">
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5 sm:flex-row sm:items-center">
        <RiskGauge score={result.risk_score} level={result.risk_level} size={170} />
        <div className="flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <RiskBadge level={result.risk_level} score={result.risk_score} />
            <span className="badge border-white/10 bg-white/5 text-slate-300">{result.prediction_label}</span>
          </div>
          <p className="mt-3 font-display text-2xl font-semibold text-white">{scorePercent(result.churn_probability * 100)}</p>
          <p className="text-[11px] uppercase tracking-[0.16em] text-slate-500">calibrated churn probability</p>
          <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] text-slate-400">
            <p className="inline-flex items-center gap-1.5"><Clock className="h-3 w-3" /> {result.latency_ms.toFixed(1)} ms</p>
            <p className="inline-flex items-center gap-1.5"><Info className="h-3 w-3" /> threshold {result.thresholds.decision_threshold}</p>
            <p className="col-span-2 truncate">Model {result.model_version} · scored {new Date(result.scored_at).toLocaleString("en-GB")}</p>
          </div>
        </div>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-200">SHAP contributions</h3>
          <span className="text-[10px] uppercase tracking-[0.14em] text-slate-500">log-odds</span>
        </div>
        <ShapContributionChart factors={[...result.top_factors, ...result.protective_factors].slice(0, 8)} height={230} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-rose-400/15 bg-rose-400/[0.04] p-3">
          <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-rose-300">
            <TrendingUp className="h-3.5 w-3.5" /> Increases churn risk
          </p>
          <ul className="space-y-1.5">
            {result.top_factors.slice(0, 4).map((factor) => (
              <li key={factor.feature} className="flex items-center justify-between gap-2 text-xs text-slate-300">
                <span>{factor.label}</span>
                <span className="text-rose-300">+{factor.contribution.toFixed(3)}</span>
              </li>
            ))}
            {!result.top_factors.length && <li className="text-xs text-slate-500">No risk-increasing factor above threshold.</li>}
          </ul>
        </div>
        <div className="rounded-xl border border-emerald-400/15 bg-emerald-400/[0.04] p-3">
          <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-300">
            <TrendingDown className="h-3.5 w-3.5" /> Reduces churn risk
          </p>
          <ul className="space-y-1.5">
            {result.protective_factors.slice(0, 4).map((factor) => (
              <li key={factor.feature} className="flex items-center justify-between gap-2 text-xs text-slate-300">
                <span>{factor.label}</span>
                <span className="text-emerald-300">{factor.contribution.toFixed(3)}</span>
              </li>
            ))}
            {!result.protective_factors.length && <li className="text-xs text-slate-500">No protective factor above threshold.</li>}
          </ul>
        </div>
      </div>

      <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">What the model sees</p>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-300">{result.explanation}</p>
        <p className="mt-2 text-[10px] leading-relaxed text-slate-600">
          SHAP values describe the model output, not causation. {result.persisted ? "This score was stored and may have raised an alert." : "This what-if score was not stored."}
        </p>
      </div>

      {result.retention && (
        <div className="rounded-xl border border-aqua-400/20 bg-aqua-400/[0.04] p-4">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-aqua-300">
            <ShieldCheck className="h-3.5 w-3.5" /> Retention recommendation
          </p>
          <p className="mt-1 text-sm font-medium text-slate-100">{result.retention.headline}</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">{result.retention.rationale}</p>
          <ul className="mt-2 space-y-1">
            {(result.retention.actions ?? []).slice(0, 5).map((action) => (
              <li key={action} className="flex items-start gap-1.5 text-xs text-slate-300">
                <span className="mt-1.5 h-1 w-1 rounded-full bg-aqua-400" /> {action}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[10px] text-slate-600">Advisory only. No offer is sent and no account is modified. Approval is required.</p>
        </div>
      )}

      <p className="text-[10px] text-slate-600">Risk bands: low ≤ {result.thresholds.low_max}, medium ≤ {result.thresholds.medium_max}, high &gt; {result.thresholds.medium_max}. {percent(result.churn_probability)} churn probability.</p>
    </div>
  );
}
