import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadInvoice } from "@/lib/invoices";
import { loadIssuer } from "@/lib/dhow-profile";
import { renderReceiptPdf } from "@/lib/invoice-pdf";
import { sendEmail } from "@/lib/notify";
import { fromName, letterHtml, clientPageUrl } from "@/lib/project-mail";
import { kes } from "@/lib/format";

/** Email the client a PDF receipt for a payment on one of their invoices. */
export async function sendInvoiceReceipt(invoiceId: string, payment: { amount: number; reference: string; method: string; date: string }, to?: string | null) {
  const db = createAdminClient();
  const inv = await loadInvoice(db, invoiceId);
  if (!inv) return;
  const email = to || inv.client.email;
  if (!email) return;
  const { data: c } = await db.from("clients").select("portal_token").eq("id", inv.client_id).maybeSingle();
  const pdf = await renderReceiptPdf(inv, await loadIssuer(), payment);
  const left = inv.total_kes - inv.paid_kes;
  await sendEmail({
    template: "invoice_receipt", to: email, from: fromName(null),
    subject: `Receipt: ${kes(payment.amount)} for invoice ${inv.number}`,
    html: letterHtml(`Hello ${inv.client.name},\n\nThank you. We've received ${kes(payment.amount)} for invoice ${inv.number} (${payment.method}, reference ${payment.reference}). Your receipt is attached.\n\n${left > 0 ? `The remaining balance on this invoice is ${kes(left)}.` : "This invoice is now fully paid."}`,
      { signer: "The Dhow Partners team", button: c?.portal_token ? { label: "Open your project page", href: clientPageUrl(c.portal_token) } : undefined }),
    attachments: [{ filename: `Dhow-Partners-Receipt-${inv.number}.pdf`, content: pdf }],
  });
}
