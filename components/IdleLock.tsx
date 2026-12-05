"use client";
import { useEffect, useRef } from "react";
import { signOut } from "next-auth/react";

/** Signs the user out after a quiet spell, so a phone left on a table or lost does not leave the money books open. */
export default function IdleLock({ minutes = 15 }: { minutes?: number }) {
  const t = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => {
    const reset = () => { clearTimeout(t.current); t.current = setTimeout(() => signOut({ callbackUrl: "/login" }), minutes * 60_000); };
    const ev = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    ev.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    reset();
    return () => { clearTimeout(t.current); ev.forEach((e) => window.removeEventListener(e, reset)); };
  }, [minutes]);
  return null;
}
