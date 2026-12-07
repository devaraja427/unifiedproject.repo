import { Bell, Menu, MessageSquareText, Search } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { initials, titleCase } from "../../utils/format";
import { routeTitles } from "./navigation";

export function Topbar({
  onMenu,
  unreadAlerts,
}: {
  onMenu: () => void;
  unreadAlerts: number;
}) {
  const { user } = useAuth();
  const location = useLocation();
  const title = routeTitles[location.pathname] ?? "BankGuard AI";

  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-navy-950/60 backdrop-blur-xl">
      <div className="flex items-center gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <button type="button" onClick={onMenu} className="rounded-lg p-2 text-slate-300 hover:bg-white/5 lg:hidden" aria-label="Open navigation">
          <Menu className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-sm font-semibold text-white sm:text-base">{title}</p>
          <p className="hidden text-[11px] text-slate-500 sm:block">
            {new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
            {" · "}Portfolio monitored in real time
          </p>
        </div>

        <Link to="/customers" className="hidden items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-slate-400 transition hover:border-white/20 hover:text-slate-200 md:flex">
          <Search className="h-3.5 w-3.5" />
          Search customers
          <kbd className="rounded border border-white/10 bg-white/[0.05] px-1.5 py-0.5 text-[10px] text-slate-500">/</kbd>
        </Link>

        <Link to="/chat" className="btn-ghost !px-2.5 !py-2" aria-label="Open AI assistant">
          <MessageSquareText className="h-4 w-4 text-aqua-300" />
          <span className="hidden text-xs sm:inline">Ask AI</span>
        </Link>

        <Link to="/alerts" className="relative rounded-xl border border-white/10 bg-white/[0.03] p-2.5 text-slate-300 transition hover:border-white/20" aria-label={`Alerts, ${unreadAlerts} unread`}>
          <Bell className="h-4 w-4" />
          {unreadAlerts > 0 && (
            <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white">
              {unreadAlerts > 99 ? "99+" : unreadAlerts}
            </span>
          )}
        </Link>

        <div className="hidden items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-1.5 sm:flex">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-electric-500/40 to-aqua-400/25 text-[10px] font-bold text-white">
            {initials(user?.full_name ?? "BG")}
          </span>
          <div className="leading-tight">
            <p className="max-w-[120px] truncate text-xs font-medium text-slate-200">{user?.full_name}</p>
            <p className="text-[9px] uppercase tracking-[0.14em] text-slate-500">{titleCase(user?.role ?? "viewer")}</p>
          </div>
        </div>
      </div>
    </header>
  );
}
