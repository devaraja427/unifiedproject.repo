import {
  ArrowLeft,
  Briefcase,
  CalendarClock,
  CreditCard,
  HeartHandshake,
  Landmark,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  Wallet,
} from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ShapContributionChart } from "../components/charts/Charts";
import { RiskOrb } from "../components/three/Scene";
import { RiskBadge } from "../components/ui/Badge";
import { PageHeader, SectionCard, StatRow } from "../components/ui/Card";
import { ProbabilityBar, RiskGauge } from "../components/ui/Gauge";
import { EmptyState, ErrorState, LoadingBlock } from "../components/ui/Skeleton";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useApi } from "../hooks/useApi";
import { apiError, customerApi, predictionApi, retentionApi } from "../services/api";
import { currency, dateTime, number, percent, relativeTime, titleCase } from "../utils/format";

export function CustomerProfilePage() {
  const { id } = useParams();
  const customerId = Number(id);
  const { hasRole } = useAuth();
  const { push } = useToast();
  const [scoring, setScoring] = useState(false);
  const [recommending, setRecommending] = useState(false);

  const detail = useApi(() => customerApi.detail(customerId), [customerId], { enabled: Number.isFinite(customerId) });

  const rescore = async () => {
    setScoring(true);
    try {
      const result = await predictionApi.predict({ customer_id: customerId, persist: true });
      push(`Re-scored: ${(result.churn_probability * 100).toFixed(1)}% churn probability (${result.risk_level} risk)`, "success");
      await detail.reload();
    } catch (error) {
      push(apiError(error), "error");
    } finally {
      setScoring(false);
    }
  };

  const recommend = async () => {
    setRecommending(true);
    try {
      const result = await retentionApi.recommend({ customer_id: customerId });
      push(result.headline ?? "Retention recommendation generated", "success");
      await detail.reload();
    } catch (error) {
      push(apiError(error), "error");
    } finally {
      setRecommending(false);
    }
  };

  if (detail.error) {
    return (
      <div>
        <PageHeader title="Customer profile" actions={<Link to="/customers" className="btn-ghost"><ArrowLeft className="h-4 w-4" /> Back</Link>} />
        <ErrorState message={detail.error} onRetry={detail.reload} />
      </div>
    );
  }

  if (detail.loading || !detail.data) {
    return (
      <div>
        <PageHeader title="Customer profile" />
        <div className="glass"><LoadingBlock label="Loading customer" /></div>
      </div>
    );
  }

  const customer = detail.data;
  const latest = customer.prediction_history[0];
  const factors = latest?.top_factors ?? [];

  return (
    <div>
      <PageHeader
        eyebrow="Customer 360"
        title={customer.full_name}
        subtitle={`${customer.customer_ref} · ${customer.geography} · customer since ${new Date(customer.created_at).getFullYear()}`}
        actions={
          <>
            <Link to="/customers" className="btn-ghost"><ArrowLeft className="h-4 w-4" /> Customers</Link>
            {hasRole("analyst") && (
              <>
                <button type="button" onClick={rescore} disabled={scoring} className="btn-ghost">
                  {scoring ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Re-score
                </button>
                <button type="button" onClick={recommend} disabled={recommending} className="btn-primary">
                  {recommending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} Recommend
                </button>
              </>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <SectionCard title="Risk profile" subtitle={latest ? `Scored ${relativeTime(latest.created_at)}` : "Not scored yet"} delay={0.02}>
          <div className="flex flex-col items-center">
            <RiskOrb level={customer.risk_level} score={customer.risk_score ?? 0} size={210} />
            <div className="-mt-6 flex w-full flex-col items-center">
              <RiskGauge score={customer.risk_score ?? 0} level={customer.risk_level} />
              <div className="mt-3 w-full">
                <ProbabilityBar value={customer.churn_probability ?? 0} level={customer.risk_level} />
              </div>
              <div className="mt-4 flex items-center gap-2">
                <RiskBadge level={customer.risk_level} score={customer.risk_score} />
                {latest && <span className="text-[11px] text-slate-500">Prediction #{latest.id}</span>}
              </div>
            </div>
          </div>
          <div className="mt-4">
            <StatRow label="Prediction" value={latest ? (latest.prediction === 1 ? "Likely to churn" : "Likely to stay") : "—"} />
            <StatRow label="Last scored" value={dateTime(customer.last_predicted_at)} />
            <StatRow label="Model" value="XGBoost churn v1" />
          </div>
        </SectionCard>

        <SectionCard title="Customer information" className="xl:col-span-2" delay={0.06}>
          <div className="grid gap-x-8 gap-y-1 sm:grid-cols-2">
            <StatRow label="Customer ID" value={customer.customer_ref} />
            <StatRow label="Email" value={customer.email ? <span className="inline-flex items-center gap-1"><Mail className="h-3.5 w-3.5 text-slate-500" />{customer.email}</span> : "—"} />
            <StatRow label="Age" value={`${customer.age}`} />
            <StatRow label="Gender" value={customer.gender} />
            <StatRow label="Geography" value={customer.geography} />
            <StatRow label="Credit score" value={number(customer.credit_score)} />
            <StatRow label="Tenure" value={`${customer.tenure} years`} />
            <StatRow label="Account balance" value={currency(customer.balance)} />
            <StatRow label="Products" value={`${customer.num_products}`} />
            <StatRow label="Estimated salary" value={currency(customer.estimated_salary)} />
            <StatRow label="Credit card" value={customer.has_credit_card ? "Yes" : "No"} />
            <StatRow label="Active membership" value={customer.is_active_member ? <span className="text-emerald-300">Active</span> : <span className="text-rose-300">Inactive</span>} />
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { icon: Landmark, label: "Balance", value: currency(customer.balance, true) },
              { icon: CreditCard, label: "Products", value: `${customer.num_products}` },
              { icon: Wallet, label: "Salary", value: currency(customer.estimated_salary, true) },
              { icon: CalendarClock, label: "Tenure", value: `${customer.tenure}y` },
            ].map((item) => (
              <div key={item.label} className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                <item.icon className="h-4 w-4 text-aqua-300" />
                <p className="mt-2 text-[10px] uppercase tracking-[0.14em] text-slate-500">{item.label}</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-100">{item.value}</p>
              </div>
            ))}
          </div>
        </SectionCard>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-3">
        <SectionCard title="Why this score" subtitle="SHAP contributions in log-odds for the latest prediction" className="xl:col-span-2" delay={0.08}>
          {factors.length ? (
            <>
              <ShapContributionChart factors={factors} />
              {latest?.explanation && <p className="mt-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 text-sm leading-relaxed text-slate-300">{latest.explanation}</p>}
              <Link to={`/explainability?customer=${customer.id}`} className="mt-3 inline-flex items-center gap-1 text-xs text-aqua-300 hover:underline">
                Open full explainability view <TrendingDown className="h-3.5 w-3.5" />
              </Link>
            </>
          ) : (
            <EmptyState
              title="No prediction yet"
              description="Run a prediction to generate SHAP-based risk factors."
              action={hasRole("analyst") ? <button type="button" className="btn-primary mt-2" onClick={rescore} disabled={scoring}>Score customer</button> : undefined}
            />
          )}
        </SectionCard>

        <SectionCard title="Retention plan" subtitle="Advisory actions, never auto-sent" delay={0.1}>
          {customer.recommendations.length ? (
            <div className="space-y-3">
              {customer.recommendations.slice(0, 3).map((recommendation) => (
                <div key={recommendation.id} className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-slate-100">{recommendation.headline}</p>
                    <span className="badge border-white/10 bg-white/5 text-slate-300">{titleCase(recommendation.priority)}</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">{recommendation.rationale}</p>
                  {recommendation.actions && (
                    <ul className="mt-2 space-y-1">
                      {recommendation.actions.slice(0, 4).map((action) => (
                        <li key={action} className="flex items-start gap-1.5 text-[11px] text-slate-400">
                          <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0 text-emerald-300" /> {action}
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="mt-2 text-[10px] text-slate-600">{dateTime(recommendation.created_at)}</p>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<HeartHandshake className="h-5 w-5" />}
              title="No recommendation yet"
              description="Generate a recommendation from the latest model output."
              action={hasRole("analyst") ? <button type="button" className="btn-ghost mt-2 text-xs" onClick={recommend} disabled={recommending}>Generate plan</button> : undefined}
            />
          )}
        </SectionCard>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-2">
        <SectionCard title="Prediction history" subtitle="Every stored score for this customer" delay={0.12}>
          {customer.prediction_history.length ? (
            <div className="max-h-[320px] overflow-y-auto">
              <table className="w-full border-collapse">
                <thead><tr><th className="table-head">When</th><th className="table-head">Probability</th><th className="table-head">Score</th><th className="table-head">Risk</th></tr></thead>
                <tbody>
                  {customer.prediction_history.map((prediction) => (
                    <tr key={prediction.id}>
                      <td className="table-cell text-xs">{dateTime(prediction.created_at)}</td>
                      <td className="table-cell">{percent(prediction.churn_probability)}</td>
                      <td className="table-cell">{prediction.risk_score}</td>
                      <td className="table-cell"><RiskBadge level={prediction.risk_level} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title="No predictions recorded" />
          )}
        </SectionCard>

        <SectionCard title="Recent transactions" subtitle="Synthetic activity used for context only" delay={0.14}>
          {customer.transactions.length ? (
            <div className="max-h-[320px] overflow-y-auto">
              <table className="w-full border-collapse">
                <thead><tr><th className="table-head">Date</th><th className="table-head">Type</th><th className="table-head">Channel</th><th className="table-head">Amount</th></tr></thead>
                <tbody>
                  {customer.transactions.map((transaction) => (
                    <tr key={transaction.id}>
                      <td className="table-cell text-xs">{dateTime(transaction.occurred_at)}</td>
                      <td className="table-cell">{titleCase(transaction.transaction_type)}</td>
                      <td className="table-cell">{titleCase(transaction.channel)}</td>
                      <td className={`table-cell font-medium ${transaction.transaction_type === "credit" ? "text-emerald-300" : "text-slate-200"}`}>
                        {transaction.transaction_type === "credit" ? "+" : "−"}{currency(transaction.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title="No transactions" description="This demo customer has no transaction history." icon={<Briefcase className="h-5 w-5" />} />
          )}
        </SectionCard>
      </div>
    </div>
  );
}
