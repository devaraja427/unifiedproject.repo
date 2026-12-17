import { HeartHandshake, Loader2, Plus, ShieldCheck, Sparkles } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { PageHeader, SectionCard } from "../components/ui/Card";
import { Pagination } from "../components/ui/Pagination";
import { EmptyState, ErrorState, LoadingBlock } from "../components/ui/Skeleton";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useApi } from "../hooks/useApi";
import { apiError, customerApi, retentionApi } from "../services/api";
import type { Customer } from "../types";
import { dateTime, percent, titleCase } from "../utils/format";

interface RecommendationRow {
  id: number;
  customer_id: number | null;
  customer_ref: string | null;
  customer_name: string | null;
  risk_level: string | null;
  headline: string;
  rationale: string;
  priority: string;
  actions: string[];
  status: string;
  created_at: string;
}

export function RetentionPage() {
  const { hasRole } = useAuth();
  const { push } = useToast();
  const [page, setPage] = useState(1);
  const [priority, setPriority] = useState("");
  const [picking, setPicking] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<number | null>(null);
  const [generating, setGenerating] = useState(false);

  const recommendations = useApi(
    () => retentionApi.list({ page, page_size: 10, priority: priority || undefined }),
    [page, priority],
  );
  const highRisk = useApi(
    () => customerApi.list({ risk_level: "high", sort_by: "risk_score", sort_dir: "desc", page_size: 25 }),
    [picking],
  );

  const generate = async () => {
    if (!selectedCustomer) return;
    setGenerating(true);
    try {
      const result = await retentionApi.recommend({ customer_id: selectedCustomer });
      push(result.headline ?? "Recommendation generated", "success");
      setPicking(false);
      setSelectedCustomer(null);
      void recommendations.reload();
    } catch (error) {
      push(apiError(error), "error");
    } finally {
      setGenerating(false);
    }
  };

  const rows = (recommendations.data?.items ?? []) as RecommendationRow[];

  return (
    <div>
      <PageHeader
        eyebrow="Retention engine"
        title="Retention recommendations"
        subtitle="Rule-based, model-grounded next best actions. Recommendations are advisory: no offer is sent and no account is modified."
        actions={
          hasRole("analyst") ? (
            <button type="button" className="btn-primary" onClick={() => setPicking((value) => !value)}>
              <Plus className="h-4 w-4" /> Generate recommendation
            </button>
          ) : undefined
        }
      />

      {picking && (
        <SectionCard title="Choose a customer" subtitle="High-risk customers ranked by score" className="mb-5" delay={0.02}>
          {highRisk.loading && <LoadingBlock />}
          {highRisk.error && <ErrorState message={highRisk.error} onRetry={highRisk.reload} />}
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {highRisk.data?.items.map((customer: Customer) => (
              <button
                key={customer.id}
                type="button"
                onClick={() => setSelectedCustomer(customer.id)}
                className={`rounded-xl border px-3 py-2 text-left text-xs transition ${selectedCustomer === customer.id ? "border-aqua-400/50 bg-aqua-400/10" : "border-white/10 bg-white/[0.02] hover:border-white/20"}`}
              >
                <span className="block font-medium text-slate-100">{customer.full_name}</span>
                <span className="text-[10px] text-slate-500">{customer.customer_ref} · score {customer.risk_score ?? "—"} · {customer.churn_probability !== null && customer.churn_probability !== undefined ? percent(customer.churn_probability) : "—"}</span>
              </button>
            ))}
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <button type="button" className="btn-ghost" onClick={() => setPicking(false)}>Cancel</button>
            <button type="button" className="btn-primary" onClick={generate} disabled={!selectedCustomer || generating}>
              {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} Generate
            </button>
          </div>
        </SectionCard>
      )}

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <span className="text-[11px] uppercase tracking-[0.16em] text-slate-500">Priority</span>
        {["", "high", "medium", "low"].map((value) => (
          <button key={value || "all"} type="button" onClick={() => { setPriority(value); setPage(1); }} className={`rounded-full border px-3 py-1 text-[11px] font-semibold ${priority === value ? "border-aqua-400/50 bg-aqua-400/10 text-aqua-200" : "border-white/10 text-slate-400 hover:border-white/20"}`}>
            {value ? titleCase(value) : "All"}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <div className="space-y-3 xl:col-span-2">
          {recommendations.error && <ErrorState message={recommendations.error} onRetry={recommendations.reload} />}
          {recommendations.loading && <div className="glass"><LoadingBlock /></div>}
          {!recommendations.loading && rows.length === 0 && (
            <div className="glass">
              <EmptyState icon={<HeartHandshake className="h-5 w-5" />} title="No recommendations yet" description="Generate a recommendation for a high-risk customer to start the retention workflow." />
            </div>
          )}
          {rows.map((row) => (
            <div key={row.id} className="glass glass-hover p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-white">{row.headline}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {row.customer_id ? <Link to={`/customers/${row.customer_id}`} className="text-aqua-300 hover:underline">{row.customer_name ?? row.customer_ref}</Link> : "What-if profile"}
                    {" · "}{dateTime(row.created_at)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <span className={`badge ${row.priority === "high" ? "border-rose-400/30 bg-rose-400/10 text-rose-300" : row.priority === "medium" ? "border-amber-400/30 bg-amber-400/10 text-amber-300" : "border-emerald-400/30 bg-emerald-400/10 text-emerald-300"}`}>{titleCase(row.priority)} priority</span>
                  <span className="badge border-white/10 bg-white/5 text-slate-400">{titleCase(row.status)}</span>
                </div>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-400">{row.rationale}</p>
              <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
                {(row.actions ?? []).map((action) => (
                  <li key={action} className="flex items-start gap-1.5 text-xs text-slate-300"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" /> {action}</li>
                ))}
              </ul>
            </div>
          ))}
          {recommendations.data && recommendations.data.total > 0 && (
            <Pagination page={recommendations.data.page} pages={recommendations.data.pages} total={recommendations.data.total} pageSize={recommendations.data.page_size} onChange={setPage} />
          )}
        </div>

        <div className="space-y-4">
          <SectionCard title="Policy guardrails" delay={0.04}>
            <ul className="space-y-2 text-xs leading-relaxed text-slate-400">
              <li>Recommendations never trigger automatic offers or account changes.</li>
              <li>High-risk customers require a relationship manager within one business day.</li>
              <li>Contact must respect the customer's preferred channel and consent.</li>
              <li>Retention actions must not discriminate by protected characteristics.</li>
              <li>Every recommendation is advisory and requires human approval.</li>
            </ul>
            <p className="mt-3 text-[10px] text-slate-600">Source: docs/knowledge/customer_retention_playbook.md (ingested into the RAG knowledge base).</p>
          </SectionCard>
          <SectionCard title="Model signals used" delay={0.06}>
            <ul className="space-y-2 text-xs text-slate-400">
              <li>Churn probability and risk band</li>
              <li>Top positive SHAP contributions</li>
              <li>Inactive membership and product count</li>
              <li>Balance band and tenure</li>
              <li>Credit score and estimated salary</li>
            </ul>
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
