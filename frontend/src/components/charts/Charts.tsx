import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Bucket, ShapFactor, TrendPoint } from "../../types";
import { chartColors, riskStyles, titleCase } from "../../utils/format";

const axisStyle = { fontSize: 11, fill: chartColors.axis } as const;

export function ChartTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-white/10 bg-navy-900/95 px-3 py-2 text-xs shadow-card backdrop-blur">
      {label !== undefined && <p className="mb-1 font-semibold text-slate-200">{label}</p>}
      {payload.map((entry: any) => (
        <p key={entry.dataKey ?? entry.name} className="flex items-center gap-2 text-slate-300">
          <span className="h-2 w-2 rounded-full" style={{ background: entry.color ?? entry.fill }} />
          <span className="text-slate-400">{titleCase(String(entry.name ?? entry.dataKey))}:</span>
          <span className="font-medium text-white">
            {typeof entry.value === "number" ? Number(entry.value).toFixed(entry.value < 1 ? 3 : 1) : entry.value}
          </span>
        </p>
      ))}
    </div>
  );
}

export function ChurnTrendChart({ data }: { data: TrendPoint[] }) {
  const chartData = data.map((point) => ({
    period: point.period,
    "Modeled churn rate": Number((point.churn_rate * 100).toFixed(1)),
    "Avg churn probability": Number((point.avg_probability * 100).toFixed(1)),
    "High-risk customers": point.high_risk,
  }));
  return (
    <ResponsiveContainer width="100%" height={280}>
      <AreaChart data={chartData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
        <defs>
          <linearGradient id="churnGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={chartColors.electric} stopOpacity={0.5} />
            <stop offset="100%" stopColor={chartColors.electric} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke={chartColors.grid} vertical={false} />
        <XAxis dataKey="period" tick={axisStyle} axisLine={false} tickLine={false} />
        <YAxis tick={axisStyle} axisLine={false} tickLine={false} unit="%" />
        <Tooltip content={<ChartTooltip />} />
        <Legend wrapperStyle={{ fontSize: 11, color: chartColors.axis }} />
        <Area type="monotone" dataKey="Modeled churn rate" stroke={chartColors.electric} strokeWidth={2} fill="url(#churnGradient)" />
        <Line type="monotone" dataKey="Avg churn probability" stroke={chartColors.aqua} strokeWidth={2} dot={false} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function ChurnVsRetainedChart({ data }: { data: { churned: number; retained: number; unscored: number } }) {
  const chartData = [
    { name: "Retained", value: data.retained, color: chartColors.emerald },
    { name: "Predicted churn", value: data.churned, color: chartColors.rose },
    ...(data.unscored ? [{ name: "Unscored", value: data.unscored, color: "#475569" }] : []),
  ];
  const total = chartData.reduce((sum, item) => sum + item.value, 0);
  return (
    <div className="relative">
      <ResponsiveContainer width="100%" height={240}>
        <PieChart>
          <Pie data={chartData} dataKey="value" nameKey="name" innerRadius={64} outerRadius={92} paddingAngle={3} stroke="none">
            {chartData.map((entry) => (
              <Cell key={entry.name} fill={entry.color} />
            ))}
          </Pie>
          <Tooltip content={<ChartTooltip />} />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pt-1">
        <span className="font-display text-2xl font-semibold text-white">{total}</span>
        <span className="text-[10px] uppercase tracking-[0.18em] text-slate-500">customers</span>
      </div>
      <div className="mt-2 flex flex-wrap justify-center gap-3 text-xs text-slate-400">
        {chartData.map((item) => (
          <span key={item.name} className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ background: item.color }} />
            {item.name} · {item.value}
          </span>
        ))}
      </div>
    </div>
  );
}

export function BucketBarChart({
  data,
  color = chartColors.aqua,
  height = 240,
  metric = "churn_rate",
  horizontal = false,
}: {
  data: Bucket[];
  color?: string;
  height?: number;
  metric?: "churn_rate" | "avg_probability" | "total";
  horizontal?: boolean;
}) {
  const chartData = data.map((bucket) => ({
    label: bucket.label,
    value: metric === "total" ? bucket.total : Number((bucket[metric] * 100).toFixed(1)),
    total: bucket.total,
    churned: bucket.churned,
  }));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart
        data={chartData}
        layout={horizontal ? "vertical" : "horizontal"}
        margin={{ top: 8, right: 16, left: horizontal ? 8 : -20, bottom: 0 }}
      >
        <CartesianGrid stroke={chartColors.grid} vertical={horizontal} horizontal={!horizontal} />
        {horizontal ? (
          <>
            <XAxis type="number" tick={axisStyle} axisLine={false} tickLine={false} unit={metric === "total" ? "" : "%"} />
            <YAxis type="category" dataKey="label" tick={axisStyle} axisLine={false} tickLine={false} width={110} />
          </>
        ) : (
          <>
            <XAxis dataKey="label" tick={axisStyle} axisLine={false} tickLine={false} interval={0} />
            <YAxis tick={axisStyle} axisLine={false} tickLine={false} unit={metric === "total" ? "" : "%"} />
          </>
        )}
        <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
        <Bar dataKey="value" name={metric === "total" ? "customers" : metric} fill={color} radius={horizontal ? [0, 6, 6, 0] : [6, 6, 0, 0]} maxBarSize={38} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function RiskDonut({ data }: { data: Bucket[] }) {
  const order = ["Low", "Medium", "High"];
  const chartData = [...data]
    .sort((a, b) => order.indexOf(titleCase(a.label)) - order.indexOf(titleCase(b.label)))
    .map((bucket) => ({
      name: titleCase(bucket.label),
      value: bucket.total,
      color: riskStyles[bucket.label.toLowerCase()]?.hex ?? chartColors.violet,
    }));
  return (
    <ResponsiveContainer width="100%" height={230}>
      <PieChart>
        <Pie data={chartData} dataKey="value" nameKey="name" innerRadius={58} outerRadius={88} paddingAngle={3} stroke="none">
          {chartData.map((entry) => (
            <Cell key={entry.name} fill={entry.color} />
          ))}
        </Pie>
        <Tooltip content={<ChartTooltip />} />
        <Legend wrapperStyle={{ fontSize: 11, color: chartColors.axis }} />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function ShapContributionChart({ factors, height = 260 }: { factors: ShapFactor[]; height?: number }) {
  const chartData = factors
    .slice(0, 8)
    .map((factor) => ({
      label: factor.label,
      contribution: Number(factor.contribution.toFixed(3)),
      value: String(factor.value),
      color: factor.contribution >= 0 ? chartColors.rose : chartColors.emerald,
    }));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={chartData} layout="vertical" margin={{ top: 4, right: 24, left: 8, bottom: 4 }}>
        <CartesianGrid stroke={chartColors.grid} horizontal={false} />
        <XAxis type="number" tick={axisStyle} axisLine={false} tickLine={false} />
        <YAxis type="category" dataKey="label" tick={axisStyle} axisLine={false} tickLine={false} width={132} />
        <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
        <ReferenceLine x={0} stroke="rgba(148,163,184,0.4)" />
        <Bar dataKey="contribution" name="SHAP log-odds" radius={[0, 6, 6, 0]} maxBarSize={22}>
          {chartData.map((entry) => (
            <Cell key={entry.label} fill={entry.color} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function GlobalShapChart({
  ranking,
  height = 300,
}: {
  ranking: { feature: string; mean_abs_shap: number; direction: string }[];
  height?: number;
}) {
  const chartData = ranking.slice(0, 10).map((row) => ({
    label: row.feature.replace(/_/g, " "),
    value: Number(row.mean_abs_shap.toFixed(4)),
    color: row.direction.includes("increases") ? chartColors.rose : chartColors.aqua,
  }));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={chartData} layout="vertical" margin={{ top: 4, right: 24, left: 8, bottom: 4 }}>
        <CartesianGrid stroke={chartColors.grid} horizontal={false} />
        <XAxis type="number" tick={axisStyle} axisLine={false} tickLine={false} />
        <YAxis type="category" dataKey="label" tick={axisStyle} axisLine={false} tickLine={false} width={128} />
        <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
        <Bar dataKey="value" name="mean |SHAP|" radius={[0, 6, 6, 0]} maxBarSize={20}>
          {chartData.map((entry) => (
            <Cell key={entry.label} fill={entry.color} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function FeatureImportanceChart({ data, height = 300 }: { data: { feature: string; importance: number }[]; height?: number }) {
  const chartData = data.slice(0, 10).map((row) => ({
    label: row.feature.replace(/_/g, " "),
    value: Number(row.importance.toFixed(4)),
  }));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={chartData} layout="vertical" margin={{ top: 4, right: 24, left: 8, bottom: 4 }}>
        <CartesianGrid stroke={chartColors.grid} horizontal={false} />
        <XAxis type="number" tick={axisStyle} axisLine={false} tickLine={false} />
        <YAxis type="category" dataKey="label" tick={axisStyle} axisLine={false} tickLine={false} width={128} />
        <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
        <Bar dataKey="value" name="gain importance" fill={chartColors.violet} radius={[0, 6, 6, 0]} maxBarSize={20} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function RocCurveChart({ roc, pr }: { roc?: { x: number[]; y: number[] }; pr?: { x: number[]; y: number[] } }) {
  if (!roc) return <p className="text-sm text-slate-500">ROC curve data unavailable.</p>;
  const rocData = roc.x.map((x, index) => ({ fpr: x, tpr: roc.y[index] }));
  return (
    <ResponsiveContainer width="100%" height={280}>
      <LineChart data={rocData} margin={{ top: 8, right: 16, left: -14, bottom: 0 }}>
        <CartesianGrid stroke={chartColors.grid} />
        <XAxis type="number" dataKey="fpr" tick={axisStyle} axisLine={false} tickLine={false} domain={[0, 1]} tickFormatter={(value: number) => value.toFixed(2)} />
        <YAxis tick={axisStyle} axisLine={false} tickLine={false} domain={[0, 1]} />
        <Tooltip content={<ChartTooltip />} />
        <Line type="monotone" dataKey="tpr" name="True positive rate" stroke={chartColors.aqua} strokeWidth={2} dot={false} />
        <Line type="linear" dataKey="fpr" name="Chance" stroke="rgba(148,163,184,0.35)" strokeDasharray="4 4" dot={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function PrecisionRecallChart({ pr }: { pr?: { x: number[]; y: number[] } }) {
  if (!pr) return <p className="text-sm text-slate-500">Precision-recall data unavailable.</p>;
  const data = pr.x
    .map((x, index) => ({ recall: x, precision: pr.y[index] }))
    .sort((a, b) => a.recall - b.recall);
  return (
    <ResponsiveContainer width="100%" height={280}>
      <LineChart data={data} margin={{ top: 8, right: 16, left: -14, bottom: 0 }}>
        <CartesianGrid stroke={chartColors.grid} />
        <XAxis type="number" dataKey="recall" tick={axisStyle} axisLine={false} tickLine={false} domain={[0, 1]} tickFormatter={(value: number) => value.toFixed(2)} />
        <YAxis tick={axisStyle} axisLine={false} tickLine={false} domain={[0, 1]} />
        <Tooltip content={<ChartTooltip />} />
        <Line type="monotone" dataKey="precision" name="Precision" stroke={chartColors.violet} strokeWidth={2} dot={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function CalibrationBars({ predicted, observed }: { predicted: number; observed: number }) {
  const data = [
    { label: "Mean predicted", value: Number((predicted * 100).toFixed(1)), color: chartColors.electric },
    { label: "Observed churn", value: Number((observed * 100).toFixed(1)), color: chartColors.emerald },
  ];
  return (
    <ResponsiveContainer width="100%" height={180}>
      <BarChart data={data} margin={{ top: 8, right: 16, left: -18, bottom: 0 }}>
        <CartesianGrid stroke={chartColors.grid} vertical={false} />
        <XAxis dataKey="label" tick={axisStyle} axisLine={false} tickLine={false} />
        <YAxis tick={axisStyle} axisLine={false} tickLine={false} unit="%" />
        <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
        <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={54}>
          {data.map((entry) => (
            <Cell key={entry.label} fill={entry.color} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
