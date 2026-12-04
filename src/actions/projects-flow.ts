"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { staffOrNull } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/notify";
import { clientPageUrl, fromName, letterHtml, replyAddress } from "@/lib/project-mail";
import { agreementHash, agreementTerms } from "@/lib/agreement-terms";
import { STAFF_ROLE_LABEL, type StaffRole } from "@/lib/types";
import { kes } from "@/lib/format";
import type { ActionState } from "@/components/forms";

const uuid = z.string().uuid();
const today = () => new Date().toISOString().slice(0, 10);
const plusDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

async function staffName(s: NonNullable<Awaited<ReturnType<typeof staffOrNull>>>) {
  return { name: s.profile?.full_name ?? "The Dhow Partners team", role: STAFF_ROLE_LABEL[s.staffRole as StaffRole] === "Director / owner" ? "Director" : null };
}

const MessageIn = z.object({
  lead_id: uuid,
  subject: z.string().trim().min(2, "Add a subject.").max(200),
  body: z.string().trim().min(10, "Write your message.").max(10000),
});

/** Email the client from the lead, keep a copy in the conversation, and move a new lead to Contacted. */
export async function sendLeadMessage(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await staffOrNull();
  if (!s) return { error: "Not allowed." };
  const p = MessageIn.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0]?.message ?? "Check the message." };
  if (/\[[^\]]{2,80}\]/.test(p.data.body)) return { error: "There's still a [placeholder] in the message. Fill it in or remove it before sending." };
  const db = createAdminClient();
  const { data: lead } = await db.from("leads").select("id, email, ref, status").eq("id", p.data.lead_id).single();
  if (!lead?.email) return { error: "This lead has no email address. Add one first." };

  const me = await staffName(s);
  const r = await sendEmail({
    template: "lead_message", to: lead.email, from: fromName(me.name), replyTo: replyAddress(lead.ref),
    subject: p.data.subject, html: letterHtml(p.data.body, { signer: me.name, role: me.role }),
    text: `${p.data.body}\n\n${me.name}\nDhow Partners`,
  });
  if (r && "error" in r && r.error && !("id" in r && r.id)) return { error: `The email didn't send: ${r.error}` };
  await db.from("lead_messages").insert({ lead_id: lead.id, direction: "out", subject: p.data.subject, body: p.data.body, to_email: lead.email, sent_by: s.user.id, provider_id: (r as { id?: string })?.id ?? null });
  await db.from("leads").update({ last_contact: today(), ...(lead.status === "new" ? { status: "contacted" } : {}) }).eq("id", lead.id);
  // No revalidatePath here: the form refreshes the page itself, which keeps the button from hanging.
  return { ok: `Sent to ${lead.email}.` };
}

const Item = z.object({ description: z.string().trim().min(2).max(300), amount: z.coerce.number().min(0).max(1e10), partner_id: z.string().uuid().nullable().optional() });
const AgreementIn = z.object({
  lead_id: uuid,
  title: z.string().trim().min(3, "Give the work a short title.").max(160),
  scope: z.string().trim().min(10, "Describe what's included.").max(6000),
  deposit_pct: z.coerce.number().min(0).max(100),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")).transform((v) => v || null),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")).transform((v) => v || null),
  note: z.string().trim().max(3000).optional().transform((v) => v || ""),
  items: z.string().transform((s, ctx) => {
    try { return z.array(Item).min(1).max(30).parse(JSON.parse(s)); }
    catch { ctx.addIssue({ code: "custom", message: "Add at least one line with a description and an amount." }); return z.NEVER; }
  }),
});

/** From what you agreed: the agreement, the client (if new), the deposit invoice, and the email with their page. */
export async function createAgreement(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await staffOrNull(["finance"]);
  if (!s) return { error: "Only finance and directors can send agreements." };
  const p = AgreementIn.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0]?.message ?? "Check the agreement." };
  const v = p.data;
  if (v.start_date && v.end_date && v.end_date < v.start_date) return { error: "The end date is before the start date." };
  const total = Math.round(v.items.reduce((n, i) => n + i.amount, 0) * 100) / 100;
  if (total <= 0) return { error: "The total must be more than zero." };

  const db = createAdminClient();
  const { data: lead } = await db.from("leads").select("id, name, company, email, phone, country, ref, client_id").eq("id", v.lead_id).single();
  if (!lead?.email) return { error: "This lead has no email address. Add one first." };
  const { count: open } = await db.from("agreements").select("id", { count: "exact", head: true }).eq("lead_id", lead.id).eq("status", "sent");
  if (open) return { error: "There's already an agreement waiting for signature. Cancel it first to send a new one." };

  // The client record and their private page.
  let clientId = lead.client_id as string | null;
  if (!clientId) {
    const { data: c, error } = await db.from("clients").insert({
      name: lead.company || lead.name, email: lead.email, phone: lead.phone, country: lead.country || "Kenya", stage: "onboarding",
      account_lead: s.user.id, portal_token: randomBytes(24).toString("base64url"),
    }).select("id").single();
    if (error || !c) return { error: "Couldn't create the client." };
    clientId = c.id;
    await db.from("leads").update({ client_id: clientId }).eq("id", lead.id);
  }
  const { data: client } = await db.from("clients").select("id, name, portal_token").eq("id", clientId).single();
  let token = client?.portal_token as string | null;
  if (!token) {
    token = randomBytes(24).toString("base64url");
    await db.from("clients").update({ portal_token: token }).eq("id", clientId);
  }

  const items = v.items.map((i) => ({ description: i.description, amount: i.amount, partner_id: i.partner_id ?? null }));
  const input = { clientName: client!.name, title: v.title, scope: v.scope, items: items.map(({ description, amount }) => ({ description, amount })), total, depositPct: v.deposit_pct, startDate: v.start_date, endDate: v.end_date };
  const terms = agreementTerms(input).join("\n\n");
  const { data: ag, error: ae } = await db.from("agreements").insert({
    lead_id: lead.id, client_id: clientId, title: v.title, scope: v.scope, items, total_kes: total, deposit_pct: v.deposit_pct,
    start_date: v.start_date, end_date: v.end_date, terms, terms_hash: agreementHash(input, terms), created_by: s.user.id,
  }).select("id").single();
  if (ae || !ag) return { error: "Couldn't save the agreement." };

  // The deposit invoice. It shows on the client's page, payable, once they've signed.
  const deposit = Math.round(total * v.deposit_pct) / 100;
  if (deposit > 0) {
    const { data: inv } = await db.from("invoices").insert({
      client_id: clientId, issue_date: today(), due_date: plusDays(7), vat_rate: 0, status: "sent", sent_at: new Date().toISOString(),
      notes: `Deposit under the agreement "${v.title}".`, created_by: s.user.id, agreement_id: ag.id,
    }).select("id").single();
    if (inv) {
      await db.from("invoice_items").insert({ invoice_id: inv.id, description: `Deposit (${v.deposit_pct}%): ${v.title}`, quantity: 1, unit_price_kes: deposit, sort: 0 });
      await db.rpc("recalc_invoice", { p_invoice: inv.id });
      await db.from("agreements").update({ deposit_invoice_id: inv.id }).eq("id", ag.id);
    }
  }

  const me = await staffName(s);
  const first = lead.name.split(/\s+/)[0];
  const body = `Hi ${first},\n\n${v.note ? `${v.note}\n\n` : ""}As agreed, your agreement for ${v.title} is ready. Please read it through and sign it online. It takes a couple of minutes, and we'll email you a short code to confirm it's you.\n\n${deposit > 0 ? `Once it's signed, the deposit invoice (${kes(deposit)}) appears on the same page, and you can pay by M-Pesa or card. ` : ""}Work starts as soon as ${deposit > 0 ? "the deposit is in" : "it's signed"}, and you can follow every step on that page.\n\nIf anything in it doesn't look right, just reply before signing and we'll sort it out.\n\nKind regards,`;
  const subject = `Your agreement to sign: ${v.title}`;
  const r = await sendEmail({
    template: "agreement_sent", to: lead.email, from: fromName(me.name), replyTo: replyAddress(lead.ref), subject,
    html: letterHtml(body, { signer: me.name, role: me.role, button: { label: "Read and sign the agreement", href: clientPageUrl(token) } }),
    text: `${body}\n\n${clientPageUrl(token)}\n\n${me.name}\nDhow Partners`,
  });
  await db.from("lead_messages").insert({ lead_id: lead.id, direction: "out", subject, body: `${body}\n\n[Agreement link sent: ${v.title}, total ${kes(total)}]`, to_email: lead.email, sent_by: s.user.id, provider_id: (r as { id?: string })?.id ?? null });
  await db.from("leads").update({ status: "plan_sent", last_contact: today(), est_value_kes: total }).eq("id", lead.id);
  return { ok: `Agreement sent to ${lead.email}.` };
}

/** Withdraw an agreement that hasn't been signed; its unpaid deposit invoice is cancelled too. */
export async function cancelAgreement(fd: FormData) {
  const s = await staffOrNull(["finance"]);
  if (!s) return;
  const id = uuid.safeParse(fd.get("id"));
  if (!id.success) return;
  const db = createAdminClient();
  const { data: a } = await db.from("agreements").select("id, lead_id, status, deposit_invoice_id").eq("id", id.data).single();
  if (!a || a.status !== "sent") return;
  await db.from("agreements").update({ status: "cancelled" }).eq("id", a.id);
  if (a.deposit_invoice_id) await db.from("invoices").update({ status: "cancelled" }).eq("id", a.deposit_invoice_id).eq("paid_kes", 0);
  if (a.lead_id) revalidatePath(`/admin/leads/${a.lead_id}`);
}

/** The rest of the fee as a draft invoice, ready to check and send from Finance. */
export async function createBalanceInvoice(fd: FormData) {
  const s = await staffOrNull(["finance"]);
  if (!s) return;
  const id = uuid.safeParse(fd.get("id"));
  if (!id.success) return;
  const db = createAdminClient();
  const { data: a } = await db.from("agreements").select("id, title, client_id, project_id, total_kes, status").eq("id", id.data).single();
  if (!a || a.status !== "signed") return;
  const { data: invs } = await db.from("invoices").select("total_kes").eq("agreement_id", a.id).neq("status", "cancelled");
  const billed = (invs ?? []).reduce((n, i) => n + Number(i.total_kes), 0);
  const left = Math.round((Number(a.total_kes) - billed) * 100) / 100;
  if (left <= 0) return;
  const { data: inv } = await db.from("invoices").insert({
    client_id: a.client_id, project_id: a.project_id, agreement_id: a.id, issue_date: today(), due_date: plusDays(7), vat_rate: 0,
    notes: `Balance under the agreement "${a.title}".`, created_by: s.user.id,
  }).select("id").single();
  if (!inv) return;
  await db.from("invoice_items").insert({ invoice_id: inv.id, description: `Balance: ${a.title}`, quantity: 1, unit_price_kes: left, sort: 0 });
  await db.rpc("recalc_invoice", { p_invoice: inv.id });
  redirect(`/admin/finance/invoices/${inv.id}`);
}

/** Record the KRA eTIMS number for an invoice; it then shows on the invoice and receipt. */
export async function saveEtimsNumber(fd: FormData) {
  const s = await staffOrNull(["finance"]);
  if (!s) return;
  const id = uuid.safeParse(fd.get("id"));
  const no = z.string().trim().max(80).safeParse(fd.get("etims_number"));
  if (!id.success || !no.success) return;
  await createAdminClient().from("invoices").update({ etims_number: no.data || null }).eq("id", id.data);
  revalidatePath(`/admin/finance/invoices/${id.data}`);
}
