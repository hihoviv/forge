const nf = (digits: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: digits });

/** Round to what a person would say: 391, 47.6, 0.12 */
export function qty(n: number): string {
  if (!Number.isFinite(n)) return '∞';
  const a = Math.abs(n);
  return nf(a >= 100 || Number.isInteger(n) ? 0 : a >= 1 ? 1 : 3).format(n);
}
/** Whole goods you can count on: never rounds a shortfall up to the target */
export const whole = (n: number): string => (n >= 10 ? nf(0).format(Math.floor(n + 1e-6)) : qty(n));
export function money(currency: string, n: number): string {
  const a = Math.abs(n);
  const s = new Intl.NumberFormat('en-US', a < 100 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 0 }).format(a);
  return `${n < 0 && /[1-9]/.test(s) ? '−' : ''}${currency}${s}`;
}
export const pct = (x: number): string => (Number.isFinite(x) ? `${Math.round(x * 100)}%` : '∞');
export function duration(sec: number): string {
  if (sec < 60) return `${qty(Math.round(sec * 10) / 10)} s`;
  if (sec < 3600) return `${qty(Math.round(sec / 6) / 10)} min`;
  const m = Math.round(sec / 60);
  return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
}
export function days(n: number): string {
  if (n < 1) return 'under a day';
  const d = Math.ceil(n);
  return d < 60 ? `${d} working day${d === 1 ? '' : 's'}` : `about ${qty(Math.round(n / 21))} months`;
}
export const plural = (n: number, word: string, many = `${word}s`): string => `${qty(n)} ${n === 1 ? word : many}`;
