"use client";
import { useActionState, useEffect, useState } from "react";
import { createAgreement } from "@/actions/projects-flow";
import type { ActionState } from "@/components/forms";
import { kes } from "@/lib/format";

type Line = { description: string; amount: string; partner_id: string };

/** What was agreed, line by line. Each line can be done by Dhow or a partner (only you see that). */
export function AgreementBuilder({ leadId, title, partners }: { leadId: string; title: string; partners: { id: string; name: string }[] }) {
  const [state, act, pending] = useActionState<ActionState, FormData>(createAgreement, undefined);
  const [lines, setLines] = useState<Line[]>([{ description: "", amount: "", partner_id: "" }]);
  const [deposit, setDeposit] = useState("50");
  // A full load so the page shows the sent agreement straight away.
  useEffect(() => { if (state?.ok) window.location.assign(`/admin/leads/${leadId}?tab=agreement`); }, [state, leadId]);
  const total = lines.reduce((n, l) => n + (Number(l.amount) || 0), 0);
  const set = (i: number, k: keyof Line, v: string) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, [k]: v } : l)));

  return (
    <form action={act} className="space-y-4">
      <input type="hidden" name="lead_id" value={leadId} />
      <input type="hidden" name="items" value={JSON.stringify(lines.filter((l) => l.description.trim()).map((l) => ({ description: l.description, amount: Number(l.amount) || 0, partner_id: l.partner_id || null })))} />
      <label className="block"><span className="label">Title</span><input name="title" defaultValue={title} required className="field mt-1.5" /></label>
      <label className="block"><span className="label">Scope: what&apos;s included, and when the balance is due</span>
        <textarea name="scope" rows={5} required className="field mt-1.5" placeholder={"Register the company with BRS, get the KRA PIN and the Nairobi business permit, and open a bank account.\nBalance due when the business permit is issued."} /></label>

      <div>
        <span className="label">Fees</span>
        <div className="mt-1.5 space-y-2">
          {lines.map((l, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-center">
              <input value={l.description} onChange={(e) => set(i, "description", e.target.value)} placeholder="e.g. Company registration" aria-label="Description" className="field" />
              <div className="grid grid-cols-[1fr_1fr_auto] items-center gap-2 sm:grid-cols-[150px_190px_auto]">
                <input value={l.amount} onChange={(e) => set(i, "amount", e.target.value)} type="number" min="0" step="any" placeholder="KSh" aria-label="Amount" className="field" />
                <select value={l.partner_id} onChange={(e) => set(i, "partner_id", e.target.value)} aria-label="Done by" className="field">
                  <option value="">Done by Dhow</option>
                  {partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <button type="button" onClick={() => setLines((ls) => (ls.length > 1 ? ls.filter((_, j) => j !== i) : ls))} className="px-1 text-xs text-muted hover:text-bad" aria-label="Remove line">✕</button>
              </div>
            </div>
          ))}
        </div>
        <button type="button" onClick={() => setLines((ls) => [...ls, { description: "", amount: "", partner_id: "" }])} className="mt-2 text-sm font-medium text-navy-700">+ Add a line</button>
        <p className="mt-2 text-sm">Total <b className="num">{kes(total)}</b>{Number(deposit) > 0 ? <span className="text-muted"> · deposit {kes(Math.round(total * Number(deposit)) / 100)}</span> : null}</p>
        <p className="text-xs text-muted">Each line becomes a task on the project, so the client&apos;s progress bar follows real work. Partners are never shown to the client.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <label><span className="label">Deposit %</span><input name="deposit_pct" type="number" min="0" max="100" value={deposit} onChange={(e) => setDeposit(e.target.value)} className="field mt-1.5" /></label>
        <label><span className="label">Start date</span><input name="start_date" type="date" className="field mt-1.5" /></label>
        <label><span className="label">Target completion</span><input name="end_date" type="date" className="field mt-1.5" /></label>
      </div>
      <label className="block"><span className="label">A line for the email <span className="font-normal">(optional)</span></span><textarea name="note" rows={2} className="field mt-1.5" placeholder="Thanks for the call this morning." /></label>
      {state?.error ? <p role="alert" className="rounded-2xl bg-bad/10 px-4 py-3 text-sm text-bad">{state.error}</p> : null}
      {state?.ok ? <p className="rounded-2xl bg-mint-100 px-4 py-3 text-sm text-green">{state.ok}</p> : null}
      <button disabled={pending || total <= 0} className="w-full rounded-full bg-navy-900 px-6 py-3 text-sm font-semibold text-white disabled:opacity-50">{pending ? "Sending…" : "Send agreement and deposit invoice"}</button>
      <p className="text-xs text-muted">The client gets one email with a link to their page: they read and sign the agreement there, then pay the deposit by M-Pesa or card. Standard terms (late payment, non-payment, refunds, law) are added automatically.</p>
    </form>
  );
}
