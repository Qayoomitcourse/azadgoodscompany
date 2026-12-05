"use client";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

type Toast = { kind: "ok" | "err"; text: string } | null;
const STOP = new Set("the and for with this that enter choose from your are not has have was been must when into only than then".split(" "));

/** Find the field the error is about: best word match on label, name, id and placeholder, else the first empty required field. */
function fieldFor(msg: string): HTMLElement | null {
  const words = msg.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));
  const els = Array.from(document.querySelectorAll<HTMLElement>("main input:not([type=hidden]):not([type=checkbox]):not([type=radio]), main select, main textarea"))
    .filter((el) => !(el as HTMLInputElement).disabled && el.offsetParent !== null);
  let best: HTMLElement | null = null, score = 0;
  for (const el of els) {
    const lab = el.id ? document.querySelector(`label[for="${el.id}"]`)?.textContent ?? "" : "";
    const hay = `${lab} ${el.getAttribute("name") ?? ""} ${el.id} ${el.getAttribute("placeholder") ?? ""}`.toLowerCase();
    const s = words.filter((w) => hay.includes(w) || (w.length > 4 && hay.includes(w.slice(0, -1)))).length;
    if (s > score) { score = s; best = el; }
  }
  return best ?? els.find((el) => (el as HTMLInputElement).required && !(el as HTMLInputElement).value) ?? null;
}

export default function UiKit({ children }: { children: React.ReactNode }) {
  const sp = useSearchParams(), path = usePathname();
  const t = sp.get("t") ?? "0", e = sp.get("e"), m = sp.get("m");
  const [toast, setToast] = useState<Toast>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  // Show the message once, clean e and m out of the address bar, then move to the field or the top.
  useEffect(() => {
    if (!e && !m) return;
    const text = (e ?? m)!;
    setToast({ kind: e ? "err" : "ok", text });
    clearTimeout(timer.current);
    if (!e) timer.current = setTimeout(() => setToast(null), 6000);
    const q = new URLSearchParams(window.location.search); q.delete("e"); q.delete("m");
    window.history.replaceState(null, "", path + (q.toString() ? `?${q}` : "") + window.location.hash);
    setTimeout(() => {
      document.querySelectorAll(".field-err").forEach((x) => x.classList.remove("field-err"));
      const f = e ? fieldFor(text) : null;
      if (f) { f.classList.add("field-err"); f.scrollIntoView({ behavior: "smooth", block: "center" }); (f as HTMLInputElement).focus({ preventScroll: true }); }
      else if (!window.location.hash) window.scrollTo({ top: 0, behavior: "smooth" });
    }, 80);
  }, [e, m, t, path]);

  // Block double submits: the first submit disables the buttons until the server answers.
  const lost = useCallback(() => setToast({ kind: "err", text: "No answer from the server. Check your connection. Look at the list before trying again, the entry may already be saved." }), []);
  useEffect(() => {
    const onSubmit = (ev: Event) => {
      const form = ev.target as HTMLFormElement;
      if (!form || form.method === "get") return;
      if (form.dataset.busy) { ev.preventDefault(); ev.stopPropagation(); return; }
      form.dataset.busy = "1";
      setTimeout(() => {
        form.querySelectorAll<HTMLButtonElement>("button:not([type=button])").forEach((b) => { b.dataset.label = b.textContent ?? ""; b.disabled = true; b.textContent = "Saving…"; });
        setTimeout(() => { // safety: if nothing came back, let the user try again
          if (!form.isConnected || !form.dataset.busy) return;
          delete form.dataset.busy;
          form.querySelectorAll<HTMLButtonElement>("button[data-label]").forEach((b) => { b.disabled = false; b.textContent = b.dataset.label ?? ""; });
          lost();
        }, 25000);
      }, 0);
    };
    document.addEventListener("submit", onSubmit, true);
    return () => document.removeEventListener("submit", onSubmit, true);
  }, [lost]);

  return (
    <>
      {toast && (
        <div className={`toast ${toast.kind}`} role={toast.kind === "err" ? "alert" : "status"}>
          <span>{toast.kind === "ok" ? "✓ " : "⚠ "}{toast.text}</span>
          <button type="button" aria-label="Dismiss" onClick={() => setToast(null)}>✕</button>
        </div>
      )}
      <Fragment key={t}>{children}</Fragment>
    </>
  );
}
