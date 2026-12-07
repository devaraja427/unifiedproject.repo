import { motion } from "framer-motion";
import { LogOut, ShieldHalf, X } from "lucide-react";
import { NavLink } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { initials, titleCase } from "../../utils/format";
import { navigation } from "./navigation";

export function Sidebar({
  open,
  onClose,
  unreadAlerts,
}: {
  open: boolean;
  onClose: () => void;
  unreadAlerts: number;
}) {
  const { user, logout, hasRole } = useAuth();

  const content = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-5 pb-5 pt-6">
        <NavLink to="/dashboard" className="flex items-center gap-3" onClick={onClose}>
          <span className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-electric-500 to-aqua-400 shadow-glow">
            <ShieldHalf className="h-5 w-5 text-navy-950" strokeWidth={2.2} />
          </span>
          <span>
            <span className="block font-display text-[15px] font-semibold leading-tight text-white">BankGuard AI</span>
            <span className="block text-[10px] uppercase tracking-[0.22em] text-aqua-400">churn intelligence</span>
          </span>
        </NavLink>
        <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 lg:hidden" aria-label="Close navigation">
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 pb-6">
        {navigation.map((group) => {
          const items = group.items.filter((item) => hasRole(item.minRole));
          if (!items.length) return null;
          return (
            <div key={group.title}>
              <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-600">{group.title}</p>
              <ul className="space-y-1">
                {items.map((item) => (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      onClick={onClose}
                      className={({ isActive }) =>
                        `group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
                          isActive
                            ? "bg-gradient-to-r from-electric-500/20 to-aqua-400/[0.06] text-white"
                            : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-200"
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && (
                            <motion.span
                              layoutId="nav-active"
                              className="absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-gradient-to-b from-electric-400 to-aqua-400"
                            />
                          )}
                          <item.icon className={`h-[18px] w-[18px] ${isActive ? "text-aqua-300" : "text-slate-500 group-hover:text-slate-300"}`} strokeWidth={1.8} />
                          <span className="flex-1">{item.label}</span>
                          {item.badge === "alerts" && unreadAlerts > 0 && (
                            <span className="rounded-full bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">{unreadAlerts}</span>
                          )}
                        </>
                      )}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-white/[0.06] p-3">
        <div className="flex items-center gap-3 rounded-xl bg-white/[0.03] p-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-electric-500/30 to-aqua-400/20 text-xs font-bold text-aqua-200">
            {initials(user?.full_name ?? "BG")}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-100">{user?.full_name}</p>
            <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500">{titleCase(user?.role ?? "viewer")}</p>
          </div>
          <button type="button" onClick={logout} className="rounded-lg p-1.5 text-slate-500 hover:bg-white/5 hover:text-rose-300" aria-label="Sign out">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-3 px-1 text-[10px] leading-relaxed text-slate-600">
          Demo portfolio · synthetic data · not for real credit decisions
        </p>
      </div>
    </div>
  );

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[264px] border-r border-white/[0.06] bg-navy-950/70 backdrop-blur-xl lg:block">
        {content}
      </aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-navy-950/80 backdrop-blur-sm" onClick={onClose} />
          <motion.aside
            initial={{ x: -280 }}
            animate={{ x: 0 }}
            exit={{ x: -280 }}
            transition={{ type: "spring", stiffness: 300, damping: 32 }}
            className="relative h-full w-[280px] border-r border-white/10 bg-navy-950"
          >
            {content}
          </motion.aside>
        </div>
      )}
    </>
  );
}
