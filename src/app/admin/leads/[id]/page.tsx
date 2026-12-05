import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff, seesMoney } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card, Field, Input, PageHeader, Textarea } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { Drawer } from "@/components/drawer";
import { ActionForm } from "@/components/forms";
import { saveLead, setLeadStatus } from "@/actions/admin";
import { cancelAgreement, createBalanceInvoice } from "@/actions/projects-flow";
import { leadDrafts } from "@/lib/lead-drafts";
import { clientPageUrl } from "@/lib/project-mail";
import { cn, day, kes, label } from "@/lib/format";
import { Composer } from "./composer";
import { AgreementBuilder } from "./agreement-builder";

export const metadata: Metadata = { title: "Lead" };
const STAGES = ["new", "contacted", "call_booked", "plan_sent", "won", "lost"] as const;
const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: "Africa/Nairobi", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default async function Lead({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const tab = (await searchParams).tab === "agreement" ? "agreement" : "conversation";
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const s = await requireStaff();
  const money = seesMoney(s.staffRole);
  const { data: l } = await s.supabase.from("leads").select("*").eq("id", id).maybeSingle();
  if (!l) notFound();
  const db = createAdminClient();
  const [{ data: messages }, { data: agreements }, { data: partners }, { data: client }] = await Promise.all([
    s.supabase.from("lead_messages").select("id, direction, subject, body, created_at, sent_by").eq("lead_id", id).order("created_at"),
    db.from("agreements").select("id, title, status, total_kes, deposit_pct, created_at, viewed_at, signed_name, signed_at, project_id").eq("lead_id", id).neq("status", "cancelled").order("created_at", { ascending: false }),
    s.supabase.from("partners").select("id, name").in("status", ["approved", "vetting"]).order("name"),
    l.client_id ? db.from("clients").select("id, portal_token").eq("id", l.client_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const agIds = (agreements ?? []).map((a) => a.id);
  const { data: invoices } = agIds.length && money
    ? await db.from("invoices").select("id, number, status, total_kes, paid_kes, agreement_id").in("agreement_id", agIds).neq("status", "cancelled").order("created_at")
    : { data: [] };
  const senders = [...new Set((messages ?? []).map((m) => m.sent_by).filter(Boolean))] as string[];
  const { data: people } = senders.length ? await db.from("profiles").select("id, full_name").in("id", senders) : { data: [] };
  const who = (uid: string | null) => people?.find((p) => p.id === uid)?.full_name ?? "Dhow Partners";
  const open = (agreements ?? []).find((a) => a.status === "sent");
  const page = client?.portal_token ? clientPageUrl(client.portal_token) : null;
  const firstMsg = messages?.[0];
  const thread = (messages ?? []).filter((m) => !(m === firstMsg && l.ref && m.direction === "in" && m.subject?.startsWith("Project request")));

  const facts: [string, string | null][] = [
    ["Who", [l.client_type, l.country].filter(Boolean).join(" · ") || null],
    ["Timeline", l.timeline], ["Budget", l.budget_label ?? (money && l.est_value_kes ? kes(l.est_value_kes) : null)],
    ["Email", l.email], ["Phone", l.phone], ["Received", `${day(l.created_at)}${l.source ? ` · ${l.source}` : ""}`],
  ];
  const tabLink = (t: string, text: string, n?: number) => (
    <Link href={t === "conversation" ? `/admin/leads/${id}` : `/admin/leads/${id}?tab=${t}`} aria-current={tab === t ? "page" : undefined}
      className={cn("-mb-px border-b-2 px-1 pb-3 text-sm transition", tab === t ? "border-navy-900 font-semibold text-navy-900" : "border-transparent text-muted hover:text-ink")}>
      {text}{n ? <span className="ml-1.5 text-faint">{n}</span> : null}
    </Link>
  );

  return (
    <>
      <p className="mb-2 text-sm"><Link href="/admin/leads" className="text-muted hover:text-ink">← Leads</Link></p>
      <PageHeader title={l.company ?? l.name} sub={[l.company ? l.name : null, l.ref, label(l.status)].filter(Boolean).join(" · ")}>
        <div className="flex flex-wrap items-center gap-2">
          <Drawer label="Edit" title={l.company ?? l.name} sub="Contact details, next step and notes" variant="outline" plus={false}>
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
          <form action={setLeadStatus} className="flex items-center gap-1.5">
            <input type="hidden" name="id" value={l.id} />
            <select name="status" defaultValue={l.status} aria-label="Stage" className="rounded-full border border-line bg-white px-3 py-2 text-sm">
              {STAGES.map((st) => <option key={st} value={st}>{label(st)}</option>)}
            </select>
            <SubmitButton className="rounded-full bg-navy-900 px-4 py-2 text-sm font-medium text-white">Move</SubmitButton>
          </form>
        </div>
      </PageHeader>

      {/* 1. What they asked for */}
      <Card>
        <p className="label">What they asked for</p>
        {l.services?.length ? (
          <div className="mt-2 flex flex-wrap gap-1.5">{l.services.map((x: string) => <span key={x} className="rounded-full bg-navy-900/[0.06] px-3 py-1 text-sm text-navy-900">{x}</span>)}</div>
        ) : <p className="mt-2 text-sm">{l.next_step ?? "No services recorded."}</p>}
        <dl className="mt-5 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
          {facts.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="mt-0.5 break-words">{v}</dd></div>)}
        </dl>
        {l.goals || l.brief || l.notes ? (
          <div className="mt-5 grid gap-4 border-t border-line pt-4 text-sm sm:grid-cols-2">
            {l.goals ? <div><p className="text-xs text-muted">Goals</p><p className="mt-1 whitespace-pre-line">{l.goals}</p></div> : null}
            {l.brief ? <div><p className="text-xs text-muted">Brief</p><p className="mt-1 whitespace-pre-line">{l.brief}</p></div> : null}
            {l.notes ? <div><p className="text-xs text-muted">Your notes</p><p className="mt-1 whitespace-pre-line">{l.notes}</p></div> : null}
          </div>
        ) : null}
      </Card>

      {/* 2 and 3: conversation, agreement */}
      <nav className="mt-6 flex gap-6 border-b border-line" aria-label="Lead sections">
        {tabLink("conversation", "Conversation", thread.length)}
        {tabLink("agreement", open ? "Agreement · waiting for signature" : (agreements ?? []).some((a) => a.status === "signed") ? "Agreement · signed" : "Agreement")}
      </nav>

      {tab === "conversation" ? (
        <div className="mt-4 space-y-4">
          <Card className="overflow-hidden p-0 sm:p-0">
            {thread.length ? (
              <ol className="divide-y divide-line">
                {thread.map((m) => {
                  const out = m.direction === "out";
                  const name = out ? who(m.sent_by) : (l.name ?? "Client");
                  return (
                    <li key={m.id} className="flex gap-4 px-5 py-4">
                      <span className={cn("grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold", out ? "bg-navy-900 text-white" : "bg-mint-100 text-green")}>{name.slice(0, 1).toUpperCase()}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                          <p className="text-sm"><span className="font-semibold">{name}</span><span className="text-muted">{out ? " · Dhow Partners" : ""}</span></p>
                          <p className="text-xs text-faint">{when(m.created_at)}</p>
                        </div>
                        {m.subject ? <p className="text-sm text-ink/80">{m.subject}</p> : null}
                        <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink/85">{m.body}</p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            ) : <p className="px-5 py-10 text-center text-sm text-muted">No messages yet. Your first reply moves the lead to Contacted.</p>}
          </Card>
          <Card>
            <p className="mb-3 text-sm font-semibold">Reply</p>
            <Composer leadId={l.id} to={l.email} drafts={leadDrafts(l)} />
          </Card>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {(agreements ?? []).map((a) => {
            const invs = (invoices ?? []).filter((i) => i.agreement_id === a.id);
            const billed = invs.reduce((n, i) => n + Number(i.total_kes), 0);
            return (
              <Card key={a.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold">{a.title}</p>
                    <p className="text-sm text-muted">
                      {money ? `${kes(Number(a.total_kes))} · ${Number(a.deposit_pct)}% deposit · ` : ""}sent {day(a.created_at)}
                      {a.status === "signed" ? ` · signed by ${a.signed_name}, ${day(a.signed_at)}` : a.viewed_at ? ` · opened ${day(a.viewed_at)}` : " · not opened yet"}
                    </p>
                  </div>
                  <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", a.status === "signed" ? "bg-mint-100 text-green" : "bg-amber-100 text-amber-800")}>{a.status === "signed" ? "Signed" : "Waiting for signature"}</span>
                </div>
                <div className="mt-4 flex flex-wrap gap-2 text-sm">
                  <a href={`/api/admin/agreements/${a.id}`} target="_blank" className="rounded-full border border-line px-3.5 py-1.5 hover:bg-sunken">{a.status === "signed" ? "Signed agreement (PDF)" : "Agreement (PDF)"}</a>
                  {page ? <a href={page} target="_blank" className="rounded-full border border-line px-3.5 py-1.5 hover:bg-sunken">Client&apos;s page</a> : null}
                  {a.project_id ? <Link href={`/admin/projects/${a.project_id}`} className="rounded-full border border-line px-3.5 py-1.5 hover:bg-sunken">Project</Link> : null}
                  {money && a.status === "sent" ? <form action={cancelAgreement}><input type="hidden" name="id" value={a.id} /><SubmitButton className="rounded-full px-3.5 py-1.5 text-bad hover:bg-bad/10">Withdraw</SubmitButton></form> : null}
                </div>
                {money && invs.length ? (
                  <ul className="mt-4 divide-y divide-line border-t border-line text-sm">
                    {invs.map((i) => (
                      <li key={i.id} className="flex items-center justify-between gap-3 py-2.5">
                        <Link href={`/admin/finance/invoices/${i.id}`} className="hover:underline">Invoice {i.number}</Link>
                        <span className="num">{kes(Number(i.total_kes))} · <span className={Number(i.paid_kes) >= Number(i.total_kes) ? "text-green" : "text-muted"}>{Number(i.paid_kes) >= Number(i.total_kes) ? "paid" : Number(i.paid_kes) > 0 ? `${kes(Number(i.paid_kes))} paid` : i.status === "draft" ? "draft" : "unpaid"}</span></span>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {money && a.status === "signed" && billed < Number(a.total_kes) ? (
                  <form action={createBalanceInvoice} className="mt-3"><input type="hidden" name="id" value={a.id} /><SubmitButton className="rounded-full bg-navy-900 px-4 py-2 text-sm font-medium text-white">Balance invoice ({kes(Number(a.total_kes) - billed)})</SubmitButton></form>
                ) : null}
              </Card>
            );
          })}
          {!open && money && l.status !== "lost" ? (
            <Card>
              <p className="text-sm font-semibold">{(agreements ?? []).length ? "New agreement" : "Send an agreement"}</p>
              <p className="mb-4 text-sm text-muted">Once you&apos;ve agreed scope and price. The deposit invoice goes with it, and standard terms are added automatically.</p>
              <AgreementBuilder leadId={l.id} title={l.services?.slice(0, 2).join(" and ") ?? l.name} partners={partners ?? []} />
            </Card>
          ) : null}
          {!money && !(agreements ?? []).length ? <p className="text-sm text-muted">No agreement yet. Finance or a director sends it.</p> : null}
        </div>
      )}
    </>
  );
}
