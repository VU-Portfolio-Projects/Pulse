"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { SeriesPoint } from "@/lib/metrics";
import { longDay, shortDay } from "@/lib/dates";
import { count, inr, inrAxis, niceTicks } from "@/lib/format";

interface Props {
  bucket: "day" | "week";
  current: SeriesPoint[];
  previous: SeriesPoint[];
  showPrevious: boolean;
}

const PAD = { top: 12, right: 12, bottom: 28, left: 52 };

/**
 * This period as a solid line, the period before as a dashed neutral line
 * aligned by position (day 1 against day 1). A crosshair snaps to the nearest
 * point and the tooltip lists both values. A table view carries the same data
 * without hovering.
 *
 * The SVG is drawn at the width it is shown at (measured), not scaled from a
 * fixed canvas, so axis labels stay 11px on a phone instead of shrinking to 5px.
 */
export function RevenueChart({ bucket, current, previous, showPrevious }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);
  const ref = useRef<SVGSVGElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(760);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e!.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [asTable]);
  const H = W < 520 ? 210 : 260;

  const n = current.length;
  const max = Math.max(1, ...current.map((p) => p.revenuePaise), ...(showPrevious ? previous.map((p) => p.revenuePaise) : []));
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1]!;
  const x = (i: number) => PAD.left + (n <= 1 ? (W - PAD.left - PAD.right) / 2 : (i / (n - 1)) * (W - PAD.left - PAD.right));
  const y = (v: number) => PAD.top + (1 - v / top) * (H - PAD.top - PAD.bottom);

  const path = (pts: SeriesPoint[]) => pts.slice(0, n).map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.revenuePaise).toFixed(1)}`).join("");
  const area = `${path(current)}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}Z`;

  // Around six evenly spaced date labels, always including the first and last.
  const labelCount = W < 520 ? 3 : 5;
  const labelIdx = useMemo(() => {
    if (n <= 1) return [0];
    const step = Math.max(1, Math.round((n - 1) / labelCount));
    const idx: number[] = [];
    for (let i = 0; i < n; i += step) idx.push(i);
    if (n - 1 - idx[idx.length - 1]! < step / 2) idx.pop();
    idx.push(n - 1);
    return idx;
  }, [n, labelCount]);

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = ref.current!.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const i = Math.round(((px - PAD.left) / (W - PAD.left - PAD.right)) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, i)));
  };

  const label = (p: SeriesPoint) =>
    bucket === "week" ? `${shortDay(p.start)} – ${longDay(p.end)}${p.partialDays ? ` (only ${p.partialDays} day${p.partialDays > 1 ? "s" : ""})` : ""}` : longDay(p.start);
  const h = hover != null ? current[hover] : null;
  const hp = hover != null ? previous[hover] : null;

  if (asTable) {
    return (
      <div>
        <div style={{ maxHeight: 280, overflow: "auto" }}>
          <table className="data chart-table">
            <caption className="vh">Net revenue by {bucket}</caption>
            <thead>
              <tr>
                <th>{bucket === "week" ? "Week" : "Day"}</th>
                <th className="r">Net revenue</th>
                <th className="r">Orders</th>
                {showPrevious && <th className="r">Period before</th>}
              </tr>
            </thead>
            <tbody>
              {current.map((p, i) => (
                <tr key={p.start}>
                  <td>{label(p)}</td>
                  <td className="r">{inr(p.revenuePaise)}</td>
                  <td className="r">{count(p.orders)}</td>
                  {showPrevious && <td className="r">{previous[i] ? inr(previous[i]!.revenuePaise) : "–"}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button className="linkish" onClick={() => setAsTable(false)} style={{ marginTop: 8 }}>
          Show chart
        </button>
      </div>
    );
  }

  return (
    <div className="chart" ref={box}>
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        width={W}
        height={H}
        role="img"
        aria-label={`Net revenue by ${bucket}, ${label(current[0]!)} to ${label(current[n - 1]!)}. Use the table view for exact values.`}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") setHover((v) => Math.min(n - 1, (v ?? -1) + 1));
          if (e.key === "ArrowLeft") setHover((v) => Math.max(0, (v ?? n) - 1));
          if (e.key === "Escape") setHover(null);
        }}
        onBlur={() => setHover(null)}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line className={t === 0 ? "baseline" : "gridline"} x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} />
            <text className="tick" x={PAD.left - 8} y={y(t) + 4} textAnchor="end">
              {inrAxis(t)}
            </text>
          </g>
        ))}
        {labelIdx.map((i) => (
          <text key={i} className="tick" x={x(i)} y={H - 8} textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"}>
            {shortDay(current[i]!.start)}
          </text>
        ))}
        <path d={area} fill="var(--series-1-wash)" />
        {showPrevious && previous.length > 0 && <path d={path(previous)} fill="none" stroke="var(--previous)" strokeWidth={1.5} strokeDasharray="4 4" strokeLinejoin="round" />}
        <path d={path(current)} fill="none" stroke="var(--series-1)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {h && (
          <g>
            <line x1={x(hover!)} x2={x(hover!)} y1={PAD.top} y2={H - PAD.bottom} stroke="var(--ink-2)" strokeWidth={1} />
            {showPrevious && hp && <circle cx={x(hover!)} cy={y(hp.revenuePaise)} r={4} fill="var(--surface)" stroke="var(--previous)" strokeWidth={2} />}
            <circle cx={x(hover!)} cy={y(h.revenuePaise)} r={4.5} fill="var(--series-1)" stroke="var(--surface)" strokeWidth={2} />
          </g>
        )}
      </svg>
      {h && (
        <div
          className="tooltip"
          role="status"
          style={{
            left: Math.max(0, Math.min(W - 190, x(hover!) + (hover! > n * 0.6 ? -202 : 12))),
            top: 8,
          }}
        >
          <div className="t-date">{label(h)}</div>
          <div className="t-row">
            <i className="key" />
            <div>
              <b>{inr(h.revenuePaise)}</b> <span>from {count(h.orders)} orders</span>
            </div>
          </div>
          {showPrevious && hp && (
            <div className="t-row" style={{ marginTop: 4 }}>
              <i className="key prev" />
              <div>
                <b>{inr(hp.revenuePaise)}</b> <span>{label(hp)}</span>
              </div>
            </div>
          )}
        </div>
      )}
      <button className="linkish" onClick={() => setAsTable(true)} style={{ marginTop: 4 }}>
        View as table
      </button>
    </div>
  );
}
