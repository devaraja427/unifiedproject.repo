import { riskStyles } from "../../utils/format";
import type { RiskLevel } from "../../types";

export function RiskGauge({
  score,
  level,
  size = 190,
  caption = "risk score",
}: {
  score: number;
  level?: RiskLevel | null;
  size?: number;
  caption?: string;
}) {
  const style = riskStyles[level ?? "low"] ?? riskStyles.low;
  const radius = 70;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, score));
  const offset = circumference * (1 - clamped / 100);
  return (
    <div className="relative inline-flex flex-col items-center" style={{ width: size }}>
      <svg viewBox="0 0 180 180" width={size} height={size} role="img" aria-label={`${caption}: ${clamped}`}>
        <defs>
          <linearGradient id="gaugeGradient" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#2e7dff" />
            <stop offset="100%" stopColor={style.hex} />
          </linearGradient>
        </defs>
        <circle cx="90" cy="90" r={radius} fill="none" stroke="rgba(148,163,184,0.12)" strokeWidth="12" />
        <circle
          cx="90"
          cy="90"
          r={radius}
          fill="none"
          stroke="url(#gaugeGradient)"
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform="rotate(-90 90 90)"
          style={{ transition: "stroke-dashoffset 900ms cubic-bezier(0.22,1,0.36,1)" }}
        />
        <circle cx="90" cy="90" r={radius - 22} fill="rgba(255,255,255,0.02)" />
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-3xl font-semibold text-white">{Math.round(clamped)}</span>
        <span className={`text-[10px] font-semibold uppercase tracking-[0.18em] ${style.text}`}>{style.label}</span>
        <span className="mt-0.5 text-[10px] uppercase tracking-[0.14em] text-slate-500">{caption}</span>
      </div>
    </div>
  );
}

export function ProbabilityBar({ value, level }: { value: number; level?: RiskLevel | null }) {
  const style = riskStyles[level ?? "low"] ?? riskStyles.low;
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="text-[11px] uppercase tracking-[0.14em] text-slate-500">churn probability</span>
        <span className="font-display text-sm font-semibold text-white">{(value * 100).toFixed(1)}%</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-white/[0.07]">
        <div
          className="h-full rounded-full transition-all duration-700"
          style={{ width: `${Math.min(value * 100, 100)}%`, background: `linear-gradient(90deg, #2e7dff, ${style.hex})` }}
        />
      </div>
    </div>
  );
}
