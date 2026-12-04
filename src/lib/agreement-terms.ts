import { createHash } from "node:crypto";

export const TERMS_VERSION = "2026-12-05";
const money = (n: number) => `KSh ${new Intl.NumberFormat("en-KE", { maximumFractionDigits: 2 }).format(n)}`;

export type AgreementInput = {
  clientName: string; title: string; scope: string; items: { description: string; amount: number }[];
  total: number; depositPct: number; startDate: string | null; endDate: string | null;
};

/** The standard terms, filled in with this agreement's numbers. Plain English, numbered clauses. */
export function agreementTerms(a: AgreementInput): string[] {
  const deposit = Math.round(a.total * a.depositPct) / 100;
  return [
    `The work. We will deliver the services set out in the scope above. Anything not listed is outside this agreement: we will quote for it separately and only do it once you agree in writing (email is fine).`,
    `Fees. The total fee is ${money(a.total)}.${a.depositPct > 0 ? ` A deposit of ${a.depositPct}% (${money(deposit)}) is due before we start.` : ""} The balance is invoiced as set out in the scope, or on completion if the scope doesn't say. Invoices are payable within 7 days. Fees are in Kenya shillings and exclude VAT, which is added if and when it applies.`,
    `Government and third-party fees. Fees charged by government offices and other third parties (for example eCitizen, KRA, county or immigration fees) are not part of our fee unless the scope says so. We pass them on at cost with receipts, and they can't be refunded once paid.`,
    `Late payment. If an invoice is unpaid 7 days after it is due, we will remind you. If it is still unpaid 14 days after it is due, we may pause the work until it is paid, and deadlines move by the time lost.`,
    `Non-payment. If an invoice remains unpaid 30 days after it is due, we may end this agreement by written notice. You remain responsible for the work done up to that date, and we may keep the deposit against it.`,
    `Your part. You will give us accurate information and documents on time and tell us promptly about changes. Late information may move deadlines. You confirm that what you give us is true and that you are entitled to share it.`,
    `Timing and approvals. Dates are our honest estimate${a.startDate || a.endDate ? ` (start ${a.startDate ?? "on receipt of the deposit"}, target completion ${a.endDate ?? "as agreed"})` : ""}. Many steps depend on government offices and other third parties, so we cannot guarantee their decisions or timing, and we are not responsible for delays they cause. We will keep you informed throughout.`,
    `Partners. We may use trusted partners for parts of the work. We remain responsible to you for everything under this agreement.`,
    `Cancellation and refunds. You can cancel by writing to us. You pay for the work done up to that point, and any balance of fees paid is refunded under our Refund and cancellation policy at dhowpartners.com/refunds.`,
    `Confidentiality and data. We keep your information confidential and use it only for this work, in line with our Privacy policy and the Data Protection Act, 2019.`,
    `Liability. We do our work with reasonable skill and care. Except where the law does not allow it, our total liability under this agreement is limited to the fees you have paid under it, and neither of us is liable to the other for indirect losses.`,
    `Ending the agreement. Either of us may end this agreement by written notice if the other seriously breaches it and does not put it right within 14 days of being asked.`,
    `Law and disputes. This agreement is governed by the laws of Kenya. We will first try to settle any dispute by talking. If that fails within 30 days, it goes to a single arbitrator in Nairobi under the Arbitration Act, 1995.`,
    `Signing. This agreement is signed electronically. We both agree that an electronic signature is as valid as a handwritten one, and both of us keep a copy.`,
  ];
}

/** A fingerprint of exactly what the client signs: scope, prices, dates and terms. */
export function agreementHash(a: AgreementInput, terms: string) {
  const { title, scope, items, total, depositPct, startDate, endDate } = a;
  return createHash("sha256").update(JSON.stringify({ v: TERMS_VERSION, title, scope, items, total, depositPct, startDate, endDate, terms })).digest("hex");
}
