import {
  ArrowDown,
  ArrowUp,
  Download,
  Filter,
  Plus,
  Search,
  Users,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { PageHeader, SectionCard } from "../components/ui/Card";
import { RiskBadge } from "../components/ui/Badge";
import { Modal } from "../components/ui/Modal";
import { Pagination } from "../components/ui/Pagination";
import { EmptyState, ErrorState, TableSkeleton } from "../components/ui/Skeleton";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useApi, useDebouncedValue } from "../hooks/useApi";
import { apiError, customerApi, type CustomerQuery } from "../services/api";
import type { Customer } from "../types";
import { currency, number, percent, relativeTime } from "../utils/format";

const SORT_COLUMNS: { key: string; label: string; numeric?: boolean }[] = [
  { key: "name", label: "Customer" },
  { key: "age", label: "Age", numeric: true },
  { key: "geography", label: "Geography" },
  { key: "balance", label: "Balance", numeric: true },
  { key: "credit_score", label: "Credit", numeric: true },
  { key: "tenure", label: "Tenure", numeric: true },
  { key: "churn_probability", label: "Churn probability", numeric: true },
  { key: "risk_score", label: "Risk", numeric: true },
];

const emptyForm = {
  first_name: "",
  last_name: "",
  email: "",
  age: 35,
  gender: "Female",
  geography: "France",
  credit_score: 650,
  tenure: 3,
  balance: 45000,
  num_products: 2,
  has_credit_card: true,
  is_active_member: true,
  estimated_salary: 60000,
};

export function CustomersPage() {
  const { hasRole } = useAuth();
  const { push } = useToast();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [sortBy, setSortBy] = useState("id");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [geography, setGeography] = useState("");
  const [gender, setGender] = useState("");
  const [riskLevel, setRiskLevel] = useState("");
  const [activeOnly, setActiveOnly] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const debouncedSearch = useDebouncedValue(search, 350);

  const query: CustomerQuery = {
    q: debouncedSearch || undefined,
    page,
    page_size: pageSize,
    sort_by: sortBy,
    sort_dir: sortDir,
    geography: geography || undefined,
    gender: gender || undefined,
    risk_level: riskLevel || undefined,
    active_only: activeOnly || undefined,
  };

  const customers = useApi(() => customerApi.list(query), [debouncedSearch, page, pageSize, sortBy, sortDir, geography, gender, riskLevel, activeOnly]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, geography, gender, riskLevel, activeOnly, pageSize]);

  const toggleSort = (key: string) => {
    if (sortBy === key) {
      setSortDir((current) => (current === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(key);
      setSortDir(key === "churn_probability" || key === "risk_score" ? "desc" : "asc");
    }
    setPage(1);
  };

  const exportCsv = async () => {
    try {
      await customerApi.downloadExport({ q: debouncedSearch || undefined, geography: geography || undefined, gender: gender || undefined, risk_level: riskLevel || undefined });
      push("Customer export downloaded", "success");
    } catch (error) {
      push(apiError(error), "error");
    }
  };

  const submitCustomer = async () => {
    setSaving(true);
    setFormError(null);
    try {
      await customerApi.create({
        ...form,
        email: form.email || null,
        age: Number(form.age),
        credit_score: Number(form.credit_score),
        tenure: Number(form.tenure),
        balance: Number(form.balance),
        num_products: Number(form.num_products),
        estimated_salary: Number(form.estimated_salary),
      });
      push("Customer created. Score them to add a risk profile.", "success");
      setModalOpen(false);
      setForm(emptyForm);
      void customers.reload();
    } catch (error) {
      setFormError(apiError(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Customer management"
        title="Customer portfolio"
        subtitle="Search, filter and inspect the scored customer base. Risk columns come from the latest stored prediction."
        actions={
          <>
            <button type="button" onClick={exportCsv} className="btn-ghost">
              <Download className="h-4 w-4" /> Export CSV
            </button>
            {hasRole("analyst") && (
              <button type="button" onClick={() => setModalOpen(true)} className="btn-primary">
                <Plus className="h-4 w-4" /> New customer
              </button>
            )}
          </>
        }
      />

      <SectionCard className="mb-5" delay={0.02}>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-6">
          <div className="relative xl:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              className="input pl-9"
              placeholder="Search by name, reference or ID"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Search customers"
            />
          </div>
          <select className="input" value={geography} onChange={(event) => setGeography(event.target.value)} aria-label="Filter by geography">
            <option value="">All geographies</option>
            <option value="France">France</option>
            <option value="Germany">Germany</option>
            <option value="Spain">Spain</option>
          </select>
          <select className="input" value={gender} onChange={(event) => setGender(event.target.value)} aria-label="Filter by gender">
            <option value="">All genders</option>
            <option value="Male">Male</option>
            <option value="Female">Female</option>
          </select>
          <select className="input" value={riskLevel} onChange={(event) => setRiskLevel(event.target.value)} aria-label="Filter by risk level">
            <option value="">All risk levels</option>
            <option value="low">Low risk</option>
            <option value="medium">Medium risk</option>
            <option value="high">High risk</option>
          </select>
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-navy-950/70 px-3 py-2.5 text-xs text-slate-300">
            <input type="checkbox" checked={activeOnly} onChange={(event) => setActiveOnly(event.target.checked)} className="h-3.5 w-3.5 accent-aqua-400" />
            Active only
          </label>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <Filter className="h-3.5 w-3.5" />
            {customers.data ? `${number(customers.data.total)} customers match` : "Loading…"}
          </span>
          <label className="flex items-center gap-2">
            Rows per page
            <select className="rounded-lg border border-white/10 bg-navy-950/70 px-2 py-1 text-[11px]" value={pageSize} onChange={(event) => setPageSize(Number(event.target.value))}>
              {[10, 20, 50, 100].map((size) => (
                <option key={size} value={size}>{size}</option>
              ))}
            </select>
          </label>
        </div>
      </SectionCard>

      <SectionCard delay={0.06}>
        {customers.error && <ErrorState message={customers.error} onRetry={customers.reload} />}
        {customers.loading && <TableSkeleton rows={8} cols={7} />}
        {!customers.loading && !customers.error && customers.data && customers.data.items.length === 0 && (
          <EmptyState
            title="No customers match these filters"
            description="Try clearing the search or filters."
            icon={<Users className="h-5 w-5" />}
          />
        )}
        {!customers.loading && !customers.error && customers.data && customers.data.items.length > 0 && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] border-collapse">
                <thead>
                  <tr>
                    {SORT_COLUMNS.map((column) => (
                      <th key={column.key} className="table-head">
                        <button type="button" className="inline-flex items-center gap-1 hover:text-white" onClick={() => toggleSort(column.key)}>
                          {column.label}
                          {sortBy === column.key && (sortDir === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                        </button>
                      </th>
                    ))}
                    <th className="table-head">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {customers.data.items.map((customer: Customer) => (
                    <tr key={customer.id} className="group transition hover:bg-white/[0.03]">
                      <td className="table-cell">
                        <Link to={`/customers/${customer.id}`} className="font-medium text-slate-100 group-hover:text-aqua-300">
                          {customer.full_name}
                        </Link>
                        <p className="text-[11px] text-slate-500">{customer.customer_ref} · {customer.gender}</p>
                      </td>
                      <td className="table-cell">{customer.age}</td>
                      <td className="table-cell">{customer.geography}</td>
                      <td className="table-cell">{currency(customer.balance, true)}</td>
                      <td className="table-cell">{customer.credit_score}</td>
                      <td className="table-cell">{customer.tenure}y</td>
                      <td className="table-cell">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-white/10">
                            <div className="h-full rounded-full bg-gradient-to-r from-electric-500 to-rose-400" style={{ width: `${Math.min((customer.churn_probability ?? 0) * 100, 100)}%` }} />
                          </div>
                          <span className="text-xs font-semibold text-white">{customer.churn_probability !== null && customer.churn_probability !== undefined ? percent(customer.churn_probability) : "—"}</span>
                        </div>
                      </td>
                      <td className="table-cell"><RiskBadge level={customer.risk_level} score={customer.risk_score} /></td>
                      <td className="table-cell text-xs text-slate-500">
                        {customer.is_active_member ? <span className="text-emerald-300">Active</span> : <span className="text-slate-400">Inactive</span>}
                        <p className="mt-0.5 text-[10px] text-slate-600">{relativeTime(customer.last_predicted_at)}</p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={customers.data.page}
              pages={customers.data.pages}
              total={customers.data.total}
              pageSize={customers.data.page_size}
              onChange={setPage}
            />
          </>
        )}
      </SectionCard>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Add a customer"
        description="Synthetic demo customer. Score them afterwards to create a risk profile."
        width="max-w-2xl"
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="button" className="btn-primary" onClick={submitCustomer} disabled={saving}>
              {saving ? "Saving…" : "Create customer"}
            </button>
          </>
        }
      >
        {formError && <p className="mb-3 rounded-lg border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">{formError}</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label" htmlFor="first_name">First name</label><input id="first_name" className="input" value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} /></div>
          <div><label className="label" htmlFor="last_name">Last name</label><input id="last_name" className="input" value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} /></div>
          <div className="sm:col-span-2"><label className="label" htmlFor="email">Email (optional)</label><input id="email" type="email" className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          <div><label className="label" htmlFor="age">Age</label><input id="age" type="number" className="input" value={form.age} onChange={(e) => setForm({ ...form, age: Number(e.target.value) })} /></div>
          <div><label className="label" htmlFor="gender">Gender</label><select id="gender" className="input" value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}><option>Female</option><option>Male</option></select></div>
          <div><label className="label" htmlFor="geography">Geography</label><select id="geography" className="input" value={form.geography} onChange={(e) => setForm({ ...form, geography: e.target.value })}><option>France</option><option>Germany</option><option>Spain</option></select></div>
          <div><label className="label" htmlFor="credit_score">Credit score</label><input id="credit_score" type="number" className="input" value={form.credit_score} onChange={(e) => setForm({ ...form, credit_score: Number(e.target.value) })} /></div>
          <div><label className="label" htmlFor="tenure">Tenure (years)</label><input id="tenure" type="number" className="input" value={form.tenure} onChange={(e) => setForm({ ...form, tenure: Number(e.target.value) })} /></div>
          <div><label className="label" htmlFor="balance">Balance (EUR)</label><input id="balance" type="number" className="input" value={form.balance} onChange={(e) => setForm({ ...form, balance: Number(e.target.value) })} /></div>
          <div><label className="label" htmlFor="num_products">Products</label><input id="num_products" type="number" min={1} max={4} className="input" value={form.num_products} onChange={(e) => setForm({ ...form, num_products: Number(e.target.value) })} /></div>
          <div><label className="label" htmlFor="salary">Estimated salary</label><input id="salary" type="number" className="input" value={form.estimated_salary} onChange={(e) => setForm({ ...form, estimated_salary: Number(e.target.value) })} /></div>
          <label className="flex items-center gap-2 pt-5 text-xs text-slate-300"><input type="checkbox" checked={form.has_credit_card} onChange={(e) => setForm({ ...form, has_credit_card: e.target.checked })} className="accent-aqua-400" /> Has credit card</label>
          <label className="flex items-center gap-2 pt-5 text-xs text-slate-300"><input type="checkbox" checked={form.is_active_member} onChange={(e) => setForm({ ...form, is_active_member: e.target.checked })} className="accent-aqua-400" /> Active member</label>
        </div>
      </Modal>
    </div>
  );
}
