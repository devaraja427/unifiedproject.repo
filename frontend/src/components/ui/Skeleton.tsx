import type { ReactNode } from "react";
import { AlertTriangle, Inbox, Loader2, RefreshCw } from "lucide-react";

export function Skeleton({ className = "", style }: { className?: string; style?: React.CSSProperties }) {
  return <div className={`skeleton ${className}`} style={style} aria-hidden />;
}

export function TableSkeleton({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="space-y-2" aria-label="Loading table">
      {Array.from({ length: rows }).map((_, row) => (
        <div key={row} className="grid gap-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {Array.from({ length: cols }).map((__, col) => (
            <Skeleton key={col} className="h-9" />
          ))}
        </div>
      ))}
    </div>
  );
}

export function ChartSkeleton({ height = 240 }: { height?: number }) {
  return <Skeleton className="w-full" style={{ height }} />;
}

export function LoadingBlock({ label = "Loading data" }: { label?: string }) {
  return (
    <div className="flex min-h-[160px] flex-col items-center justify-center gap-3 text-slate-400">
      <Loader2 className="h-6 w-6 animate-spin text-electric-400" />
      <p className="text-xs uppercase tracking-[0.18em]">{label}</p>
    </div>
  );
}

export function EmptyState({
  title = "Nothing to show yet",
  description,
  action,
  icon,
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex min-h-[180px] flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-6 py-10 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white/[0.05] text-slate-400">
        {icon ?? <Inbox className="h-5 w-5" />}
      </div>
      <div>
        <p className="font-medium text-slate-200">{title}</p>
        {description && <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex min-h-[160px] flex-col items-center justify-center gap-3 rounded-xl border border-rose-500/20 bg-rose-500/[0.04] px-6 py-8 text-center">
      <AlertTriangle className="h-6 w-6 text-rose-400" />
      <p className="max-w-md text-sm text-rose-200">{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn-ghost !py-2 text-xs">
          <RefreshCw className="h-3.5 w-3.5" /> Retry
        </button>
      )}
    </div>
  );
}
