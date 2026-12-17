import { Loader2, ShieldAlert } from "lucide-react";
import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import type { Role } from "../../types";

export function ProtectedRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-navy-950 text-slate-400">
        <Loader2 className="h-7 w-7 animate-spin text-electric-400" />
        <p className="text-xs uppercase tracking-[0.2em]">Loading BankGuard AI</p>
      </div>
    );
  }
  if (!user) {
    return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  }
  return <Outlet />;
}

export function RoleGate({ minRole, children }: { minRole: Role; children: React.ReactNode }) {
  const { user, hasRole } = useAuth();
  if (!hasRole(minRole)) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="glass max-w-md p-8 text-center">
          <ShieldAlert className="mx-auto mb-3 h-8 w-8 text-amber-300" />
          <h2 className="font-display text-lg font-semibold text-white">Insufficient permissions</h2>
          <p className="mt-2 text-sm text-slate-400">
            This action requires the <span className="text-amber-300">{minRole}</span> role. Your current role is{" "}
            <span className="text-slate-200">{user?.role}</span>.
          </p>
          <Link to="/dashboard" className="btn-ghost mt-5">
            Back to dashboard
          </Link>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}
