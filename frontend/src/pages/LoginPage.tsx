import { motion } from "framer-motion";
import {
  ArrowRight,
  BrainCircuit,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { HeroVisual } from "../components/three/Scene";
import { useAuth } from "../context/AuthContext";
import { apiError } from "../services/api";

const DEMO_ACCOUNTS = [
  { label: "Admin", email: "admin@bankguard.ai", password: "Admin@12345" },
  { label: "Analyst", email: "analyst@bankguard.ai", password: "Analyst@12345" },
  { label: "Viewer", email: "viewer@bankguard.ai", password: "Viewer@12345" },
];

export function LoginPage() {
  const { user, login, register, loading } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!loading && user) {
    return <Navigate to="/dashboard" replace />;
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === "login") {
        await login(email.trim(), password);
      } else {
        await register(email.trim(), password, fullName.trim());
      }
      const next = params.get("next");
      navigate(next && next.startsWith("/") ? next : "/dashboard", { replace: true });
    } catch (err) {
      setError(apiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="absolute inset-0 bg-navy-950" />
      <div className="absolute inset-0 bg-grid-fade" />
      <div className="absolute -left-40 top-1/3 h-[420px] w-[420px] rounded-full bg-electric-500/10 blur-[120px]" />
      <div className="absolute -right-32 bottom-0 h-[380px] w-[380px] rounded-full bg-aqua-400/10 blur-[110px]" />

      <div className="relative mx-auto grid min-h-screen w-full max-w-6xl items-center gap-10 px-5 py-10 lg:grid-cols-2 lg:gap-16">
        <motion.div
          initial={{ opacity: 0, x: -18 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.6 }}
          className="order-2 lg:order-1"
        >
          <div className="mb-8 flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-electric-500 to-aqua-400 shadow-glow">
              <ShieldCheck className="h-5 w-5 text-navy-950" strokeWidth={2.2} />
            </span>
            <div>
              <p className="font-display text-lg font-semibold text-white">BankGuard AI</p>
              <p className="text-[10px] uppercase tracking-[0.24em] text-aqua-400">churn intelligence platform</p>
            </div>
          </div>

          <h1 className="font-display text-3xl font-semibold leading-tight text-white sm:text-4xl">
            Know who is about to leave.
            <br />
            <span className="gradient-text">Act before they do.</span>
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-400">
            XGBoost churn probabilities, calibrated risk scores and SHAP explanations over your whole
            banking portfolio — with a grounded AI assistant that cites the data it used.
          </p>

          <ul className="mt-7 space-y-3 text-sm text-slate-300">
            {[
              { icon: BrainCircuit, text: "Explainable XGBoost + SHAP for every customer" },
              { icon: Sparkles, text: "Local Qwen assistant with retrieval-grounded answers" },
              { icon: ShieldCheck, text: "JWT auth, role-based access and a full audit trail" },
            ].map((item) => (
              <li key={item.text} className="flex items-center gap-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.05] text-aqua-300">
                  <item.icon className="h-4 w-4" />
                </span>
                {item.text}
              </li>
            ))}
          </ul>

          <div className="mt-6 max-w-md">
            <HeroVisual />
          </div>

          <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-slate-500">
            <span className="rounded-full border border-white/10 px-2.5 py-1">Demo portfolio · synthetic data</span>
            <span className="rounded-full border border-white/10 px-2.5 py-1">Not for real credit decisions</span>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 22 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.1 }}
          className="order-1 lg:order-2"
        >
          <div className="glass-strong mx-auto w-full max-w-md p-7">
            <div className="mb-6 grid grid-cols-2 gap-1 rounded-xl bg-white/[0.04] p-1">
              {(["login", "register"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setMode(tab);
                    setError(null);
                  }}
                  className={`rounded-lg py-2 text-xs font-semibold uppercase tracking-[0.14em] transition ${
                    mode === tab ? "bg-gradient-to-r from-electric-500/30 to-aqua-400/20 text-white" : "text-slate-500 hover:text-slate-300"
                  }`}
                >
                  {tab === "login" ? "Sign in" : "Create account"}
                </button>
              ))}
            </div>

            <h2 className="font-display text-xl font-semibold text-white">
              {mode === "login" ? "Welcome back" : "Join the pilot"}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {mode === "login"
                ? "Sign in to monitor portfolio churn risk."
                : "Self-service accounts are created with read-only viewer access."}
            </p>

            {params.get("expired") && mode === "login" && (
              <p className="mt-4 rounded-lg border border-amber-400/20 bg-amber-400/[0.06] px-3 py-2 text-xs text-amber-200">
                Your session expired. Please sign in again.
              </p>
            )}

            <form onSubmit={submit} className="mt-5 space-y-4">
              {mode === "register" && (
                <div>
                  <label htmlFor="fullName" className="label">
                    Full name
                  </label>
                  <div className="relative">
                    <UserIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <input
                      id="fullName"
                      className="input pl-9"
                      value={fullName}
                      onChange={(event) => setFullName(event.target.value)}
                      placeholder="Asha Menon"
                      required
                      minLength={2}
                      autoComplete="name"
                    />
                  </div>
                </div>
              )}
              <div>
                <label htmlFor="email" className="label">
                  Work email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    id="email"
                    type="email"
                    className="input pl-9"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@bank.com"
                    required
                    autoComplete="email"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="password" className="label">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    className="input px-9"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="At least 8 characters"
                    required
                    minLength={mode === "register" ? 8 : 1}
                    autoComplete={mode === "login" ? "current-password" : "new-password"}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <p role="alert" className="rounded-lg border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                  {error}
                </p>
              )}

              <button type="submit" disabled={submitting} className="btn-primary w-full">
                {submitting ? "Please wait…" : mode === "login" ? "Sign in securely" : "Create viewer account"}
                {!submitting && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>

            <div className="mt-6 border-t border-white/[0.07] pt-4">
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">Demo accounts</p>
              <div className="flex flex-wrap gap-2">
                {DEMO_ACCOUNTS.map((account) => (
                  <button
                    key={account.label}
                    type="button"
                    onClick={() => {
                      setMode("login");
                      setEmail(account.email);
                      setPassword(account.password);
                      setError(null);
                    }}
                    className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-slate-300 transition hover:border-aqua-400/40 hover:text-white"
                  >
                    {account.label}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-slate-600">
                Demo credentials are documented in the README and only exist in the seeded development database.
              </p>
            </div>
          </div>

          <p className="mt-5 text-center text-xs text-slate-500">
            Need the overview?{" "}
            <Link to="/dashboard" className="text-aqua-300 hover:underline">
              Go to dashboard
            </Link>
          </p>
        </motion.div>
      </div>
    </div>
  );
}
