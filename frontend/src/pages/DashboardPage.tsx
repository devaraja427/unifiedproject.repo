import { motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BadgeCheck,
  Banknote,
  Bell,
  Download,
  Gauge,
  RefreshCw,
  ShieldAlert,
  TrendingDown,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";
import {
  BucketBarChart,
  ChurnTrendChart,
  ChurnVsRetainedChart,
  RiskDonut,
} from "../components/charts/Charts";
import { PageHeader, SectionCard } from "../components/ui/Card";
import { KpiCard } from "../components/ui/KpiCard";
import { RiskBadge } from "../components/ui/Badge";
import { ChartSkeleton, EmptyState, ErrorState } from "../components/ui/Skeleton";
import { useApi } from "../hooks/useApi";
import { analyticsApi, customerApi } from "../services/api";
import { currency, number, percent, relativeTime } from "../utils/format";

export function DashboardPage() {
  const summary = useApi(() => analyticsApi.summary(), []);
  const trends = useApi(() => analyticsApi.trends(), []);
  const topRisk = useApi(
    () => customerApi.list({ sort_by: "churn_probability", sort_dir: "desc", page_size: 6 }),
    [],
  );

  const data = summary.data;
  const trendData = trends.data;

  const refreshAll = () => {
    void summary.reload();
    void trends.reload();
    void topRisk.reload();
  };

  return (
    <div>
      <PageHeader
        eyebrow="Portfolio overview"
        title="Executive dashboard"
        subtitle="Live churn risk across the scored customer base. Every figure is computed by the BankGuard API from the latest model predictions."
        actions={
          <>
            <button type="button" onClick={refreshAll} className="btn-ghost">
              <RefreshCw className={`h-4 w-4 ${summary.loading ? "animate-spin" : ""}`} /> Refresh
            </button>
            <Link to="/predict" className="btn-primary">
              <Gauge className="h-4 w-4" /> Score a customer
            </Link>
          </>
        }
      />

      {summary.error && <div className="mb-5"><ErrorState message={summary.error} onRetry={summary.reload} /></div>}

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3 2xl:grid-cols-6">
        <KpiCard label="Total customers" value={data ? number(data.total_customers) : "—"} icon={Users} tone="electric" loading={summary.loading} delay={0.02} hint="Scored portfolio" />
        <KpiCard label="Active customers" value={data ? number(data.active_customers) : "—"} icon={BadgeCheck} tone="aqua" loading={summary.loading} delay={0.06} hint={data ? `${percent(data.active_customers / Math.max(data.total_customers, 1), 1)} of portfolio` : undefined} />
        <KpiCard label="Predicted churn" value={data ? number(data.predicted_churn_customers) : "—"} icon={TrendingDown} tone="rose" loading={summary.loading} delay={0.1} hint={data ? `${percent(data.predicted_churn_customers / Math.max(data.total_customers, 1))} above decision threshold` : undefined} />
        <KpiCard label="High-risk customers" value={data ? number(data.high_risk_customers) : "—"} icon={ShieldAlert} tone="amber" loading={summary.loading} delay={0.14} hint={data ? `${number(data.medium_risk_customers)} medium risk` : undefined} />
        <KpiCard label="Avg churn probability" value={data ? percent(data.avg_churn_probability) : "—"} icon={Activity} tone="violet" loading={summary.loading} delay={0.18} hint="Calibrated model output" />
        <KpiCard label="Retention rate" value={data ? `${data.retention_rate.toFixed(1)}%` : "—"} icon={BadgeCheck} tone="emerald" loading={summary.loading} delay={0.22} hint="1 − predicted churn share" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.1 }}
        className="glass relative mb-6 overflow-hidden p-6"
      >
        <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-electric-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-48 w-48 rounded-full bg-aqua-400/10 blur-3xl" />
        <div className="relative flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-aqua-400">Portfolio pulse</p>
            <h2 className="mt-1 font-display text-xl font-semibold text-white">
              {data
                ? `${data.high_risk_customers} high-risk customers hold ${currency(data.total_balance_at_risk, true)} in balances`
                : "Loading portfolio pulse…"}
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-400">
              {data
                ? `${data.predicted_churn_customers} of ${data.total_customers} customers are above the churn decision threshold. ${data.unread_alerts} alerts are waiting for review.`
                : "Aggregating the latest predictions."}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link to="/alerts" className="btn-ghost !py-2 text-xs">
                <Bell className="h-3.5 w-3.5" /> Review alerts
                {data?.unread_alerts ? <span className="rounded-full bg-rose-500/20 px-1.5 text-[10px] text-rose-300">{data.unread_alerts}</span> : null}
              </Link>
              <Link to="/retention" className="btn-ghost !py-2 text-xs">
                <ArrowUpRight className="h-3.5 w-3.5" /> Retention playbook
              </Link>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
              <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500">Balances at risk</p>
              <p className="mt-1 font-display text-lg font-semibold text-rose-300">{data ? currency(data.total_balance_at_risk, true) : "—"}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
              <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500">Avg probability</p>
              <p className="mt-1 font-display text-lg font-semibold text-aqua-300">{data ? percent(data.avg_churn_probability) : "—"}</p>
            </div>
          </div>
        </div>
      </motion.div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <SectionCard title="Churn vs retained" subtitle="Latest prediction per customer" delay={0.05}>
          {trends.loading ? (
            <ChartSkeleton height={240} />
          ) : trendData ? (
            <ChurnVsRetainedChart data={trendData.churn_vs_retained} />
          ) : (
            <EmptyState title="No predictions yet" description="Score customers to populate this chart." />
          )}
        </SectionCard>

        <SectionCard title="Monthly churn trend" subtitle="Model outputs across the last 12 months" className="xl:col-span-2" delay={0.1}>
          {trends.loading ? (
            <ChartSkeleton height={280} />
          ) : trendData?.monthly.length ? (
            <ChurnTrendChart data={trendData.monthly} />
          ) : (
            <EmptyState title="No trend history" description="Monthly snapshots appear after predictions are stored." />
          )}
        </SectionCard>

        <SectionCard title="Risk distribution" subtitle="Configured risk bands" delay={0.12}>
          {trends.loading ? <ChartSkeleton height={230} /> : trendData ? <RiskDonut data={trendData.risk_distribution} /> : <ChartSkeleton height={230} />}
        </SectionCard>

        <SectionCard title="Churn by geography" subtitle="Modeled churn rate per region" delay={0.14}>
          {trends.loading ? <ChartSkeleton /> : trendData ? <BucketBarChart data={trendData.by_geography} color="#2e7dff" /> : <ChartSkeleton />}
        </SectionCard>

        <SectionCard title="Churn by age group" subtitle="Modeled churn rate per age band" delay={0.16}>
          {trends.loading ? <ChartSkeleton /> : trendData ? <BucketBarChart data={trendData.by_age_group} color="#22d3ee" /> : <ChartSkeleton />}
        </SectionCard>

        <SectionCard title="Churn by gender" delay={0.18}>
          {trends.loading ? <ChartSkeleton /> : trendData ? <BucketBarChart data={trendData.by_gender} color="#8b5cf6" /> : <ChartSkeleton />}
        </SectionCard>

        <SectionCard title="Churn by account balance" delay={0.2}>
          {trends.loading ? <ChartSkeleton /> : trendData ? <BucketBarChart data={trendData.by_balance_band} color="#fbbf24" /> : <ChartSkeleton />}
        </SectionCard>

        <SectionCard title="Customer tenure analysis" delay={0.22}>
          {trends.loading ? <ChartSkeleton /> : trendData ? <BucketBarChart data={trendData.by_tenure} color="#34d399" /> : <ChartSkeleton />}
        </SectionCard>
      </div>

      <SectionCard
        title="Highest churn probability"
        subtitle="Ranked by the latest calibrated probability"
        className="mt-6"
        action={
          <Link to="/customers?sort=churn_probability" className="btn-ghost !py-2 text-xs">
            View all customers <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        }
        delay={0.24}
      >
        {topRisk.error && <ErrorState message={topRisk.error} onRetry={topRisk.reload} />}
        {!topRisk.error && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse">
              <thead>
                <tr>
                  <th className="table-head">Customer</th>
                  <th className="table-head">Geography</th>
                  <th className="table-head">Balance</th>
                  <th className="table-head">Products</th>
                  <th className="table-head">Churn probability</th>
                  <th className="table-head">Risk</th>
                  <th className="table-head">Scored</th>
                </tr>
              </thead>
              <tbody>
                {topRisk.loading &&
                  Array.from({ length: 5 }).map((_, index) => (
                    <tr key={index}>
                      <td className="table-cell" colSpan={7}>
                        <div className="skeleton h-6 w-full" />
                      </td>
                    </tr>
                  ))}
                {topRisk.data?.items.map((customer) => (
                  <tr key={customer.id} className="transition hover:bg-white/[0.03]">
                    <td className="table-cell">
                      <Link to={`/customers/${customer.id}`} className="font-medium text-slate-100 hover:text-aqua-300">
                        {customer.full_name}
                      </Link>
                      <p className="text-[11px] text-slate-500">{customer.customer_ref}</p>
                    </td>
                    <td className="table-cell">{customer.geography}</td>
                    <td className="table-cell">{currency(customer.balance, true)}</td>
                    <td className="table-cell">{customer.num_products}</td>
                    <td className="table-cell">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-24 overflow-hidden rounded-full bg-white/10">
                          <div className="h-full rounded-full bg-gradient-to-r from-electric-500 to-rose-400" style={{ width: `${Math.min((customer.churn_probability ?? 0) * 100, 100)}%` }} />
                        </div>
                        <span className="text-xs font-semibold text-white">{customer.churn_probability !== null && customer.churn_probability !== undefined ? percent(customer.churn_probability) : "—"}</span>
                      </div>
                    </td>
                    <td className="table-cell"><RiskBadge level={customer.risk_level} score={customer.risk_score} /></td>
                    <td className="table-cell text-xs text-slate-500">{relativeTime(customer.last_predicted_at)}</td>
                  </tr>
                ))}
                {!topRisk.loading && topRisk.data?.items.length === 0 && (
                  <tr>
                    <td colSpan={7} className="table-cell">
                      <EmptyState title="No scored customers" description="Use the prediction page to score the first customer." icon={<AlertTriangle className="h-5 w-5" />} />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-4 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1.5"><Banknote className="h-3.5 w-3.5" /> Balances shown in EUR</span>
          <span className="inline-flex items-center gap-1.5"><Download className="h-3.5 w-3.5" /> CSV export available on the customers page</span>
        </div>
      </SectionCard>
    </div>
  );
}
