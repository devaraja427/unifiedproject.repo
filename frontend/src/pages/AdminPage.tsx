import { Activity, Database, Loader2, Plus, ShieldCheck, UserCog, Users } from "lucide-react";
import { useState } from "react";
import { PageHeader, SectionCard } from "../components/ui/Card";
import { Modal } from "../components/ui/Modal";
import { Pagination } from "../components/ui/Pagination";
import { EmptyState, ErrorState, LoadingBlock } from "../components/ui/Skeleton";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useApi } from "../hooks/useApi";
import { apiError, authApi, settingsApi } from "../services/api";
import type { Role } from "../types";
import { dateTime, number, titleCase } from "../utils/format";

export function AdminPage() {
  const { user } = useAuth();
  const { push } = useToast();
  const [page, setPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({ full_name: "", email: "", password: "", role: "viewer" as Role });

  const stats = useApi(() => settingsApi.adminStats(), []);
  const users = useApi(() => authApi.users(), []);
  const audit = useApi(() => settingsApi.auditLogs({ page, page_size: 15 }), [page]);

  const changeRole = async (id: number, role: Role) => {
    try {
      await authApi.updateRole(id, role);
      push("Role updated", "success");
      void users.reload();
    } catch (error) {
      push(apiError(error), "error");
    }
  };

  const toggleStatus = async (id: number) => {
    try {
      await authApi.toggleStatus(id);
      push("User status updated", "success");
      void users.reload();
    } catch (error) {
      push(apiError(error), "error");
    }
  };

  const createUser = async () => {
    setCreating(true);
    setFormError(null);
    try {
      await authApi.createUser(form);
      push("User created", "success");
      setModalOpen(false);
      setForm({ full_name: "", email: "", password: "", role: "viewer" });
      void users.reload();
      void stats.reload();
    } catch (error) {
      setFormError(apiError(error));
    } finally {
      setCreating(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="Admin console"
        subtitle="Manage users and roles, review the audit trail and inspect system counts. All administrative writes are recorded."
        actions={
          <button type="button" className="btn-primary" onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" /> New user
          </button>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Users", value: stats.data?.counts.users, icon: Users },
          { label: "Customers", value: stats.data?.counts.customers, icon: Database },
          { label: "Predictions", value: stats.data?.counts.predictions, icon: Activity },
          { label: "Unread alerts", value: stats.data?.counts.unread_alerts, icon: ShieldCheck },
        ].map((item) => (
          <div key={item.label} className="glass flex items-center gap-3 p-4">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.05] text-aqua-300"><item.icon className="h-4 w-4" /></span>
            <div>
              <p className="text-[10px] uppercase tracking-[0.14em] text-slate-500">{item.label}</p>
              <p className="font-display text-lg font-semibold text-white">{item.value !== undefined ? number(item.value) : "—"}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <SectionCard title="Users and roles" subtitle="Role changes take effect on the next request" className="xl:col-span-2" delay={0.02}>
          {users.error && <ErrorState message={users.error} onRetry={users.reload} />}
          {users.loading && <LoadingBlock />}
          {users.data && (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse">
                <thead><tr><th className="table-head">User</th><th className="table-head">Role</th><th className="table-head">Status</th><th className="table-head">Last login</th><th className="table-head">Actions</th></tr></thead>
                <tbody>
                  {users.data.map((row) => (
                    <tr key={row.id} className="hover:bg-white/[0.03]">
                      <td className="table-cell">
                        <p className="font-medium text-slate-100">{row.full_name}{row.id === user?.id && <span className="ml-2 text-[10px] text-aqua-300">you</span>}</p>
                        <p className="text-[11px] text-slate-500">{row.email}</p>
                      </td>
                      <td className="table-cell">
                        <select
                          className="rounded-lg border border-white/10 bg-navy-950/70 px-2 py-1 text-[11px] text-slate-200"
                          value={row.role}
                          disabled={row.id === user?.id}
                          onChange={(event) => void changeRole(row.id, event.target.value as Role)}
                          aria-label={`Role for ${row.full_name}`}
                        >
                          <option value="viewer">Viewer</option>
                          <option value="analyst">Analyst</option>
                          <option value="admin">Admin</option>
                        </select>
                      </td>
                      <td className="table-cell">{row.is_active ? <span className="text-emerald-300">Active</span> : <span className="text-rose-300">Disabled</span>}</td>
                      <td className="table-cell text-xs text-slate-500">{row.last_login_at ? dateTime(row.last_login_at) : "never"}</td>
                      <td className="table-cell">
                        <button type="button" className="btn-ghost !px-2.5 !py-1.5 text-[11px]" onClick={() => void toggleStatus(row.id)} disabled={row.id === user?.id}>
                          <UserCog className="h-3.5 w-3.5" /> {row.is_active ? "Disable" : "Enable"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>

        <SectionCard title="System" delay={0.05}>
          {stats.loading && <LoadingBlock />}
          {stats.data && (
            <div className="space-y-2 text-xs text-slate-400">
              {[
                ["Environment", stats.data.environment],
                ["Database", stats.data.database.dialect],
                ["Active model", stats.data.active_model.version ?? "—"],
                ["Model trained", stats.data.active_model.trained_at ? dateTime(stats.data.active_model.trained_at) : "—"],
                ["Server time", dateTime(stats.data.server_time)],
              ].map(([label, value]) => (
                <div key={String(label)} className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.06] px-3 py-2">
                  <span>{label}</span>
                  <span className="max-w-[60%] truncate text-right font-mono text-[11px] text-slate-200">{String(value)}</span>
                </div>
              ))}
              <div className="pt-2">
                <p className="mb-1 text-[10px] uppercase tracking-[0.14em] text-slate-500">Roles</p>
                {Object.entries(stats.data.roles).map(([role, count]) => (
                  <div key={role} className="flex items-center justify-between py-1"><span>{titleCase(role)}</span><span className="text-slate-200">{count}</span></div>
                ))}
              </div>
            </div>
          )}
        </SectionCard>
      </div>

      <SectionCard title="Audit log" subtitle="Newest administrative and analyst actions" className="mt-5" delay={0.08}>
        {audit.error && <ErrorState message={audit.error} onRetry={audit.reload} />}
        {audit.loading && <LoadingBlock />}
        {audit.data && audit.data.items.length === 0 && <EmptyState title="No audit entries" />}
        {audit.data && audit.data.items.length > 0 && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse">
                <thead><tr><th className="table-head">When</th><th className="table-head">Action</th><th className="table-head">Entity</th><th className="table-head">User</th><th className="table-head">IP</th><th className="table-head">Details</th></tr></thead>
                <tbody>
                  {audit.data.items.map((row) => (
                    <tr key={row.id}>
                      <td className="table-cell text-xs">{dateTime(row.created_at)}</td>
                      <td className="table-cell font-mono text-[11px] text-aqua-200">{row.action}</td>
                      <td className="table-cell text-xs">{row.entity_type}{row.entity_id ? ` #${row.entity_id}` : ""}</td>
                      <td className="table-cell text-xs">{row.user_id ?? "system"}</td>
                      <td className="table-cell text-xs text-slate-500">{row.ip_address ?? "—"}</td>
                      <td className="table-cell max-w-[280px] truncate text-[10px] text-slate-500">{row.details ? JSON.stringify(row.details) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={audit.data.page} pages={audit.data.pages} total={audit.data.total} pageSize={audit.data.page_size} onChange={setPage} />
          </>
        )}
      </SectionCard>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create user"
        description="New users can sign in immediately with the provided password."
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="button" className="btn-primary" onClick={createUser} disabled={creating}>{creating ? <Loader2 className="h-4 w-4 animate-spin" /> : "Create user"}</button>
          </>
        }
      >
        {formError && <p className="mb-3 rounded-lg border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">{formError}</p>}
        <div className="space-y-3">
          <div><label className="label" htmlFor="new_name">Full name</label><input id="new_name" className="input" value={form.full_name} onChange={(event) => setForm({ ...form, full_name: event.target.value })} /></div>
          <div><label className="label" htmlFor="new_email">Email</label><input id="new_email" type="email" className="input" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></div>
          <div><label className="label" htmlFor="new_password">Temporary password</label><input id="new_password" type="password" className="input" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} /></div>
          <div><label className="label" htmlFor="new_role">Role</label><select id="new_role" className="input" value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value as Role })}><option value="viewer">Viewer</option><option value="analyst">Analyst</option><option value="admin">Admin</option></select></div>
        </div>
      </Modal>
    </div>
  );
}
