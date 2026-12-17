import { AlertTriangle, Bell, BellOff, CheckCheck, RefreshCw, ShieldAlert } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { SeverityBadge } from "../components/ui/Badge";
import { PageHeader, SectionCard } from "../components/ui/Card";
import { Pagination } from "../components/ui/Pagination";
import { EmptyState, ErrorState, TableSkeleton } from "../components/ui/Skeleton";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useApi } from "../hooks/useApi";
import { alertApi, apiError } from "../services/api";
import type { Alert } from "../types";
import { dateTime, number, relativeTime, titleCase } from "../utils/format";

const SEVERITIES = ["", "critical", "high", "warning", "info"];
const CATEGORIES = [
  "",
  "high_churn_probability",
  "new_high_risk",
  "activity_change",
  "model_degradation",
  "prediction_failure",
];

export function AlertsPage() {
  const { hasRole } = useAuth();
  const { push } = useToast();
  const [page, setPage] = useState(1);
  const [severity, setSeverity] = useState("");
  const [category, setCategory] = useState("");
  const [readState, setReadState] = useState<"" | "unread" | "read">("unread");

  const alerts = useApi(
    () => alertApi.list({ page, page_size: 12, severity: severity || undefined, category: category || undefined, is_read: readState === "" ? undefined : readState === "read" }),
    [page, severity, category, readState],
  );

  const markRead = async (alert: Alert) => {
    try {
      await alertApi.update(alert.id, true);
      push("Alert acknowledged", "success");
      void alerts.reload();
    } catch (error) {
      push(apiError(error), "error");
    }
  };

  const markAll = async () => {
    try {
      const result = await alertApi.readAll();
      push(`${result.updated} alerts marked as read`, "success");
      void alerts.reload();
    } catch (error) {
      push(apiError(error), "error");
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Monitoring"
        title="Alerts center"
        subtitle="Alerts are raised when predictions cross configured thresholds, when risk increases materially, or when the model fails a guardrail check."
        actions={
          <>
            <button type="button" className="btn-ghost" onClick={() => alerts.reload()}>
              <RefreshCw className={`h-4 w-4 ${alerts.loading ? "animate-spin" : ""}`} /> Refresh
            </button>
            {hasRole("analyst") && (
              <button type="button" className="btn-primary" onClick={markAll}>
                <CheckCheck className="h-4 w-4" /> Mark all read
              </button>
            )}
          </>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Total alerts", value: alerts.data?.total ?? 0 },
          { label: "Unread", value: readState === "unread" ? alerts.data?.total ?? 0 : "—" },
          { label: "Severity filter", value: severity ? titleCase(severity) : "All" },
          { label: "Category filter", value: category ? titleCase(category) : "All" },
        ].map((item) => (
          <div key={item.label} className="glass p-4">
            <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500">{item.label}</p>
            <p className="mt-1 font-display text-lg font-semibold text-white">{typeof item.value === "number" ? number(item.value) : item.value}</p>
          </div>
        ))}
      </div>

      <SectionCard className="mb-5" delay={0.02}>
        <div className="grid gap-3 sm:grid-cols-3">
          <select className="input" value={severity} onChange={(event) => { setSeverity(event.target.value); setPage(1); }} aria-label="Filter by severity">
            {SEVERITIES.map((value) => <option key={value || "all"} value={value}>{value ? titleCase(value) : "All severities"}</option>)}
          </select>
          <select className="input" value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }} aria-label="Filter by category">
            {CATEGORIES.map((value) => <option key={value || "all"} value={value}>{value ? titleCase(value) : "All categories"}</option>)}
          </select>
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-white/[0.04] p-1">
            {([["unread", "Unread"], ["read", "Read"], ["", "All"]] as const).map(([value, label]) => (
              <button key={label} type="button" onClick={() => { setReadState(value); setPage(1); }} className={`rounded-lg py-1.5 text-xs font-semibold ${readState === value ? "bg-electric-500/25 text-white" : "text-slate-500"}`}>{label}</button>
            ))}
          </div>
        </div>
      </SectionCard>

      <SectionCard delay={0.05}>
        {alerts.error && <ErrorState message={alerts.error} onRetry={alerts.reload} />}
        {alerts.loading && <TableSkeleton rows={6} cols={4} />}
        {!alerts.loading && alerts.data?.items.length === 0 && (
          <EmptyState icon={<BellOff className="h-5 w-5" />} title="No alerts match these filters" description="Try switching to all alerts or clearing the filters." />
        )}
        <div className="space-y-2">
          {alerts.data?.items.map((alert) => (
            <div key={alert.id} className={`rounded-xl border p-4 transition ${alert.is_read ? "border-white/[0.06] bg-white/[0.015]" : "border-white/10 bg-white/[0.04]"}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${alert.severity === "critical" ? "bg-rose-500/15 text-rose-300" : alert.severity === "high" ? "bg-orange-500/15 text-orange-300" : "bg-sky-500/15 text-sky-300"}`}>
                    {alert.severity === "critical" ? <ShieldAlert className="h-4 w-4" /> : alert.severity === "high" ? <AlertTriangle className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
                  </span>
                  <div>
                    <p className={`text-sm ${alert.is_read ? "text-slate-300" : "font-semibold text-white"}`}>{alert.title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-400">{alert.description}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] text-slate-500">
                      <SeverityBadge severity={alert.severity} />
                      <span className="badge border-white/10 bg-white/5 text-slate-400">{titleCase(alert.category)}</span>
                      {alert.customer_id && <Link to={`/customers/${alert.customer_id}`} className="text-aqua-300 hover:underline">{alert.customer_ref ?? `Customer ${alert.customer_id}`}</Link>}
                      <span title={dateTime(alert.created_at)}>{relativeTime(alert.created_at)}</span>
                    </div>
                  </div>
                </div>
                {!alert.is_read && hasRole("analyst") && (
                  <button type="button" onClick={() => void markRead(alert)} className="btn-ghost !px-2.5 !py-1.5 text-[11px]">
                    <CheckCheck className="h-3.5 w-3.5" /> Mark read
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
        {alerts.data && alerts.data.total > 0 && (
          <Pagination page={alerts.data.page} pages={alerts.data.pages} total={alerts.data.total} pageSize={alerts.data.page_size} onChange={setPage} />
        )}
      </SectionCard>
    </div>
  );
}
