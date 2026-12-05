"use client";
import { useState } from "react";
import { words } from "@/lib/format";

type Props = {
  id: string; name: string; label: string; defaultValue?: string; value?: string; onChange?: (v: string) => void;
  step?: number; required?: boolean; placeholder?: string; showWords?: boolean;
};

/** Amount field with visible up/down buttons, currency prefix, and the amount in words underneath. */
export default function AmountInput({ id, name, label, defaultValue = "", value, onChange, step = 500, required, placeholder = "0", showWords }: Props) {
  const [inner, setInner] = useState(defaultValue);
  const v = value !== undefined ? value : inner;
  const set = (x: string) => { setInner(x); onChange?.(x); };
  const n = Number(v);
  const bump = (d: number) => set(String(Math.max(0, Math.round(((Number.isFinite(n) ? n : 0) + d) * 100) / 100)));
  const cur = process.env.NEXT_PUBLIC_CURRENCY || "PKR";
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <div className="amt">
        <span className="pre">{cur}</span>
        <input id={id} name={name} type="number" inputMode="decimal" min={0} step="0.01" required={required} placeholder={placeholder} value={v} onChange={(e) => set(e.target.value)} />
        <div className="st">
          <button type="button" aria-label={`Increase ${label}`} onClick={() => bump(step)}>▲</button>
          <button type="button" aria-label={`Decrease ${label}`} onClick={() => bump(-step)}>▼</button>
        </div>
      </div>
      {showWords && <div className="words">{n > 0 ? `${cur} ${n.toLocaleString("en-IN")} · ${words(n * 100)} only` : ""}</div>}
    </div>
  );
}
