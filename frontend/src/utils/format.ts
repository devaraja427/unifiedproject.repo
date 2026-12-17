export const currency = (value: number | null | undefined, compact = false): string => {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("en-IE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
    notation: compact ? "compact" : "standard",
  }).format(value);
};

export const number = (value: number | null | undefined): string =>
  value === null || value === undefined ? "—" : new Intl.NumberFormat("en-US").format(value);

export const percent = (value: number | null | undefined, digits = 1): string =>
  value === null || value === undefined ? "—" : `${(value * 100).toFixed(digits)}%`;

export const scorePercent = (value: number | null | undefined): string =>
  value === null || value === undefined ? "—" : `${value.toFixed(1)}%`;

export const dateTime = (value: string | null | undefined): string => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export const shortDate = (value: string | null | undefined): string => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

export const relativeTime = (value: string | null | undefined): string => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const diff = Date.now() - date.getTime();
  const minutes = Math.round(diff / 60000);
  if (Math.abs(minutes) < 1) return "just now";
  if (Math.abs(minutes) < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (Math.abs(days) < 30) return `${days}d ago`;
  return shortDate(value);
};

export const initials = (name: string): string =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

export const titleCase = (value: string): string =>
  value.replace(/[_-]/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());

export const riskStyles: Record<string, { badge: string; text: string; bg: string; hex: string; label: string }> = {
  low: {
    badge: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
    text: "text-emerald-300",
    bg: "bg-emerald-400/10",
    hex: "#34d399",
    label: "Low risk",
  },
  medium: {
    badge: "border-amber-400/30 bg-amber-400/10 text-amber-300",
    text: "text-amber-300",
    bg: "bg-amber-400/10",
    hex: "#fbbf24",
    label: "Medium risk",
  },
  high: {
    badge: "border-rose-400/30 bg-rose-400/10 text-rose-300",
    text: "text-rose-300",
    bg: "bg-rose-400/10",
    hex: "#fb7185",
    label: "High risk",
  },
};

export const severityStyles: Record<string, string> = {
  info: "border-sky-400/30 bg-sky-400/10 text-sky-300",
  warning: "border-amber-400/30 bg-amber-400/10 text-amber-300",
  high: "border-orange-400/30 bg-orange-400/10 text-orange-300",
  critical: "border-rose-500/40 bg-rose-500/15 text-rose-300",
};

export const chartColors = {
  electric: "#2e7dff",
  aqua: "#22d3ee",
  violet: "#8b5cf6",
  emerald: "#34d399",
  amber: "#fbbf24",
  rose: "#fb7185",
  grid: "rgba(148,163,184,0.12)",
  axis: "#94a3b8",
};

export const downloadJson = (data: unknown, filename: string) => {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
};
