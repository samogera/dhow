import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff, seesMoney } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card, CardHeader, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { saveLead, setLeadStatus } from "@/actions/admin";
import { Drawer } from "@/components/drawer";
import { ActionForm } from "@/components/forms";
import { Field, Input, Textarea } from "@/components/ui";
import { cancelAgreement, createBalanceInvoice } from "@/actions/projects-flow";
import { leadDrafts } from "@/lib/lead-drafts";
import { clientPageUrl } from "@/lib/project-mail";
import { cn, day, kes, label } from "@/lib/format";
import { Composer } from "./composer";
import { AgreementBuilder } from "./agreement-builder";

export const metadata: Metadata = { title: "Lead" };
const STAGES = ["new", "contacted", "call_booked", "plan_sent", "won", "lost"] as const;

export default async function Lead({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const s = await requireStaff();
  const money = seesMoney(s.staffRole);
  const { data: l } = await s.supabase.from("leads").select("*").eq("id", id).maybeSingle();
  if (!l) notFound();
  const db = createAdminClient();
  const [{ data: messages }, { data: agreements }, { data: partners }, { data: client }] = await Promise.all([
    s.supabase.from("lead_messages").select("id, direction, subject, body, created_at, sent_by").eq("lead_id", id).order("created_at"),
    db.from("agreements").select("id, title, status, total_kes, deposit_pct, created_at, viewed_at, signed_name, signed_at, project_id, deposit_invoice_id").eq("lead_id", id).order("created_at", { ascending: false }),
    s.supabase.from("partners").select("id, name").in("status", ["approved", "vetting"]).order("name"),
    l.client_id ? db.from("clients").select("id, portal_token").eq("id", l.client_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const senders = [...new Set((messages ?? []).map((m) => m.sent_by).filter(Boolean))] as string[];
  const { data: people } = senders.length ? await db.from("profiles").select("id, full_name").in("id", senders) : { data: [] };
  const who = (uid: string | null) => people?.find((p) => p.id === uid)?.full_name ?? "Dhow Partners";
  const open = (agreements ?? []).find((a) => a.status === "sent");
  const signed = (agreements ?? []).filter((a) => a.status === "signed");

  const facts: [string, string | null][] = [
    ["Reference", l.ref], ["Services", l.services?.join(", ") ?? null], ["About them", [l.client_type, l.country].filter(Boolean).join(", ") || null],
    ["Timeline", l.timeline], ["Budget", l.budget_label], ["Goals", l.goals], ["Brief", l.brief],
    ["Email", l.email], ["Phone", l.phone], ["Source", l.source], ["Next step", l.next_step ? `${l.next_step}${l.next_step_date ? ` (${day(l.next_step_date)})` : ""}` : null], ["Notes", l.notes],
  ];

  return (
    <>
      <p className="mb-2 text-sm"><Link href="/admin/leads" className="text-muted hover:text-ink">← Leads</Link></p>
      <PageHeader title={l.company ?? l.name} sub={`${l.company ? `${l.name} · ` : ""}${label(l.status)}${l.ref ? ` · ${l.ref}` : ""}`}>
        <div className="flex flex-wrap items-center gap-2">
        <Drawer label="Edit details" title={l.company ?? l.name} sub="Contact details, next step and notes" variant="outline" plus={false}>
          <ActionForm action={saveLead} submit="Save" className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="id" value={l.id} />
            <input type="hidden" name="status" value={l.status} />
            <Field label="Name"><Input name="name" required defaultValue={l.name} /></Field>
            <Field label="Company"><Input name="company" defaultValue={l.company ?? ""} /></Field>
            <Field label="Email"><Input name="email" type="email" defaultValue={l.email ?? ""} /></Field>
            <Field label="Phone"><Input name="phone" defaultValue={l.phone ?? ""} /></Field>
            <Field label="Source"><Input name="source" defaultValue={l.source ?? ""} /></Field>
            {money ? <Field label="Estimated value (KES)"><Input name="est_value_kes" type="number" min="0" step="1000" defaultValue={l.est_value_kes ?? ""} /></Field> : <input type="hidden" name="est_value_kes" value={l.est_value_kes ?? ""} />}
            <Field label="Last spoke"><Input name="last_contact" type="date" defaultValue={l.last_contact ?? ""} /></Field>
            <Field label="Next step date"><Input name="next_step_date" type="date" defaultValue={l.next_step_date ?? ""} /></Field>
            <div className="sm:col-span-2"><Field label="Next step"><Input name="next_step" defaultValue={l.next_step ?? ""} /></Field></div>
            <div className="sm:col-span-2"><Field label="Notes (only staff see these)"><Textarea name="notes" rows={5} defaultValue={l.notes ?? ""} /></Field></div>
          </ActionForm>
        </Drawer>
        <form action={setLeadStatus} className="flex items-center gap-2">
          <input type="hidden" name="id" value={l.id} />
          <select name="status" defaultValue={l.status} aria-label="Stage" className="rounded-full border border-line bg-white px-3 py-2 text-sm">
            {STAGES.map((st) => <option key={st} value={st}>{label(st)}</option>)}
          </select>
          <SubmitButton className="rounded-full bg-navy-900 px-4 py-2 text-sm font-medium text-white">Move</SubmitButton>
        </form>
        </div>
      </PageHeader>

      <div className="grid gap-4 lg:grid-cols-[1fr_380px] lg:items-start">
        <div className="space-y-4">
          <Card>
            <CardHeader title="Conversation" sub="Every email to and from the client, oldest first." />
            {messages?.length ? (
              <ol className="space-y-3">
                {messages.map((m) => (
                  <li key={m.id} className={cn("rounded-2xl p-4 text-sm", m.direction === "out" ? "ml-6 bg-navy-900/[0.05]" : "mr-6 border border-line bg-white")}>
                    <p className="text-xs text-muted">{m.direction === "out" ? `${who(m.sent_by)} → client` : `${l.name} → Dhow`} · {new Date(m.created_at).toLocaleString("en-GB", { timeZone: "Africa/Nairobi", dateStyle: "medium", timeStyle: "short" })}</p>
                    {m.subject ? <p className="mt-1 font-medium">{m.subject}</p> : null}
                    <p className="mt-1.5 whitespace-pre-line leading-relaxed text-ink/85">{m.body}</p>
                  </li>
                ))}
              </ol>
            ) : <p className="text-sm text-muted">No messages yet.</p>}
          </Card>
          <Card>
            <CardHeader title="Reply" sub="Pick a starting point, make it yours, send. It goes from hello@dhowpartners.com with your name." />
            <Composer leadId={l.id} to={l.email} drafts={leadDrafts(l)} />
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title="What they asked for" />
            <dl className="space-y-2.5 text-sm">
              {facts.filter(([, v]) => v).map(([k, v]) => (
                <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="whitespace-pre-line">{v}</dd></div>
              ))}
            </dl>
          </Card>

          {signed.map((a) => (
            <Card key={a.id}>
              <CardHeader title="Signed" sub={`${a.title} · ${a.signed_name}, ${day(a.signed_at)}`} />
              <div className="flex flex-wrap gap-2 text-sm">
                {a.project_id ? <Link href={`/admin/projects/${a.project_id}`} className="rounded-full border border-line px-3 py-1.5">Project</Link> : null}
                {money && a.deposit_invoice_id ? <Link href={`/admin/finance/invoices/${a.deposit_invoice_id}`} className="rounded-full border border-line px-3 py-1.5">Deposit invoice</Link> : null}
                {money ? (
                  <form action={createBalanceInvoice}><input type="hidden" name="id" value={a.id} /><SubmitButton className="rounded-full bg-navy-900 px-3 py-1.5 text-white">Balance invoice</SubmitButton></form>
                ) : null}
              </div>
            </Card>
          ))}

          {open ? (
            <Card>
              <CardHeader title="Waiting for signature" sub={`${open.title} · ${kes(Number(open.total_kes))} · sent ${day(open.created_at)}${open.viewed_at ? ` · opened ${day(open.viewed_at)}` : " · not opened yet"}`} />
              <div className="flex flex-wrap items-center gap-3 text-sm">
                {client?.portal_token ? <a href={clientPageUrl(client.portal_token)} target="_blank" className="text-navy-700 underline">See their page</a> : null}
                {money ? <form action={cancelAgreement}><input type="hidden" name="id" value={open.id} /><SubmitButton className="text-bad underline">Withdraw</SubmitButton></form> : null}
              </div>
            </Card>
          ) : money && l.status !== "lost" ? (
            <Card>
              <CardHeader title={signed.length ? "Another agreement" : "Agreement"} sub="Once you've agreed scope and price, send it to sign. The deposit invoice goes with it." />
              <AgreementBuilder leadId={l.id} title={l.services?.slice(0, 2).join(" and ") ?? l.name} partners={partners ?? []} />
            </Card>
          ) : null}
        </div>
      </div>
    </>
  );
}
