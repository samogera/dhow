"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { initializeTransaction, paystackConfigured, verifyTransaction } from "@/lib/paystack";
import { confirmPaystack, validInvoicePayToken } from "@/lib/payments";
import { rateLimit } from "@/lib/rate-limit";
import type { ActionState } from "@/components/forms";
import { appUrl } from "@/lib/app-url";

const In = z.object({ id: z.string().uuid(), t: z.string().min(10).max(64), email: z.string().trim().toLowerCase().email("Enter a valid email for your receipt.") });

/** Public: starts a Paystack checkout for the full balance of an invoice. The link token proves the payer has the invoice. */
export async function payInvoice(_: ActionState, fd: FormData): Promise<ActionState> {
  const p = In.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0]?.message ?? "Check the form." };
  if (!validInvoicePayToken(p.data.id, p.data.t)) return { error: "This payment link isn't valid." };
  if (!paystackConfigured()) return { error: "Online payment isn't available yet. Please pay by bank transfer or M-Pesa as shown on the invoice." };
  if (!(await rateLimit("invoice-pay", 10, 600))) return { error: "Too many attempts. Please wait a few minutes." };

  const db = createAdminClient();
  const { data: inv } = await db.from("invoices").select("id, number, status, total_kes, paid_kes, agreement_id, pay_ref, pay_url, pay_amount, pay_started_at").eq("id", p.data.id).maybeSingle();
  if (!inv || inv.status === "cancelled") return { error: "This invoice can't be paid online." };
  if (inv.agreement_id) {
    const { data: ag } = await db.from("agreements").select("status").eq("id", inv.agreement_id).maybeSingle();
    if (ag && ag.status !== "signed") return { error: "Please sign the agreement on your project page first." };
  }
  const balance = Number(inv.total_kes) - Number(inv.paid_kes);
  if (balance <= 0) return { ok: "This invoice is already paid. Thank you." };

  // One checkout at a time per invoice. If one was opened in the last 30 minutes for the same amount,
  // send the payer back to it: Paystack accepts only one payment per checkout, so two tabs or a
  // second tap can't charge twice.
  const fresh = inv.pay_started_at && Date.now() - new Date(inv.pay_started_at).getTime() < 30 * 60_000;
  if (fresh && inv.pay_ref && inv.pay_url && Number(inv.pay_amount) === balance) {
    const tx = await verifyTransaction(inv.pay_ref).catch(() => null);
    if (tx?.status === "success") {
      await confirmPaystack(inv.pay_ref);
      return { ok: "This invoice is already paid. Thank you." };
    }
    if (!tx || !["failed", "reversed"].includes(tx.status)) redirect(inv.pay_url);
  }

  let url: string;
  const reference = `INV-${inv.id}-${Date.now().toString(36)}`;
  try {
    const t = await initializeTransaction({
      email: p.data.email,
      amountKes: balance,
      reference,
      callbackUrl: `${appUrl()}/pay/${inv.id}?t=${p.data.t}`,
      metadata: { purpose: "invoice", invoice_id: inv.id, invoice_number: inv.number },
    });
    url = t.authorization_url;
    await db.from("invoices").update({ pay_ref: reference, pay_url: url, pay_amount: balance, pay_started_at: new Date().toISOString() }).eq("id", inv.id);
  } catch {
    return { error: "Paystack couldn't start the payment. Please try again." };
  }
  redirect(url);
}
