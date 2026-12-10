/** Minimal SVG sparkline / area chart. */
export function Sparkline({ values, max, height = 28, color = 'var(--orange)', fill = true, width = 100 }: { values: number[]; max?: number; height?: number; color?: string; fill?: boolean; width?: number }) {
  const m = max ?? Math.max(1e-9, ...values);
  const n = values.length;
  if (n < 2) return <svg className="spark" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" style={{ height }} />;
  const pts = values.map((v, i) => [(i / (n - 1)) * width, height - 1 - (Math.min(v, m) / m) * (height - 2)]);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  return (
    <svg className="spark" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" style={{ height }}>
      {fill && <path d={`${d} L${width},${height} L0,${height} Z`} fill={color} opacity={0.16} />}
      <path d={d} fill="none" stroke={color} strokeWidth={1.4} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
