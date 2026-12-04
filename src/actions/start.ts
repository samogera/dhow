"use server";
import { after } from "next/server";
import { randomInt } from "node:crypto";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { notifyStaff, sendEmail } from "@/lib/notify";
import { appUrl } from "@/lib/app-url";
import { BUDGET_BANDS, CLIENT_TYPES, CURRENCIES, SERVICES, TIMELINES, bandKesMax, bandLabel, usdRates } from "@/lib/start-project";
import { fromName, letterHtml, replyAddress } from "@/lib/project-mail";

export type StartState = { error?: string; ref?: string; name?: string } | undefined;

const opt = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);
const In = z.object({
  services: z.array(z.enum(SERVICES as [string, ...string[]])).min(1, "Choose at least one thing you need.").max(20),
  client_type: z.enum(CLIENT_TYPES as [string, ...string[]], { message: "Tell us who you are." }),
  country: z.string().trim().min(2, "Where are you based?").max(80),
  goals: opt(1500),
  timeline: z.enum(TIMELINES.map((t) => t.key) as [string, ...string[]], { message: "Choose a timeline." }),
  budget: z.string().regex(/^(\d|unsure)$/, "Choose a budget range, or Not sure yet."),
  currency: z.enum(CURRENCIES as [string, ...string[]]).catch("USD"),
  brief: opt(4000),
  name: z.string().trim().min(2, "Enter your name.").max(120),
  company: opt(160),
  email: z.string().trim().toLowerCase().email("Enter a valid email so we can reply."),
  phone: opt(40),
  website: z.string().max(0).optional(), // hidden field: bots fill it, people don't
});

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newRef = () => `DP-${Array.from({ length: 5 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("")}`;

/** Public: a client tells us what they need. Becomes a lead with the request as the first message. */
export async function startProject(_: StartState, fd: FormData): Promise<StartState> {
  const p = In.safeParse({ ...Object.fromEntries(fd), services: fd.getAll("services") });
  if (!p.success) return { error: p.error.issues[0]?.message ?? "Check the form and try again." };
  if (p.data.website) return { ref: "DP-THANKS", name: p.data.name }; // a bot: pretend it worked
  if (!(await rateLimit("start-project", 4, 3600))) return { error: "You've sent a few requests already. Please email hello@dhowpartners.com instead." };

  const v = p.data;
  const rates = await usdRates();
  const band = v.budget === "unsure" ? null : Number(v.budget);
  const budgetLabel = band === null || band >= BUDGET_BANDS.length ? "Not sure yet" : bandLabel(band, v.currency, rates);
  const db = createAdminClient();

  let ref = newRef();
  let leadId: string | null = null;
  for (let i = 0; i < 4 && !leadId; i++) {
    const { data, error } = await db.from("leads").insert({
      name: v.name, company: v.company, email: v.email, phone: v.phone, source: "Start a project", status: "new",
      ref, services: v.services, client_type: v.client_type, country: v.country, goals: v.goals, brief: v.brief,
      timeline: v.timeline, budget_label: budgetLabel, budget_currency: v.currency,
      budget_kes_max: band === null ? null : bandKesMax(band, rates),
      next_step: "Reply to their request", next_step_date: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
    }).select("id").single();
    if (data) leadId = data.id;
    else if (error?.code === "23505") ref = newRef();
    else return { error: "We couldn't send your request. Please try again or email hello@dhowpartners.com." };
  }
  if (!leadId) return { error: "We couldn't send your request. Please try again." };

  const summary = [
    `Services: ${v.services.join(", ")}`,
    `About them: ${v.client_type}, based in ${v.country}`,
    `Timeline: ${v.timeline}`,
    `Budget: ${budgetLabel}`,
    v.goals ? `Goals: ${v.goals}` : null,
    v.brief ? `Brief: ${v.brief}` : null,
  ].filter(Boolean).join("\n");
  await db.from("lead_messages").insert({ lead_id: leadId, direction: "in", subject: `Project request ${ref}`, body: summary, from_email: v.email });

  const first = v.name.split(/\s+/)[0];
  after(async () => {
    await sendEmail({
      template: "project_request_received", to: v.email, from: fromName(null), replyTo: replyAddress(ref),
      subject: `We've received your request (${ref})`,
      html: letterHtml(
        `Hi ${first},\n\nThank you for telling us about your plans. Your request is with our team, and one of us will read it properly and reply within one working day, usually sooner.\n\nHere is how it works from here. We'll reply with any questions and let you know honestly whether it's something we can take on. Once we agree on the scope and price, you'll get a short agreement to sign online. After that you pay the deposit and can follow every step of the work on your own project page.\n\nIf anything changes in the meantime, just reply to this email.`,
        { signer: "The Dhow Partners team", note: `Your reference: ${ref}. You asked about: ${v.services.join(", ")}.` }),
      text: `Hi ${first},\n\nThank you for telling us about your plans. Your request (${ref}) is with our team and we'll reply within one working day.\n\nDhow Partners`,
    });
    await notifyStaff(["admin"], `New project request: ${v.company ?? v.name}`, [
      `${v.name}${v.company ? ` (${v.company})` : ""}, ${v.client_type.toLowerCase()} in ${v.country}.`,
      `Wants: ${v.services.join(", ")}.`, `Budget: ${budgetLabel}. Timeline: ${v.timeline}.`,
    ], { label: "Open the lead", href: `${appUrl()}/admin/leads/${leadId}` }).catch(() => undefined);
  });
  return { ref, name: first };
}
