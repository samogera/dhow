"use client";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { sendLeadMessage } from "@/actions/projects-flow";
import type { ActionState } from "@/components/forms";
import { cn } from "@/lib/format";

type Draft = { key: string; label: string; subject: string; body: string };

/** Write to the client: start from a draft or a blank page, edit, send. */
export function Composer({ leadId, drafts, to }: { leadId: string; drafts: Draft[]; to: string | null }) {
  const router = useRouter();
  const [state, act, pending] = useActionState<ActionState, FormData>(sendLeadMessage, undefined);
  const [pick, setPick] = useState(drafts[0]?.key ?? "blank");
  const d = drafts.find((x) => x.key === pick) ?? drafts[0];
  const [subject, setSubject] = useState(d.subject);
  const [body, setBody] = useState(d.body);
  useEffect(() => { if (state?.ok) { router.refresh(); } }, [state, router]);
  const choose = (k: string) => { const x = drafts.find((y) => y.key === k)!; setPick(k); setSubject(x.subject); setBody(x.body); };

  return (
    <form action={act} className="space-y-3">
      <input type="hidden" name="lead_id" value={leadId} />
      <div className="flex flex-wrap gap-1.5">
        {drafts.map((x) => (
          <button key={x.key} type="button" onClick={() => choose(x.key)}
            className={cn("rounded-full px-3 py-1.5 text-xs transition", pick === x.key ? "bg-navy-900 text-white" : "bg-sunken text-ink/75 hover:text-ink")}>{x.label}</button>
        ))}
      </div>
      <p className="text-xs text-muted">To {to ?? "(no email on this lead)"} · from you at Dhow Partners. Your name and title are added at the end.</p>
      <input name="subject" value={subject} onChange={(e) => setSubject(e.target.value)} aria-label="Subject" className="field" />
      <textarea name="body" value={body} onChange={(e) => setBody(e.target.value)} rows={14} aria-label="Message" className="field font-[inherit] leading-relaxed" />
      <p className="text-xs text-muted">Fill in or delete anything in [square brackets]; it won&apos;t send while one is left.</p>
      {state?.error ? <p role="alert" className="rounded-2xl bg-bad/10 px-4 py-3 text-sm text-bad">{state.error}</p> : null}
      {state?.ok ? <p className="rounded-2xl bg-mint-100 px-4 py-3 text-sm text-green">{state.ok}</p> : null}
      <button disabled={pending || !to} className="rounded-full bg-navy-900 px-6 py-3 text-sm font-semibold text-white disabled:opacity-50">{pending ? "Sending…" : "Send email"}</button>
    </form>
  );
}
