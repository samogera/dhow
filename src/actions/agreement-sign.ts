"use server";
import { headers } from "next/headers";
import { after } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { notifyStaff, sendEmail } from "@/lib/notify";
import { agreementHash } from "@/lib/agreement-terms";
import { loadAgreement } from "@/lib/agreements";
import { renderAgreementPdf } from "@/lib/agreement-pdf";
import { loadIssuer } from "@/lib/dhow-profile";
import { appUrl } from "@/lib/app-url";
import { clientPageUrl, fromName, letterHtml } from "@/lib/project-mail";
import { kes } from "@/lib/format";

export type SignState = { error?: string; ok?: string; signed?: boolean } | undefined;

const token = z.string().regex(/^[A-Za-z0-9_-]{24,64}$/);
const uuid = z.string().uuid();

/** The agreement, only if it belongs to the client whose private page this is. */
async function forPage(t: string, id: string) {
  const db = createAdminClient();
  const { data: c } = await db.from("clients").select("id, name, email").eq("portal_token", t).maybeSingle();
  if (!c) return null;
  const { data: a } = await db.from("agreements").select("*").eq("id", id).eq("client_id", c.id).maybeSingle();
  return a ? { db, client: c, a } : null;
}

const SignIn = z.object({
  token, id: uuid,
  name: z.string().trim().min(3, "Type your full name.").max(120),
  title: z.string().trim().max(120).optional().transform((v) => v || null),
  agree: z.literal("on", { message: "Tick the box to confirm you agree." }),
  confirm: z.literal("on", { message: "Tick the box to confirm your details are true." }),
  signature: z.string().max(400_000).regex(/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/, "Draw or upload your signature."),
});

/** Record the signature (the private page link was emailed to the client), then start the project and open the deposit for payment. */
export async function signAgreement(_: SignState, fd: FormData): Promise<SignState> {
  const p = SignIn.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0]?.message ?? "Check the form." };
  if (!(await rateLimit("sign", 10, 900))) return { error: "Too many attempts. Please wait 15 minutes." };
  const x = await forPage(p.data.token, p.data.id);
  if (!x) return { error: "This link isn't valid." };
  const { db, a, client } = x;
  if (a.status === "signed") return { signed: true };
  if (a.status !== "sent") return { error: "This agreement has been withdrawn. Please contact us." };
  // The text must be exactly what was issued.
  const items = (a.items as { description: string; amount: number }[]).map((i) => ({ description: i.description, amount: Number(i.amount) }));
  const input = { clientName: client.name, title: a.title, scope: a.scope, items, total: Number(a.total_kes), depositPct: Number(a.deposit_pct), startDate: a.start_date, endDate: a.end_date };
  if (agreementHash(input, a.terms) !== a.terms_hash) return { error: "This agreement has changed since it was issued. Please contact us." };

  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
  const { data: done } = await db.from("agreements").update({
    status: "signed", signed_name: p.data.name, signed_title: p.data.title, signed_email: client.email, signed_at: new Date().toISOString(),
    signed_ip: ip, signed_ua: (h.get("user-agent") ?? "").slice(0, 300), signature: p.data.signature, otp_hash: null, otp_expires_at: null,
  }).eq("id", a.id).eq("status", "sent").select("id");
  if (!done?.length) return { signed: true };

  // The project, with one task per line of the agreement so progress means something.
  const { data: lead } = a.lead_id ? await db.from("leads").select("owner").eq("id", a.lead_id).maybeSingle() : { data: null };
  const { data: proj } = await db.from("projects").insert({
    name: a.title, client_id: client.id, status: "todo", start_date: a.start_date, due_date: a.end_date, fee_kes: a.total_kes,
    description: a.scope, owner: lead?.owner ?? a.created_by,
  }).select("id").single();
  if (proj) {
    await db.from("tasks").insert(items.map((i) => ({ project_id: proj.id, title: i.description, status: "todo", assignee: lead?.owner ?? a.created_by })));
    await db.from("agreements").update({ project_id: proj.id }).eq("id", a.id);
    await db.from("invoices").update({ project_id: proj.id }).eq("agreement_id", a.id);
  }
  if (a.lead_id) await db.from("leads").update({ status: "won" }).eq("id", a.lead_id);
  await db.from("clients").update({ stage: "active" }).eq("id", client.id);

  after(async () => {
    const full = await loadAgreement(db, a.id);
    if (!full) return;
    const pdf = await renderAgreementPdf(full, await loadIssuer());
    const file = [{ filename: `Dhow-Partners-Agreement-${a.id.slice(0, 8).toUpperCase()}.pdf`, content: pdf }];
    const { data: page } = await db.from("clients").select("portal_token").eq("id", client.id).single();
    if (client.email) {
      await sendEmail({
        template: "agreement_signed", to: client.email, from: fromName(full.issued_by), attachments: file,
        subject: `Signed: ${a.title}`,
        html: letterHtml(`Hi ${p.data.name.split(/\s+/)[0]},\n\nThank you for signing. Your copy of the agreement is attached, and you can read it again any time on your project page.\n\n${Number(a.deposit_pct) > 0 ? "The deposit invoice is now on that page, ready to pay by M-Pesa or card. We start as soon as it's in." : "We'll get started straight away."}\n\nKind regards,`,
          { signer: full.issued_by ?? "The Dhow Partners team", button: page?.portal_token ? { label: "Open your project page", href: clientPageUrl(page.portal_token) } : undefined }),
      });
    }
    await notifyStaff(["finance", "admin"], `Signed: ${a.title} (${client.name})`, [`${p.data.name} signed the agreement for ${kes(Number(a.total_kes))}.`, "The project has been created with one task per line of the agreement."],
      { label: "Open the project", href: `${appUrl()}/admin/projects/${proj?.id ?? ""}` }).catch(() => undefined);
  });
  return { signed: true };
}
