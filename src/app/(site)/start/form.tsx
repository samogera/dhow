"use client";
import { useActionState, useState } from "react";
import { Check, CheckCircle2 } from "lucide-react";
import { startProject, type StartState } from "@/actions/start";
import { CLIENT_TYPES, SERVICE_GROUPS, TIMELINES } from "@/lib/start-project";
import { cn } from "@/lib/format";

function Choice({ on, onClick, children, sub }: { on: boolean; onClick: () => void; children: React.ReactNode; sub?: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on}
      className={cn("flex w-full items-center gap-3 border-b border-line py-3 text-left text-[15px] transition", on ? "text-navy-900" : "text-ink/80 hover:text-ink")}>
      <span className={cn("grid size-5 shrink-0 place-items-center rounded-md border transition", on ? "border-navy-900 bg-navy-900 text-white" : "border-line bg-white")}>
        {on ? <Check className="size-3.5" strokeWidth={3} /> : null}
      </span>
      <span className={cn("flex-1", on && "font-medium")}>{children}</span>
      {sub ? <span className="text-sm text-muted">{sub}</span> : null}
    </button>
  );
}

const H = ({ n, children }: { n: number; children: React.ReactNode }) => (
  <p className="mt-10 mb-2 text-xs font-semibold tracking-[0.14em] text-muted uppercase first:mt-0"><span className="text-navy-900">{n}.</span> {children}</p>
);

export function StartForm({ currencies, currency: initialCurrency, bands, country }: { currencies: string[]; currency: string; bands: Record<string, string[]>; country: string }) {
  const [state, act, pending] = useActionState<StartState, FormData>(startProject, undefined);
  const [services, setServices] = useState<string[]>([]);
  const [type, setType] = useState("");
  const [timeline, setTimeline] = useState("");
  const [currency, setCurrency] = useState(initialCurrency);
  const [budget, setBudget] = useState("");
  const toggle = (s: string) => setServices((v) => (v.includes(s) ? v.filter((x) => x !== s) : [...v, s]));
  const budgetText = budget === "unsure" ? "Not sure yet" : budget ? bands[currency]?.[Number(budget)] : "";

  if (state?.ref) {
    return (
      <div className="mt-12 max-w-2xl rounded-3xl border border-line bg-white p-8 sm:p-10">
        <CheckCircle2 className="size-10 text-green" />
        <h2 className="mt-5 text-2xl font-semibold text-navy-900">Thank you, {state.name}. We have it.</h2>
        <p className="mt-3 text-muted">Your reference is <b className="text-ink">{state.ref}</b>. We&apos;ve emailed you a copy. Here&apos;s what happens next:</p>
        <ol className="mt-6 space-y-4">
          {["We read your request and reply within one working day, with questions or an honest answer on whether we can help.",
            "Once we agree on scope and price, you get a short agreement to read and sign online.",
            "You pay the deposit by M-Pesa or card, and follow every step of the work on your own project page."].map((t, i) => (
            <li key={i} className="flex gap-4"><span className="grid size-7 shrink-0 place-items-center rounded-full border border-line text-sm">{i + 1}</span><span className="pt-0.5 text-[15px]">{t}</span></li>
          ))}
        </ol>
      </div>
    );
  }

  return (
    <form action={act} className="mt-12 grid gap-8 lg:grid-cols-[1fr_340px] lg:items-start">
      {services.map((s) => <input key={s} type="hidden" name="services" value={s} />)}
      <input type="hidden" name="client_type" value={type} />
      <input type="hidden" name="timeline" value={timeline} />
      <input type="hidden" name="budget" value={budget} />
      <input type="hidden" name="currency" value={currency} />
      <div aria-hidden className="absolute -left-[9999px]"><label>Leave empty<input name="website" tabIndex={-1} autoComplete="off" /></label></div>

      <div className="rounded-3xl border border-line bg-white p-6 sm:p-9">
        <H n={1}>What do you need? <span className="font-normal normal-case tracking-normal">(choose one or more)</span></H>
        <div className="grid gap-x-10 sm:grid-cols-2">
          {SERVICE_GROUPS.map((g) => (
            <div key={g.title} className="mt-4">
              <p className="text-sm font-semibold text-navy-900">{g.title}</p>
              {g.items.map((s) => <Choice key={s} on={services.includes(s)} onClick={() => toggle(s)}>{s}</Choice>)}
            </div>
          ))}
          <div className="mt-4"><p className="text-sm font-semibold text-navy-900">Other</p><Choice on={services.includes("Something else")} onClick={() => toggle("Something else")}>Something else</Choice></div>
        </div>

        <H n={2}>About you</H>
        {CLIENT_TYPES.map((t) => <Choice key={t} on={type === t} onClick={() => setType(t)}>{t}</Choice>)}
        <label className="mt-5 block"><span className="label">Where you&apos;re based</span><input name="country" defaultValue={country} required placeholder="Country" className="field mt-1.5" autoComplete="country-name" /></label>

        <H n={3}>Goals <span className="font-normal normal-case tracking-normal">(optional)</span></H>
        <textarea name="goals" rows={3} className="field" placeholder="What would a good result look like? For example: trading in Nairobi by March, with a local bank account and two staff on work permits." />

        <H n={4}>Timeline</H>
        {TIMELINES.map((t) => <Choice key={t.key} on={timeline === t.key} onClick={() => setTimeline(t.key)} sub={t.sub}>{t.key}</Choice>)}

        <H n={5}>Budget</H>
        <div className="mb-2 flex items-center gap-2 text-sm text-muted">
          Show amounts in
          <select value={currency} onChange={(e) => setCurrency(e.target.value)} aria-label="Currency" className="rounded-full border border-line bg-white px-3 py-1.5 text-sm text-ink">
            {currencies.map((c) => <option key={c}>{c}</option>)}
          </select>
          <span className="hidden sm:inline">· approximate, at today&apos;s rate</span>
        </div>
        {(bands[currency] ?? []).map((b, i) => <Choice key={i} on={budget === String(i)} onClick={() => setBudget(String(i))}>{b}</Choice>)}
        <Choice on={budget === "unsure"} onClick={() => setBudget("unsure")}>Not sure yet</Choice>

        <H n={6}>Brief <span className="font-normal normal-case tracking-normal">(optional)</span></H>
        <textarea name="brief" rows={4} className="field" placeholder="Anything else we should know: what you already have, deadlines, questions." />

        <H n={7}>Your details</H>
        <div className="grid gap-4 sm:grid-cols-2">
          <label><span className="label">Name</span><input name="name" required autoComplete="name" className="field mt-1.5" /></label>
          <label><span className="label">Company <span className="font-normal">(optional)</span></span><input name="company" autoComplete="organization" className="field mt-1.5" /></label>
          <label><span className="label">Email</span><input name="email" type="email" required autoComplete="email" inputMode="email" className="field mt-1.5" /></label>
          <label><span className="label">Phone or WhatsApp <span className="font-normal">(optional)</span></span><input name="phone" type="tel" autoComplete="tel" inputMode="tel" className="field mt-1.5" /></label>
        </div>

        {state?.error ? <p role="alert" className="mt-6 rounded-2xl bg-bad/10 px-4 py-3 text-sm text-bad">{state.error}</p> : null}
        <button disabled={pending} className="mt-8 w-full rounded-full bg-navy-900 px-6 py-4 text-sm font-semibold tracking-wide text-white transition hover:bg-navy-950 disabled:opacity-60">
          {pending ? "Sending…" : "Send request"}
        </button>
        <p className="mt-3 text-center text-xs text-muted">We use these details only to reply about your project. See our <a href="/privacy" className="underline">Privacy policy</a>.</p>
      </div>

      <aside className="rounded-3xl border border-line bg-white p-6 lg:sticky lg:top-24">
        <p className="text-xs font-semibold tracking-[0.14em] text-muted uppercase">Your request</p>
        <dl className="mt-4 divide-y divide-line text-sm">
          <div className="flex justify-between gap-4 py-2.5"><dt className="text-muted">Services</dt><dd className="text-right">{services.length ? services.join(", ") : "—"}</dd></div>
          <div className="flex justify-between gap-4 py-2.5"><dt className="text-muted">You are</dt><dd className="text-right">{type || "—"}</dd></div>
          <div className="flex justify-between gap-4 py-2.5"><dt className="text-muted">Timeline</dt><dd className="text-right">{timeline || "—"}</dd></div>
          <div className="flex justify-between gap-4 py-2.5"><dt className="text-muted">Budget</dt><dd className="text-right">{budgetText || "—"}</dd></div>
        </dl>
        <ol className="mt-6 space-y-3 text-sm text-ink/80">
          {["We reply within one working day.", "You sign a short agreement online.", "Pay the deposit, then follow every step live."].map((t, i) => (
            <li key={i} className="flex gap-3"><span className="grid size-6 shrink-0 place-items-center rounded-full border border-line text-xs">{i + 1}</span>{t}</li>
          ))}
        </ol>
      </aside>
    </form>
  );
}
