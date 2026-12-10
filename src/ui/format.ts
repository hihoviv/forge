export function fmtCredits(n: number): string {
  if (!isFinite(n)) return '∞';
  const a = Math.abs(n);
  const s = a >= 1e6 ? (a / 1e6).toFixed(2) + 'M' : a >= 1e4 ? (a / 1e3).toFixed(1) + 'k' : Math.round(a).toLocaleString();
  return (n < 0 ? '−' : '') + '¢' + s;
}
export function fmtRate(n: number): string {
  if (n === 0) return '0';
  if (Math.abs(n) < 10) return n.toFixed(1);
  return Math.round(n).toLocaleString();
}
export function fmtNum(n: number): string {
  return Math.round(n).toLocaleString();
}
export function fmtTime(seconds: number): string {
  if (!isFinite(seconds)) return '—';
  if (seconds < 60) return `${Math.round(seconds)}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${Math.round(seconds % 60)}s`;
  return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
}
