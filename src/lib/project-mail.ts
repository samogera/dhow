import "server-only";
import { escapeHtml } from "@/lib/format";
import { appUrl } from "@/lib/app-url";

// Emails in the project conversation look like a personal letter from the person who wrote them,
// not a newsletter: plain paragraphs, their name, one small footer.

const INBOX = process.env.HELP_INBOX ?? "hello@dhowpartners.com";

/** The From line: "Samuel Ogera · Dhow Partners <hello@…>". */
export function fromName(name: string | null | undefined) {
  const addr = (process.env.EMAIL_FROM ?? `Dhow Partners <${INBOX}>`).match(/<([^>]+)>/)?.[1] ?? INBOX;
  return `${name ? `${name.replace(/[<>"]/g, "")} · ` : ""}Dhow Partners <${addr}>`;
}

/** Where client replies go. With an inbound domain set up, replies land back on the lead; otherwise in the shared inbox. */
export function replyAddress(ref: string | null | undefined) {
  const domain = process.env.EMAIL_INBOUND_DOMAIN;
  return domain && ref ? `lead+${ref.toLowerCase()}@${domain}` : INBOX;
}

/** Plain text (blank line between paragraphs) as a simple, readable HTML letter.
 *  Optional: a small table of facts (e.g. the request), and numbered next steps. */
export function letterHtml(body: string, opts: {
  signer?: string | null; role?: string | null; button?: { label: string; href: string }; note?: string;
  facts?: [string, string][]; steps?: string[];
} = {}) {
  const P = "margin:0 0 16px;font-size:15px;line-height:1.6;color:#1c2733";
  const paras = body.trim().split(/\n\s*\n/).map((p) => `<p style="${P}">${escapeHtml(p).replace(/\n/g, "<br>")}</p>`).join("");
  const facts = opts.facts?.length
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:4px 0 22px;border:1px solid #e3e8ed;border-radius:12px;border-collapse:separate">${opts.facts.map(([k, v], i) =>
        `<tr><td style="padding:10px 14px;font-size:13px;color:#6b7785;width:34%;vertical-align:top;${i ? "border-top:1px solid #eef1f4;" : ""}">${escapeHtml(k)}</td><td style="padding:10px 14px;font-size:14px;color:#1c2733;${i ? "border-top:1px solid #eef1f4;" : ""}">${escapeHtml(v)}</td></tr>`).join("")}</table>` : "";
  const steps = opts.steps?.length
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 18px">${opts.steps.map((t, i) =>
        `<tr><td style="vertical-align:top;padding:0 12px 10px 0"><span style="display:inline-block;width:22px;height:22px;line-height:22px;text-align:center;border-radius:999px;background:#eef4f8;color:#00395f;font-size:12px;font-weight:600">${i + 1}</span></td><td style="padding:2px 0 10px;font-size:14px;line-height:1.5;color:#1c2733">${escapeHtml(t)}</td></tr>`).join("")}</table>` : "";
  const button = opts.button
    ? `<p style="margin:24px 0"><a href="${escapeHtml(opts.button.href)}" style="display:inline-block;background:#00395f;color:#fff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:999px">${escapeHtml(opts.button.label)}</a></p>` : "";
  // One signature line: a person gets "Name / Title, Dhow Partners"; the team just "Dhow Partners".
  const team = !opts.signer || /dhow partners/i.test(opts.signer);
  const sign = team
    ? `<p style="margin:22px 0 0;font-size:15px;color:#1c2733">Dhow Partners</p>`
    : `<p style="margin:22px 0 0;font-size:15px;line-height:1.5;color:#1c2733">${escapeHtml(opts.signer!)}<br><span style="color:#6b7785">${opts.role ? `${escapeHtml(opts.role)}, ` : ""}Dhow Partners</span></p>`;
  const note = opts.note ? `<p style="margin:20px 0 0;font-size:13px;line-height:1.5;color:#6b7785">${escapeHtml(opts.note)}</p>` : "";
  return `<!doctype html><html><body style="margin:0;background:#ffffff"><div style="max-width:600px;margin:0 auto;padding:28px 22px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">${paras}${facts}${steps}${button}${sign}${note}<hr style="border:0;border-top:1px solid #e3e8ed;margin:28px 0 14px"><p style="margin:0;font-size:12px;color:#8a95a1">Dhow Partners Limited · Nairobi, Kenya · <a href="https://dhowpartners.com" style="color:#8a95a1">dhowpartners.com</a></p></div></body></html>`;
}

export function clientPageUrl(token: string) {
  return `${appUrl()}/client/${token}`;
}
