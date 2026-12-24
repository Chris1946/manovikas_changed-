export function fmtDate(iso?: string | null) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return String(iso);
  return d.toLocaleString();
}
export function fmtDateShort(iso?: string | null) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString();
}
export function fmtDuration(ms?: number | null) {
  if (ms === undefined || ms === null || ms < 0) return '-';
  const total = Math.round(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  if (m <= 0) return `${s}s`;
  return `${m}m ${s}s`;
}
export function safeParse<T>(s: any, fallback: T): T {
  try { return s ? JSON.parse(s) : fallback; } catch { return fallback; }
}
