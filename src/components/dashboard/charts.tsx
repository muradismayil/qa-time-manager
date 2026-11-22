// Hand-written SVG charts (server components, no client JS).
// Specs (dataviz skill): bars ≤ 24px thick, 4px rounded data-end and square
// baseline, 2px surface gap in stacks, hairline recessive grid, value at the
// bar tip, text in text colors (never the series color), legend for ≥ 2
// series, native <title> hover tooltip per mark, data table for every chart.

import { AXIS_COLOR, TEXT_MUTED, TEXT_PRIMARY } from "@/lib/dashboard/colors";

const W = 480;
const H = 240;
const M = { top: 20, right: 12, bottom: 48, left: 56 };
const PLOT_W = W - M.left - M.right;
const PLOT_H = H - M.top - M.bottom;
const MAX_BAR = 24;

const MINUTE_STEPS = [5, 10, 15, 30, 60, 120, 240, 480, 960, 1920];

/** Clean axis maximum + ticks (integers; minute-friendly steps for time). */
function niceScale(max: number, tickCount = 4, minutes = false): { top: number; ticks: number[] } {
  if (max <= 0) return { top: 1, ticks: [0, 1] };
  const raw = max / tickCount;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = minutes
    ? (MINUTE_STEPS.find((m) => m >= raw) ?? Math.ceil(raw / 1920) * 1920)
    : Math.max(1, Math.ceil(raw / mag) * mag);
  const top = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let t = 0; t <= top; t += step) ticks.push(t);
  return { top, ticks };
}

/** Column path with a rounded top (data end) and a square baseline. */
function columnPath(x: number, y: number, w: number, h: number, r = 4): string {
  const rr = Math.min(r, w / 2, h);
  if (h <= 0) return "";
  return `M${x},${y + h} V${y + rr} Q${x},${y} ${x + rr},${y} H${x + w - rr} Q${x + w},${y} ${x + w},${y + rr} V${y + h} Z`;
}

export type DataTable = { columns: string[]; rows: (string | number)[][] };

function ChartFrame({
  title,
  subtitle,
  empty,
  emptyText,
  legend,
  table,
  children,
}: {
  title: string;
  subtitle?: string;
  empty: boolean;
  emptyText: string;
  legend?: { label: string; color: string }[];
  table: DataTable;
  children: React.ReactNode;
}) {
  return (
    <figure className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card">
      <figcaption>
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
      </figcaption>
      {empty ? (
        <p className="mt-4 flex h-40 items-center justify-center rounded-lg border border-dashed border-slate-200 text-sm text-slate-500">
          {emptyText}
        </p>
      ) : (
        <>
          {legend && legend.length >= 2 && (
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
              {legend.map((l) => (
                <li key={l.label} className="flex items-center gap-1.5">
                  <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: l.color }} />
                  {l.label}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-2">{children}</div>
          <details className="mt-2 text-xs text-slate-600">
            <summary className="cursor-pointer select-none">Data table</summary>
            <table className="mt-2 w-full text-left">
              <thead className="text-slate-500">
                <tr>
                  {table.columns.map((c) => (
                    <th key={c} className="py-1 pr-3 font-medium">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((r, i) => (
                  <tr key={i} className="border-t border-slate-100">
                    {r.map((v, j) => (
                      <td key={j} className="py-1 pr-3 tabular-nums">
                        {v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </figure>
  );
}

function Axes({ ticks, top, yLabel, xLabel, format }: { ticks: number[]; top: number; yLabel: string; xLabel: string; format: (v: number) => string }) {
  return (
    <g>
      {ticks.map((t) => {
        const y = M.top + PLOT_H - (t / top) * PLOT_H;
        return (
          <g key={t}>
            <line x1={M.left} x2={W - M.right} y1={y} y2={y} stroke={AXIS_COLOR} strokeWidth={1} />
            <text x={M.left - 6} y={y} textAnchor="end" dominantBaseline="middle" fontSize={10} fill={TEXT_MUTED}>
              {format(t)}
            </text>
          </g>
        );
      })}
      <text
        transform={`translate(12 ${M.top + PLOT_H / 2}) rotate(-90)`}
        textAnchor="middle"
        fontSize={10}
        fill={TEXT_MUTED}
      >
        {yLabel}
      </text>
      <text x={M.left + PLOT_W / 2} y={H - 6} textAnchor="middle" fontSize={10} fill={TEXT_MUTED}>
        {xLabel}
      </text>
    </g>
  );
}

const truncate = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

// ---------------------------------------------------------------------------

export type Bar = { label: string; value: number; color: string };

/** Single-series column chart (each column labeled on the x axis). */
export function BarChart({
  title,
  subtitle,
  xLabel,
  yLabel,
  bars,
  emptyText,
  format = (v) => String(v),
}: {
  title: string;
  subtitle?: string;
  xLabel: string;
  yLabel: string;
  bars: Bar[];
  emptyText: string;
  format?: (v: number) => string;
}) {
  const total = bars.reduce((s, b) => s + b.value, 0);
  const { top, ticks } = niceScale(Math.max(...bars.map((b) => b.value), 0));
  const band = PLOT_W / Math.max(1, bars.length);
  const bw = Math.min(MAX_BAR, band * 0.6);
  return (
    <ChartFrame
      title={title}
      subtitle={subtitle}
      empty={total === 0}
      emptyText={emptyText}
      table={{ columns: [xLabel, yLabel], rows: bars.map((b) => [b.label, format(b.value)]) }}
    >
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`${title}: ${bars.map((b) => `${b.label} ${format(b.value)}`).join(", ")}`}>
        <Axes ticks={ticks} top={top} yLabel={yLabel} xLabel={xLabel} format={format} />
        {bars.map((b, i) => {
          const h = (b.value / top) * PLOT_H;
          const x = M.left + i * band + (band - bw) / 2;
          const y = M.top + PLOT_H - h;
          return (
            <g key={b.label}>
              <title>{`${b.label}: ${format(b.value)}`}</title>
              {/* generous hit target for the native tooltip */}
              <rect x={M.left + i * band} y={M.top} width={band} height={PLOT_H} fill="transparent" />
              <path d={columnPath(x, y, bw, h)} fill={b.color} />
              <text x={x + bw / 2} y={y - 5} textAnchor="middle" fontSize={11} fontWeight={600} fill={TEXT_PRIMARY}>
                {format(b.value)}
              </text>
              <text x={x + bw / 2} y={M.top + PLOT_H + 14} textAnchor="middle" fontSize={10} fill={TEXT_MUTED}>
                {truncate(b.label, 18)}
              </text>
            </g>
          );
        })}
      </svg>
    </ChartFrame>
  );
}

// ---------------------------------------------------------------------------

export type Group = { label: string; planned: number | null; actual: number; over: boolean };

/** Planned vs actual per module (two columns per group). */
export function GroupedBarChart({
  title,
  subtitle,
  xLabel,
  yLabel,
  groups,
  emptyText,
  colors,
  format,
}: {
  title: string;
  subtitle?: string;
  xLabel: string;
  yLabel: string;
  groups: Group[];
  emptyText: string;
  colors: { planned: string; actual: string; over: string };
  format: (v: number) => string;
}) {
  const max = Math.max(0, ...groups.flatMap((g) => [g.planned ?? 0, g.actual]));
  const { top, ticks } = niceScale(max, 4, true);
  const band = PLOT_W / Math.max(1, groups.length);
  const bw = Math.min(MAX_BAR, (band * 0.7) / 2);
  const gap = 2; // surface gap between touching columns
  return (
    <ChartFrame
      title={title}
      subtitle={subtitle}
      empty={groups.length === 0 || max === 0}
      emptyText={emptyText}
      legend={[
        { label: "Planned", color: colors.planned },
        { label: "Actual", color: colors.actual },
        { label: "Actual (over plan)", color: colors.over },
      ]}
      table={{
        columns: [xLabel, "Planned", "Actual", "Difference"],
        rows: groups.map((g) => [
          g.label,
          g.planned === null ? "Not planned" : format(g.planned),
          format(g.actual),
          g.planned === null ? "—" : g.over ? `+${format(g.actual - g.planned)} over` : `${format(g.planned - g.actual)} left`,
        ]),
      }}
    >
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`${title}: ${groups.map((g) => `${g.label} planned ${g.planned === null ? "none" : format(g.planned)}, actual ${format(g.actual)}${g.over ? " (over plan)" : ""}`).join("; ")}`}>
        <Axes ticks={ticks} top={top} yLabel={yLabel} xLabel={xLabel} format={format} />
        {groups.map((g, i) => {
          const cx = M.left + i * band + band / 2;
          const ph = ((g.planned ?? 0) / top) * PLOT_H;
          const ah = (g.actual / top) * PLOT_H;
          const px = cx - bw - gap / 2;
          const ax = cx + gap / 2;
          return (
            <g key={g.label + i}>
              <title>{`${g.label}: planned ${g.planned === null ? "not planned" : format(g.planned)}, actual ${format(g.actual)}${g.over ? ` (+${format(g.actual - (g.planned ?? 0))} over plan)` : ""}`}</title>
              <rect x={M.left + i * band} y={M.top} width={band} height={PLOT_H} fill="transparent" />
              {g.planned !== null && <path d={columnPath(px, M.top + PLOT_H - ph, bw, ph)} fill={colors.planned} />}
              <path d={columnPath(ax, M.top + PLOT_H - ah, bw, ah)} fill={g.over ? colors.over : colors.actual} />
              {g.over && (
                <text x={ax + bw / 2} y={M.top + PLOT_H - ah - 5} textAnchor="middle" fontSize={10} fontWeight={600} fill={TEXT_PRIMARY}>
                  +{format(g.actual - (g.planned ?? 0))}
                </text>
              )}
              <text x={cx} y={M.top + PLOT_H + 14} textAnchor="middle" fontSize={10} fill={TEXT_MUTED}>
                {truncate(g.label, Math.max(6, Math.floor(band / 6)))}
              </text>
            </g>
          );
        })}
      </svg>
    </ChartFrame>
  );
}

// ---------------------------------------------------------------------------

export type Stack = { label: string; values: Record<string, number> };

/** Stacked columns (e.g. bugs by severity per version) with a legend. */
export function StackedBarChart({
  title,
  subtitle,
  xLabel,
  yLabel,
  stacks,
  series,
  emptyText,
}: {
  title: string;
  subtitle?: string;
  xLabel: string;
  yLabel: string;
  stacks: Stack[];
  series: { key: string; label: string; color: string }[];
  emptyText: string;
}) {
  const totals = stacks.map((s) => series.reduce((sum, k) => sum + (s.values[k.key] ?? 0), 0));
  const { top, ticks } = niceScale(Math.max(0, ...totals));
  const band = PLOT_W / Math.max(1, stacks.length);
  const bw = Math.min(MAX_BAR, band * 0.6);
  const gap = 2;
  return (
    <ChartFrame
      title={title}
      subtitle={subtitle}
      empty={totals.every((t) => t === 0)}
      emptyText={emptyText}
      legend={series.map((s) => ({ label: s.label, color: s.color }))}
      table={{
        columns: [xLabel, ...series.map((s) => s.label), "Total"],
        rows: stacks.map((s, i) => [s.label, ...series.map((k) => s.values[k.key] ?? 0), totals[i]]),
      }}
    >
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`${title}: ${stacks.map((s, i) => `${s.label} ${totals[i]}`).join(", ")}`}>
        <Axes ticks={ticks} top={top} yLabel={yLabel} xLabel={xLabel} format={(v) => String(v)} />
        {stacks.map((s, i) => {
          const x = M.left + i * band + (band - bw) / 2;
          let y = M.top + PLOT_H;
          const present = series.filter((k) => (s.values[k.key] ?? 0) > 0);
          return (
            <g key={s.label}>
              <title>{`${s.label}: ${present.map((k) => `${k.label} ${s.values[k.key]}`).join(", ") || "no bugs"} (total ${totals[i]})`}</title>
              <rect x={M.left + i * band} y={M.top} width={band} height={PLOT_H} fill="transparent" />
              {present.map((k, j) => {
                const h = ((s.values[k.key] ?? 0) / top) * PLOT_H;
                const isTop = j === present.length - 1;
                const segH = Math.max(0, h - (isTop ? 0 : gap));
                y -= h;
                return isTop ? (
                  <path key={k.key} d={columnPath(x, y, bw, segH)} fill={k.color} />
                ) : (
                  <rect key={k.key} x={x} y={y + gap} width={bw} height={segH} fill={k.color} />
                );
              })}
              <text x={x + bw / 2} y={M.top + PLOT_H - (totals[i] / top) * PLOT_H - 5} textAnchor="middle" fontSize={11} fontWeight={600} fill={TEXT_PRIMARY}>
                {totals[i]}
              </text>
              <text x={x + bw / 2} y={M.top + PLOT_H + 14} textAnchor="middle" fontSize={10} fill={TEXT_MUTED}>
                {truncate(s.label, 12)}
              </text>
            </g>
          );
        })}
      </svg>
    </ChartFrame>
  );
}
