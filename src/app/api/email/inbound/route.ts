import { NextResponse } from "next/server";
import { createHmac } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/notify";
import { safeEqual } from "@/lib/crypto";
import { appUrl } from "@/lib/app-url";
import { escapeHtml } from "@/lib/format";

export const runtime = "nodejs";

// Client replies to project emails come back here (Resend inbound, event "email.received").
// They go to lead+<ref>@<EMAIL_INBOUND_DOMAIN>; we add the reply to that lead's conversation
// and forward a copy to the shared inbox.

/** Resend signs webhooks the Svix way: HMAC-SHA256 over "id.timestamp.body" with the base64 secret. */
function validSignature(body: string, h: Headers) {
  const secret = process.env.RESEND_INBOUND_SECRET;
  const id = h.get("svix-id"), ts = h.get("svix-timestamp"), sig = h.get("svix-signature");
  if (!secret || !id || !ts || !sig) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  const expected = createHmac("sha256", Buffer.from(secret.replace(/^whsec_/, ""), "base64")).update(`${id}.${ts}.${body}`).digest("base64");
  return sig.split(" ").some((part) => safeEqual(part.split(",")[1] ?? "", expected));
}

/** Keep only the new part of a reply: drop quoted history and signatures from common mail apps. */
function newText(text: string) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const cut = lines.findIndex((l) => /^\s*>/.test(l) || /^On .+wrote:\s*$/.test(l) || /^-{2,}\s*Original Message/i.test(l) || /^From: .+/.test(l) || /^_{5,}/.test(l) || /^Sent from my /i.test(l));
  return (cut >= 0 ? lines.slice(0, cut) : lines).join("\n").trim().slice(0, 10000);
}

export async function POST(req: Request) {
  const raw = await req.text();
  if (!validSignature(raw, req.headers)) return NextResponse.json({ error: "Bad signature" }, { status: 401 });
  const event = JSON.parse(raw) as { type?: string; data?: { email_id?: string; to?: string[]; from?: string; subject?: string } };
  if (event.type !== "email.received" || !event.data?.email_id) return NextResponse.json({ ok: true });

  const ref = (event.data.to ?? []).map((t) => t.match(/lead\+(dp-[a-z0-9]{5})@/i)?.[1]).find(Boolean)?.toUpperCase();
  if (!ref) return NextResponse.json({ ok: true });
  const db = createAdminClient();
  const { data: lead } = await db.from("leads").select("id, name, company").eq("ref", ref).maybeSingle();
  if (!lead) return NextResponse.json({ ok: true });

  // The webhook carries only metadata; fetch the message itself.
  const r = await fetch(`https://api.resend.com/emails/receiving/${event.data.email_id}`, { headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}` } });
  if (!r.ok) return NextResponse.json({ error: "Couldn't fetch the email" }, { status: 502 });
  const mail = (await r.json()) as { text?: string | null; html?: string | null; subject?: string; from?: string };
  const text = newText(mail.text ?? (mail.html ?? "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " "));
  if (!text) return NextResponse.json({ ok: true });

  const { error } = await db.from("lead_messages").insert({
    lead_id: lead.id, direction: "in", subject: mail.subject ?? event.data.subject ?? null, body: text, from_email: mail.from ?? event.data.from ?? null, provider_id: event.data.email_id,
  });
  if (error?.code === "23505") return NextResponse.json({ ok: true }); // already saved (webhook retry)
  await db.from("leads").update({ last_contact: new Date().toISOString().slice(0, 10) }).eq("id", lead.id);

  const link = `${appUrl()}/admin/leads/${lead.id}`;
  await sendEmail({
    template: "lead_reply_copy", to: process.env.HELP_INBOX ?? "hello@dhowpartners.com", replyTo: mail.from ?? undefined,
    subject: `Reply from ${lead.company ?? lead.name} (${ref}): ${mail.subject ?? ""}`,
    html: `<p style="font-family:sans-serif;white-space:pre-line">${escapeHtml(text)}</p><p style="font-family:sans-serif"><a href="${link}">Open the conversation</a></p>`,
  });
  return NextResponse.json({ ok: true });
}
