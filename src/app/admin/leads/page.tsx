import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff, seesMoney } from "@/lib/auth";
import { ActionForm } from "@/components/forms";
import { Drawer } from "@/components/drawer";
import { Card, Field, Input, PageHeader, Select } from "@/components/ui";
import { cn, day, kes, label } from "@/lib/format";
import { importLeads, saveLead } from "@/actions/admin";
import { Textarea } from "@/components/ui";

export const metadata: Metadata = { title: "Leads" };
const STAGES = ["new", "contacted", "call_booked", "plan_sent", "won", "lost"] as const;

type L = { status: string };
const TABS: { key: string; label: string; test: (l: L) => boolean }[] = [
  { key: "open", label: "Open", test: (l) => !["won", "lost"].includes(l.status) },
  { key: "new", label: "New", test: (l) => l.status === "new" },
  { key: "contacted", label: "Talking", test: (l) => ["contacted", "call_booked"].includes(l.status) },
  { key: "plan_sent", label: "Agreement sent", test: (l) => l.status === "plan_sent" },
  { key: "won", label: "Won", test: (l) => l.status === "won" },
  { key: "lost", label: "Lost", test: (l) => l.status === "lost" },
  { key: "all", label: "All", test: () => true },
];
const TONE: Record<string, string> = {
  new: "bg-mint-100 text-green", contacted: "bg-navy-900/[0.06] text-navy-900", call_booked: "bg-navy-900/[0.06] text-navy-900",
  plan_sent: "bg-amber-100 text-amber-800", won: "bg-mint-100 text-green", lost: "bg-sunken text-muted",
};
function ago(iso: string) {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 60) return m <= 1 ? "just now" : `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d < 30 ? `${d} d ago` : day(iso);
}

export default async function Leads({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const searchParams_f = (await searchParams).f ?? "open";
  const s = await requireStaff();
  const money = seesMoney(s.staffRole);
  const { data: leads } = await s.supabase.from("leads").select("id, name, company, status, services, budget_label, timeline, country, source, est_value_kes, next_step, next_step_date, notes, created_at");
  const today = new Date().toISOString().slice(0, 10);
  const f = TABS.some((t) => t.key === searchParams_f) ? searchParams_f : "open";
  const tab = TABS.find((t) => t.key === f)!;
  const shown = (leads ?? []).filter(tab.test).sort((a, b) => b.created_at.localeCompare(a.created_at));

  return (
    <>
      <PageHeader title="Leads" sub="Requests from Start a project and people you add. Open one to see the details and reply.">
        <div className="flex flex-wrap gap-2">
        <Drawer label="Upload a list" title="Upload people to talk to" sub="A CSV from Excel or Google Sheets, or paste rows. Columns: name, company, email, phone, notes." variant="outline">
          <ActionForm action={importLeads} submit="Add to leads" className="space-y-4">
            <input type="file" name="file" accept=".csv,text/csv,text/plain" className="block w-full text-sm text-muted file:mr-3 file:rounded-full file:border-0 file:bg-navy-900 file:px-4 file:py-2 file:text-xs file:font-medium file:text-white" />
            <Field label="Or paste here" hint="One person per line, values separated by commas"><Textarea name="rows" rows={6} placeholder={"Name, Company, Email, Phone, Notes\nJane Wanjiku, Acme Ltd, jane@acme.co.ke, 0712 345 678, Met at KNCCI breakfast"} /></Field>
            <Field label="Where the list came from"><Input name="source" placeholder="e.g. ACIS 2026 event" /></Field>
          </ActionForm>
        </Drawer>
        <Drawer label="New lead" title="New lead" sub="Only what they need is required. Fill in the rest later.">
          <ActionForm action={saveLead} submit="Add lead" className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2"><Field label="What they need"><Input name="name" required placeholder="Company setup for a solar distributor" /></Field></div>
            <Field label="Company"><Input name="company" /></Field>
            <Field label="Source"><Select name="source" defaultValue="Website">{["Website", "Referral", "LinkedIn", "Event", "WhatsApp", "Partner firm", "Directory", "Other"].map((x) => <option key={x}>{x}</option>)}</Select></Field>
            <Field label="Email"><Input name="email" type="email" /></Field>
            <Field label="Phone"><Input name="phone" /></Field>
            {money ? <Field label="Estimated value (KES)"><Input name="est_value_kes" type="number" min="0" step="1000" /></Field> : null}
            <Field label="Stage"><Select name="status" defaultValue="new">{STAGES.map((st) => <option key={st} value={st}>{label(st)}</option>)}</Select></Field>
            <Field label="Next step"><Input name="next_step" /></Field>
            <Field label="Next step date"><Input name="next_step_date" type="date" /></Field>
            <div className="sm:col-span-2"><Field label="How it's going"><Textarea name="notes" rows={3} /></Field></div>
          </ActionForm>
        </Drawer>
        </div>
      </PageHeader>
      <nav className="mb-4 flex flex-wrap gap-1.5" aria-label="Filter leads">
        {TABS.map((t) => {
          const n = (leads ?? []).filter(t.test).length;
          return (
            <Link key={t.key} href={t.key === "open" ? "/admin/leads" : `/admin/leads?f=${t.key}`} aria-current={f === t.key ? "page" : undefined}
              className={cn("rounded-full px-3.5 py-1.5 text-sm transition", f === t.key ? "bg-navy-900 text-white" : "bg-white text-ink/75 hover:text-ink")}>
              {t.label} <span className={f === t.key ? "text-white/70" : "text-faint"}>{n}</span>
            </Link>
          );
        })}
      </nav>

      <Card className="overflow-hidden p-0 sm:p-0">
        {shown.length ? (
          <ul className="divide-y divide-line">
            {shown.map((l) => {
              const fresh = l.status === "new";
              const late = l.next_step_date && l.next_step_date < today && !["won", "lost"].includes(l.status);
              return (
                <li key={l.id}>
                  <Link href={`/admin/leads/${l.id}`} className="group flex items-center gap-4 px-5 py-4 transition hover:bg-sunken/60">
                    <span aria-hidden className={cn("size-2 shrink-0 rounded-full", fresh ? "bg-green" : "bg-transparent")} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-2">
                        <p className={cn("truncate text-[15px]", fresh ? "font-semibold" : "font-medium")}>{l.company ?? l.name}</p>
                        {l.company ? <p className="truncate text-sm text-muted">{l.name}</p> : null}
                      </div>
                      <p className="mt-0.5 truncate text-sm text-ink/70">
                        {l.services?.length ? l.services.join(", ") : (l.next_step ?? l.notes ?? "No details yet")}
                      </p>
                      <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted">
                        {l.budget_label ? <span>{l.budget_label}</span> : money && l.est_value_kes ? <span className="num">{kes(l.est_value_kes)}</span> : null}
                        {l.timeline ? <span>{l.timeline}</span> : null}
                        {l.country ? <span>{l.country}</span> : null}
                        {l.source ? <span>{l.source}</span> : null}
                        {late ? <span className="font-medium text-bad">Follow-up overdue</span> : null}
                      </p>
                    </div>
                    <div className="hidden shrink-0 text-right sm:block">
                      <span className={cn("inline-block rounded-full px-2.5 py-1 text-xs font-medium", TONE[l.status] ?? "bg-sunken text-ink/70")}>{label(l.status)}</span>
                      <p className="mt-1 text-xs text-faint">{ago(l.created_at)}</p>
                    </div>
                    <span aria-hidden className="text-faint transition group-hover:translate-x-0.5 group-hover:text-ink">→</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="px-5 py-14 text-center text-sm text-muted">{f === "open" ? "No open leads. New requests from Start a project land here." : "Nothing here."}</p>
        )}
      </Card>
    </>
  );
}
