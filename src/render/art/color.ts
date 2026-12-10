export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function rgb(r: number, g: number, b: number, a = 1): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return a >= 1 ? `rgb(${c(r)},${c(g)},${c(b)})` : `rgba(${c(r)},${c(g)},${c(b)},${a})`;
}
/** f < 1 darkens, f > 1 lightens (towards white) */
export function shade(hex: string, f: number, a = 1): string {
  const [r, g, b] = hexToRgb(hex);
  if (f <= 1) return rgb(r * f, g * f, b * f, a);
  const t = f - 1;
  return rgb(r + (255 - r) * t, g + (255 - g) * t, b + (255 - b) * t, a);
}
export function mix(a: string, b: string, t: number): string {
  const x = hexToRgb(a), y = hexToRgb(b);
  return rgb(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t);
}
export function hexNum(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return (r << 16) | (g << 8) | b;
}

export const PAL = {
  steelDark: '#2d333b',
  steel: '#505a66',
  steelLight: '#8794a2',
  chrome: '#b9c4ce',
  concrete: '#77756e',
  concreteDark: '#55534d',
  orange: '#ff8a3d',
  teal: '#2ec4b6',
  yellow: '#f2c14e',
  red: '#e5484d',
  green: '#46d17d',
  rust: '#8a4b2a',
  brick: '#8e4f3a',
  glass: '#7fc8e0',
  black: '#14171b',
};
