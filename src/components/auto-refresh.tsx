"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

/** Re-runs the page's server checks every `every` seconds, with a manual "Check now" button. */
export function AutoRefresh({ every = 60, at }: { every?: number; at: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [left, setLeft] = useState(every);
  useEffect(() => {
    const t = setInterval(() => setLeft((s) => {
      if (s <= 1) { start(() => router.refresh()); return every; }
      return s - 1;
    }), 1000);
    return () => clearInterval(t);
  }, [every, router]);
  return (
    <div className="flex items-center gap-3 text-sm text-muted" aria-live="polite">
      <span>{pending ? "Checking…" : `Checked ${new Date(at).toLocaleTimeString("en-KE", { hour: "2-digit", minute: "2-digit", second: "2-digit" })} · next in ${left}s`}</span>
      <button type="button" className="inline-flex items-center rounded-full border border-line bg-white px-4 py-2 text-sm font-medium text-ink hover:border-ink/30 disabled:opacity-50" disabled={pending} onClick={() => { setLeft(every); start(() => router.refresh()); }}>Check now</button>
    </div>
  );
}
