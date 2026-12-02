"use client";

// Thin SVG/native marks and accessible data tables; no chart-library bundle.
import { useId, useState } from "react";
import { compactMoney, money, type MonthBucket } from "@/lib/analysis";

export const PALETTE = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#6250d6", "#e34948"];
export type Slice = { label: string; value: number; color?: string };

/** Rank is represented by position/length, not by repainting each entity. */
export function topSlices(items: Slice[], keep = 5): Slice[] {
  const sorted = [...items].filter((item) => item.value > 0).sort((a, b) => b.value - a.value);
  const head = sorted.slice(0, keep);
  const rest = sorted.slice(keep).reduce((sum, item) => sum + item.value, 0);
  return rest > 0 ? [...head, { label: "Others", value: rest }] : head;
}

// Existing call sites retain their API. Ranked bars make close shares easier to read.
export function DonutChart({ slices, centerValue, centerLabel, formatAction }: { slices: Slice[]; centerValue: string; centerLabel: string; formatAction?: (n: number) => string }) {
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  const [active, setActive] = useState<string | null>(null);
  const tooltipId = useId();
  const format = formatAction ?? ((value: number) => value.toLocaleString("en-IN"));
  if (!total) return <div className="empty">Nothing to show yet.</div>;
  const max = Math.max(1, ...slices.map((slice) => slice.value));
  return (
    <div>
      <div className="distribution-summary"><b>{centerValue}</b><span>{centerLabel}</span></div>
      <div className="distribution-bars" role="list" aria-label={`${centerLabel} distribution`}>
        {slices.map((slice) => (
          <div key={slice.label} className="distribution-row" role="listitem" tabIndex={0} aria-label={`${slice.label}, ${format(slice.value)}, ${Math.round(slice.value / total * 100)} percent`} aria-describedby={active === slice.label ? tooltipId : undefined} onMouseEnter={() => setActive(slice.label)} onMouseLeave={() => setActive(null)} onFocus={() => setActive(slice.label)} onBlur={() => setActive(null)}>
            <div className="distribution-label"><b>{slice.label}</b><span>{format(slice.value)} · {Math.round(slice.value / total * 100)}%</span></div>
            <div className="distribution-track"><i style={{ width: `${slice.value / max * 100}%` }} /></div>
            {active === slice.label && <span id={tooltipId} role="tooltip" className="chart-tooltip distribution-tooltip"><b>{slice.label}</b><span>{format(slice.value)} · {Math.round(slice.value / total * 100)}% of this distribution</span></span>}
          </div>
        ))}
      </div>
      <details className="chart-table-toggle"><summary>View distribution data</summary><div className="table-scroll"><table><caption className="pp-sr-only">{centerLabel} distribution</caption><thead><tr><th scope="col">Category</th><th scope="col">Value</th><th scope="col">Share</th></tr></thead><tbody>{slices.map((slice) => <tr key={slice.label}><td>{slice.label}</td><td>{format(slice.value)}</td><td>{Math.round(slice.value / total * 100)}%</td></tr>)}</tbody></table></div></details>
    </div>
  );
}

export function AreaChart({ buckets, metric }: { buckets: MonthBucket[]; metric: "count" | "premium" }) {
  const [active, setActive] = useState<number | null>(null);
  const id = useId().replace(/:/g, "");
  const W = 640, H = 220, L = 48, R = 18, T = 19, B = 30;
  if (!buckets.length) return <div className="empty">No renewal timeline for this view.</div>;
  const values = buckets.map((bucket) => metric === "count" ? bucket.count : bucket.premium);
  const max = Math.max(1, ...values);
  const niceMax = metric === "count" ? Math.max(4, Math.ceil(max / 4) * 4) : max * 1.15;
  const x = (index: number) => L + (buckets.length === 1 ? .5 : index / (buckets.length - 1)) * (W - L - R);
  const y = (value: number) => T + (1 - value / niceMax) * (H - T - B);
  const points = values.map((value, index) => [x(index), y(value)] as const);
  const line = points.map(([px, py], index) => `${index ? "L" : "M"}${px.toFixed(1)},${py.toFixed(1)}`).join(" ");
  const area = `${line} L${x(values.length - 1).toFixed(1)},${H - B} L${x(0).toFixed(1)},${H - B} Z`;
  const format = (value: number) => metric === "count" ? String(Math.round(value)) : compactMoney(value);
  const step = buckets.length > 14 ? 3 : buckets.length > 8 ? 2 : 1;
  const current = active === null ? null : buckets[active];
  const activeX = active === null ? 0 : x(active);
  return (
    <div style={{ position: "relative" }}>
      <svg viewBox={`0 0 ${W} ${H}`} className="area-chart" role="group" aria-label={`Open renewals by expiry month, ${metric === "count" ? "policy count" : "premium"}`} onMouseLeave={() => setActive(null)} onMouseMove={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        const relativeX = (event.clientX - rect.left) / rect.width * W;
        setActive(Math.max(0, Math.min(buckets.length - 1, Math.round((relativeX - L) / (W - L - R) * (buckets.length - 1)))));
      }}>
        <defs><linearGradient id={`area-${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" className="ag-top" /><stop offset="100%" className="ag-bot" /></linearGradient></defs>
        {[0, .25, .5, .75, 1].map((fraction) => <g key={fraction}><line x1={L} x2={W - R} y1={y(niceMax * fraction)} y2={y(niceMax * fraction)} className="grid-line" /><text x={L - 9} y={y(niceMax * fraction) + 3} textAnchor="end" className="axis">{format(niceMax * fraction)}</text></g>)}
        <path d={area} fill={`url(#area-${id})`} />
        <path d={line} fill="none" className="area-line" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {active !== null && <line x1={activeX} x2={activeX} y1={T} y2={H - B} className="chart-crosshair" />}
        {points.map(([px, py], index) => <g key={buckets[index].key}><circle cx={px} cy={py} r={active === index ? 4.5 : 4} className="area-pt" strokeWidth="2" /><circle cx={px} cy={py} r="12" className="chart-focus" tabIndex={0} role="img" aria-label={`${buckets[index].full}, ${buckets[index].count} policies, ${money(buckets[index].premium)}`} onFocus={() => setActive(index)} onBlur={() => setActive(null)} /><text x={px} y={H - 10} textAnchor="middle" className="axis">{index % step === 0 || index === buckets.length - 1 ? buckets[index].label : ""}</text></g>)}
      </svg>
      {current && <div className="chart-tooltip" role="tooltip" style={{ left: `${Math.min(70, Math.max(3, activeX / W * 100))}%`, top: 7 }}><b>{metric === "count" ? `${current.count.toLocaleString("en-IN")} policies` : money(current.premium)}</b><span>{current.full}</span><span>{metric === "count" ? money(current.premium) : `${current.count} policies`}</span></div>}
      <details className="chart-table-toggle"><summary>View monthly data</summary><div className="table-scroll"><table><caption className="pp-sr-only">Monthly policy count and premium</caption><thead><tr><th scope="col">Month</th><th scope="col">Policies</th><th scope="col">Premium</th></tr></thead><tbody>{buckets.map((bucket) => <tr key={bucket.key}><td>{bucket.full}</td><td>{bucket.count.toLocaleString("en-IN")}</td><td>{money(bucket.premium)}</td></tr>)}</tbody></table></div></details>
    </div>
  );
}

export function ColumnChart({ buckets, metric = "count" }: { buckets: MonthBucket[]; metric?: "count" | "premium" }) {
  const [active, setActive] = useState<number | null>(null);
  const value = (bucket: MonthBucket) => metric === "count" ? bucket.count : bucket.premium;
  const max = Math.max(1, ...buckets.map(value));
  if (!buckets.length) return <div className="empty">No monthly records in this view.</div>;
  const current = active === null ? null : buckets[active];
  return (
    <div className="chart-columns">
      <div className="col-chart" role="list" aria-label={`Monthly renewals by ${metric}`}>
        {buckets.map((bucket, index) => <div className="col" key={bucket.key} role="listitem" tabIndex={0} aria-label={`${bucket.full}, ${bucket.count} policies, ${money(bucket.premium)}`} onMouseEnter={() => setActive(index)} onMouseLeave={() => setActive(null)} onFocus={() => setActive(index)} onBlur={() => setActive(null)}>
          <span className="col-count">{value(bucket) ? (metric === "count" ? value(bucket) : compactMoney(value(bucket))) : ""}</span><div className="col-bar"><i style={{ height: `${value(bucket) / max * 100}%` }} /></div><span className="col-label">{bucket.label}</span>
        </div>)}
      </div>
      {current && <div className="chart-tooltip" role="tooltip" style={{ top: 0, left: `${Math.min(68, Math.max(3, (active ?? 0) / buckets.length * 100))}%` }}><b>{current.count.toLocaleString("en-IN")} policies</b><span>{current.full}</span><span>{money(current.premium)}</span></div>}
      <details className="chart-table-toggle"><summary>View monthly data</summary><div className="table-scroll"><table><caption className="pp-sr-only">Monthly renewal values</caption><thead><tr><th scope="col">Month</th><th scope="col">Policies</th><th scope="col">Premium</th></tr></thead><tbody>{buckets.map((bucket) => <tr key={bucket.key}><td>{bucket.full}</td><td>{bucket.count.toLocaleString("en-IN")}</td><td>{money(bucket.premium)}</td></tr>)}</tbody></table></div></details>
    </div>
  );
}

export function ProgressRing({ value, total, label }: { value: number; total: number; label: string }) {
  const percentage = total ? Math.round(value / total * 100) : 0;
  return <div className="ring-wrap"><svg viewBox="0 0 42 42" className="ring" role="img" aria-label={`${label}: ${percentage}%`}><circle cx="21" cy="21" r="15.9155" fill="none" className="ring-track" strokeWidth="4" /><circle cx="21" cy="21" r="15.9155" fill="none" stroke="var(--chart-line)" strokeWidth="4" strokeDasharray={`${percentage} ${100 - percentage}`} strokeDashoffset="25" /><text x="21" y="23.5" textAnchor="middle" className="donut-value">{percentage}%</text></svg><div><b>{label}</b><span>{value} of {total} closed renewals</span></div></div>;
}
