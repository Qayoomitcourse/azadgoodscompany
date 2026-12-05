"use client";
import { signIn } from "next-auth/react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Logo from "@/components/Logo";
import { SOCIETY_NAME } from "@/lib/brand";

export default function Login() {
  const router = useRouter();
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const full = SOCIETY_NAME;
  // "Karachi Beach Residency" -> big "Karachi Beach" + small spaced "Residency"
  const parts = full.trim().split(/\s+/);
  const last = parts.length > 2 ? parts.pop()! : "";
  const first = parts.join(" ");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setErr("");
    const f = new FormData(e.currentTarget);
    const res = await signIn("credentials", { username: f.get("username"), password: f.get("password"), redirect: false });
    setBusy(false);
    if (res?.ok) { router.push("/"); router.refresh(); }
    else setErr(res?.error === "LOCKED" ? "Too many wrong attempts. This account is locked for 15 minutes." : "Wrong username or password, or the account is blocked");
  }
  return (
    <div className="landing">
      <svg className="waves" viewBox="0 0 1200 300" preserveAspectRatio="none" aria-hidden="true">
        <path fill="#fff" d="M0 120c150 60 300 60 450 0s300-60 450 0 210 40 300 20v160H0z" />
        <path fill="#fff" opacity=".6" d="M0 190c150 50 300 50 450 0s300-50 450 0 210 30 300 10v100H0z" />
      </svg>
      <div className="hero-l">
        <div className="emblem logo"><Logo size={96} uid="lo" title={full} /></div>
        <p className="eyebrow">Society management</p>
        <h1 className="title">{first}{last && <em>{last}</em>}</h1>
        <div className="rule" />
        <p className="tagline">Maintenance, expenses, cash and bank, all in one place</p>
        <div className="pills"><span>Collections</span><span>Expenses</span><span>Reports</span></div>
      </div>
      <form className="login-card" onSubmit={submit}>
        <h2>Welcome back</h2><p className="k">Sign in to continue</p>
        <label htmlFor="username">Username</label><input id="username" name="username" autoComplete="username" autoCapitalize="none" required />
        <label htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete="current-password" required />
        {err && <p className="err" role="alert">{err}</p>}
        <button disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
        <p className="k" style={{ marginTop: 10 }}>You stay signed in on this device until you tap Sign out.</p>
      </form>
      <p className="foot">{full} · Private, members only</p>
    </div>
  );
}
