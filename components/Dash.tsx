import type { ReactNode } from "react";
import Link from "next/link";
import Icon from "@/components/Icons";

/** Compact money for chart labels: 1.2L = 1.2 lakh, 3.4Cr = 3.4 crore (how people in Pakistan read big amounts). */
export function compact(paise: number): string {
  const v = Math.abs(paise) / 100;
  if (v >= 1e7) return `${(v / 1e7).toFixed(v >= 1e8 ? 0 : 1)}Cr`;
  if (v >= 1e5) return `${(v / 1e5).toFixed(v >= 1e6 ? 0 : 1)}L`;
  if (v >= 1e3) return `${Math.round(v / 1e3)}K`;
  return String(Math.round(v));
}

export type Tone = "leaf" | "sea" | "gold" | "rose";

/** One figure with its icon. Tone colours the icon tile and the card wash. */
export function Kpi({ tone, icon, label, value, sub, children, className = "", href }: { tone: Tone; icon: string; label: string; value: string; sub?: string; children?: ReactNode; className?: string; href?: string }) {
  const inner = (
    <>
      <div className="kpi-h"><span className="kpi-ico"><Icon name={icon} size={20} /></span><span className="kpi-l">{label}</span>{href && <span className="kpi-go" aria-hidden="true">›</span>}</div>
      <div className="kpi-v">{value}</div>
      {sub && <div className="kpi-s">{sub}</div>}
      {children}
    </>
  );
  const cls = `kpi ${tone} ${className}${href ? " tap" : ""}`;
  return href ? <Link href={href} className={cls}>{inner}</Link> : <div className={cls}>{inner}</div>;
}

/** A bar split into parts (cash / bank, owners / tenants / vacant) with a legend underneath. */
export function SplitBar({ parts }: { parts: { label: string; value: number; text: string; cls: string }[] }) {
  const total = parts.reduce((s, p) => s + Math.max(p.value, 0), 0);
  return (
    <div className="split">
      <div className="split-bar" role="img" aria-label={parts.map((p) => `${p.label} ${p.text}`).join(", ")}>
        {total > 0 ? parts.filter((p) => p.value > 0).map((p) => <i key={p.label} className={p.cls} style={{ flex: p.value }} />) : <i className="none" style={{ flex: 1 }} />}
      </div>
      <div className="split-key">{parts.map((p) => <span key={p.label}><i className={p.cls} />{p.label} <b>{p.text}</b></span>)}</div>
    </div>
  );
}

/** Progress ring, e.g. share of billed dues that has been received. */
export function Ring({ pct, size = 104, label }: { pct: number; size?: number; label: string }) {
  const r = 42, c = 2 * Math.PI * r, p = Math.max(0, Math.min(100, pct));
  return (
    <svg className="ring" width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={`${Math.round(p)}% ${label}`}>
      <circle cx="50" cy="50" r={r} fill="none" strokeWidth="10" className="ring-bg" />
      <circle cx="50" cy="50" r={r} fill="none" strokeWidth="10" strokeLinecap="round" className="ring-fg" strokeDasharray={`${(c * p) / 100} ${c}`} transform="rotate(-90 50 50)" />
      <text x="50" y="49" textAnchor="middle" className="ring-n">{Math.round(p)}%</text>
      <text x="50" y="65" textAnchor="middle" className="ring-t">{label}</text>
    </svg>
  );
}

/** Six months of money in (collected) beside money out (paid). Plain SVG, no chart library. */
export function MonthBars({ data }: { data: { label: string; a: number; b: number }[] }) {
  const W = 360, H = 170, base = 140, top = 26, slot = W / data.length, bw = 17;
  const max = Math.max(1, ...data.flatMap((d) => [d.a, d.b]));
  const h = (v: number) => Math.max(v > 0 ? 3 : 0, ((base - top) * v) / max);
  return (
    <svg className="bars" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Collected and paid out, last six months">
      <line x1="0" x2={W} y1={base} y2={base} className="bars-axis" />
      {data.map((d, i) => {
        const x = i * slot + slot / 2;
        return (
          <g key={d.label + i}>
            <rect x={x - bw - 1.5} y={base - h(d.a)} width={bw} height={h(d.a)} rx="4" className="bar-a"><title>{`${d.label}: collected ${compact(d.a)}`}</title></rect>
            <rect x={x + 1.5} y={base - h(d.b)} width={bw} height={h(d.b)} rx="4" className="bar-b"><title>{`${d.label}: paid out ${compact(d.b)}`}</title></rect>
            {d.a > 0 && <text x={x - bw / 2 - 1.5} y={base - h(d.a) - 5} textAnchor="middle" className="bars-v">{compact(d.a)}</text>}
            {d.b > 0 && <text x={x + bw / 2 + 1.5} y={base - h(d.b) - 5} textAnchor="middle" className="bars-v">{compact(d.b)}</text>}
            <text x={x} y={base + 17} textAnchor="middle" className={`bars-m${i === data.length - 1 ? " now" : ""}`}>{d.label}</text>
          </g>
        );
      })}
    </svg>
  );
}
