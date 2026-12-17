export function formatFixed(value: number, digits: number): string {
  if (!Number.isFinite(value)) return "—";
  const negative = value < 0;
  const [whole, frac = ""] = Math.abs(value).toFixed(digits).split(".");
  const grouped = (whole ?? "0").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const body = digits > 0 ? `${grouped}.${frac}` : grouped;
  return negative ? `-${body}` : body;
}

export function formatPrice(value: number): string {
  if (!Number.isFinite(value)) return "—";
  if (value >= 1) return formatFixed(value, 4);
  if (value >= 0.01) return formatFixed(value, 6);
  return formatFixed(value, 8);
}

export function formatSignedPct(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const sign = value > 0 ? "+" : "";
  return `${sign}${formatFixed(value, 2)}%`;
}

export function formatUsd(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return "—";
  const negative = value < 0;
  const body = formatFixed(Math.abs(value), digits);
  return negative ? `-$${body}` : `$${body}`;
}

export function formatHashrate(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const digits = value >= 100 ? 0 : 2;
  return `${formatFixed(value, digits)} H/s`;
}

export function formatCoins(value: number, digits = 2): string {
  return `${formatFixed(value, digits)} BNT`;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function formatUtc(ms: number): string {
  if (!Number.isFinite(ms)) return "—";
  const date = new Date(ms);
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())} UTC`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

export function formatUtcDate(ms: number): string {
  if (!Number.isFinite(ms)) return "—";
  const date = new Date(ms);
  const month = MONTHS[date.getUTCMonth()] ?? "—";
  return `${date.getUTCDate()} ${month} ${date.getUTCFullYear()}`;
}

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "0s";
  const total = Math.floor(ms / 1000);
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (days > 0) return `${days}d ${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;
  if (hours > 0) return `${hours}h ${pad(minutes)}m ${pad(seconds)}s`;
  return `${minutes}m ${pad(seconds)}s`;
}

export function shortHash(hash: string): string {
  if (hash.length < 16) return hash || "—";
  return `${hash.slice(0, 8)}…${hash.slice(-6)}`;
}
