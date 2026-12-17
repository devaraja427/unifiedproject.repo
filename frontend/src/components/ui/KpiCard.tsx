import { motion } from "framer-motion";
import { ArrowDownRight, ArrowUpRight, type LucideIcon } from "lucide-react";
import { Skeleton } from "./Skeleton";

interface KpiCardProps {
  label: string;
  value: string;
  icon: LucideIcon;
  hint?: string;
  delta?: number | null;
  tone?: "electric" | "aqua" | "rose" | "emerald" | "amber" | "violet";
  loading?: boolean;
  delay?: number;
}

const tones: Record<string, string> = {
  electric: "from-electric-500/25 to-electric-500/0 text-electric-400",
  aqua: "from-aqua-400/25 to-aqua-400/0 text-aqua-300",
  rose: "from-rose-500/25 to-rose-500/0 text-rose-300",
  emerald: "from-emerald-500/25 to-emerald-500/0 text-emerald-300",
  amber: "from-amber-500/25 to-amber-500/0 text-amber-300",
  violet: "from-violet-500/25 to-violet-500/0 text-violet-300",
};

export function KpiCard({ label, value, icon: Icon, hint, delta, tone = "electric", loading, delay = 0 }: KpiCardProps) {
  if (loading) {
    return (
      <div className="glass p-5">
        <Skeleton className="h-9 w-9 rounded-xl" />
        <Skeleton className="mt-4 h-3 w-24" />
        <Skeleton className="mt-2 h-7 w-32" />
      </div>
    );
  }
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay, ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ y: -3 }}
      className="glass glass-hover relative overflow-hidden p-5"
    >
      <div className={`pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-gradient-to-br ${tones[tone]} blur-2xl`} />
      <div className="flex items-start justify-between">
        <div className={`flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.06] ${tones[tone].split(" ").pop()}`}>
          <Icon className="h-4 w-4" strokeWidth={1.8} aria-hidden />
        </div>
        {typeof delta === "number" && (
          <span
            className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
              delta >= 0 ? "bg-emerald-400/10 text-emerald-300" : "bg-rose-400/10 text-rose-300"
            }`}
          >
            {delta >= 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
            {Math.abs(delta).toFixed(1)}%
          </span>
        )}
      </div>
      <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">{label}</p>
      <p className="mt-1 font-display text-2xl font-semibold text-white">{value}</p>
      {hint && <p className="mt-1 text-[11px] text-slate-500">{hint}</p>}
    </motion.div>
  );
}
