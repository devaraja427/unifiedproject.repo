import { BarChart3, Download, TrendingUp } from "lucide-react";
import { BucketBarChart, ChurnTrendChart, ChurnVsRetainedChart, RiskDonut } from "../components/charts/Charts";
import { PageHeader, SectionCard } from "../components/ui/Card";
import { ChartSkeleton, EmptyState, ErrorState } from "../components/ui/Skeleton";
import { useApi } from "../hooks/useApi";
import { analyticsApi } from "../services/api";
import { downloadJson, number, percent } from "../utils/format";

export function AnalyticsPage() {
  const summary = useApi(() => analyticsApi.summary(), []);
  const trends = useApi(() => analyticsApi.trends(), []);
  const data = trends.data;

  return (
    <div>
      <PageHeader
        eyebrow="Portfolio analytics"
        title="Churn analytics"
        subtitle="Every chart is computed from stored predictions. Churn rate is the share of scored customers above the decision threshold in each cohort."
        actions={
          <>
            <button type="button" className="btn-ghost" onClick={() => data && downloadJson(data, "bankguard-analytics.json")} disabled={!data}>
              <Download className="h-4 w-4" /> Export JSON
            </button>
            <button type="button" className="btn-primary" onClick={() => { void summary.reload(); void trends.reload(); }}>
              <BarChart3 className="h-4 w-4" /> Recompute
            </button>
          </>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Customers", value: summary.data ? number(summary.data.total_customers) : "—" },
          { label: "Predicted churn", value: summary.data ? number(summary.data.predicted_churn_customers) : "—" },
          { label: "Avg probability", value: summary.data ? percent(summary.data.avg_churn_probability) : "—" },
          { label: "Retention rate", value: summary.data ? `${summary.data.retention_rate.toFixed(1)}%` : "—" },
        ].map((item) => (
          <div key={item.label} className="glass p-4">
            <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500">{item.label}</p>
            <p className="mt-1 font-display text-xl font-semibold text-white">{item.value}</p>
          </div>
        ))}
      </div>

      {trends.error && <div className="mb-5"><ErrorState message={trends.error} onRetry={trends.reload} /></div>}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <SectionCard title="Monthly churn trend" subtitle="Last 12 months of stored predictions" className="xl:col-span-2" delay={0.02}>
          {trends.loading ? <ChartSkeleton height={280} /> : data?.monthly.length ? <ChurnTrendChart data={data.monthly} /> : <EmptyState title="No monthly data" />}
        </SectionCard>
        <SectionCard title="Churn vs retained" delay={0.05}>
          {trends.loading ? <ChartSkeleton height={240} /> : data ? <ChurnVsRetainedChart data={data.churn_vs_retained} /> : <EmptyState title="No data" />}
        </SectionCard>
        <SectionCard title="Churn by geography" delay={0.07}>
          {trends.loading ? <ChartSkeleton /> : data ? <BucketBarChart data={data.by_geography} color="#2e7dff" /> : <EmptyState title="No data" />}
        </SectionCard>
        <SectionCard title="Churn by age group" delay={0.09}>
          {trends.loading ? <ChartSkeleton /> : data ? <BucketBarChart data={data.by_age_group} color="#22d3ee" /> : <EmptyState title="No data" />}
        </SectionCard>
        <SectionCard title="Churn by gender" delay={0.11}>
          {trends.loading ? <ChartSkeleton /> : data ? <BucketBarChart data={data.by_gender} color="#8b5cf6" /> : <EmptyState title="No data" />}
        </SectionCard>
        <SectionCard title="Churn by account balance" delay={0.13}>
          {trends.loading ? <ChartSkeleton /> : data ? <BucketBarChart data={data.by_balance_band} color="#fbbf24" /> : <EmptyState title="No data" />}
        </SectionCard>
        <SectionCard title="Churn by tenure" delay={0.15}>
          {trends.loading ? <ChartSkeleton /> : data ? <BucketBarChart data={data.by_tenure} color="#34d399" /> : <EmptyState title="No data" />}
        </SectionCard>
        <SectionCard title="Risk distribution" delay={0.17}>
          {trends.loading ? <ChartSkeleton height={230} /> : data ? <RiskDonut data={data.risk_distribution} /> : <EmptyState title="No data" />}
        </SectionCard>
      </div>

      {data && (
        <SectionCard title="Cohort detail" subtitle="Modeled churn rate and average probability per segment" className="mt-5" delay={0.2}>
          <div className="grid gap-6 lg:grid-cols-2">
            {[
              { title: "Geography", rows: data.by_geography },
              { title: "Age group", rows: data.by_age_group },
            ].map((group) => (
              <div key={group.title}>
                <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500"><TrendingUp className="h-3.5 w-3.5" /> {group.title}</p>
                <table className="w-full border-collapse">
                  <thead><tr><th className="table-head">Segment</th><th className="table-head">Customers</th><th className="table-head">Churn rate</th><th className="table-head">Avg probability</th></tr></thead>
                  <tbody>
                    {group.rows.map((row) => (
                      <tr key={row.label}>
                        <td className="table-cell">{row.label}</td>
                        <td className="table-cell">{number(row.total)}</td>
                        <td className="table-cell">{percent(row.churn_rate)}</td>
                        <td className="table-cell">{percent(row.avg_probability)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[10px] leading-relaxed text-slate-600">
            Churn rate uses the stored binary prediction at the deployed threshold ({data.monthly[0] ? "see model monitoring" : "n/a"}). Because the demo portfolio is synthetic, cohort differences reflect the generator's latent process, not real market behaviour.
          </p>
        </SectionCard>
      )}
    </div>
  );
}
