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

/** Plain text (blank line between paragraphs) as a simple, readable HTML letter. */
export function letterHtml(body: string, opts: { signer?: string | null; role?: string | null; button?: { label: string; href: string }; note?: string } = {}) {
  const paras = body.trim().split(/\n\s*\n/).map((p) =>
    `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#1c2733">${escapeHtml(p).replace(/\n/g, "<br>")}</p>`).join("");
  const button = opts.button
    ? `<p style="margin:24px 0"><a href="${escapeHtml(opts.button.href)}" style="display:inline-block;background:#00395f;color:#fff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:999px">${escapeHtml(opts.button.label)}</a></p>` : "";
  const sign = opts.signer
    ? `<p style="margin:24px 0 0;font-size:15px;line-height:1.5;color:#1c2733">${escapeHtml(opts.signer)}<br><span style="color:#6b7785">${escapeHtml(opts.role ?? "")}${opts.role ? ", " : ""}Dhow Partners</span></p>` : "";
  const note = opts.note ? `<p style="margin:20px 0 0;font-size:13px;line-height:1.5;color:#6b7785">${escapeHtml(opts.note)}</p>` : "";
  return `<!doctype html><html><body style="margin:0;background:#ffffff"><div style="max-width:600px;margin:0 auto;padding:28px 22px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">${paras}${button}${sign}${note}<hr style="border:0;border-top:1px solid #e3e8ed;margin:28px 0 14px"><p style="margin:0;font-size:12px;color:#8a95a1">Dhow Partners Limited · Nairobi, Kenya · <a href="https://dhowpartners.com" style="color:#8a95a1">dhowpartners.com</a></p></div></body></html>`;
}

export function clientPageUrl(token: string) {
  return `${appUrl()}/client/${token}`;
}
