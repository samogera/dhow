import type { Metadata } from "next";
import { LegalDoc, type Section } from "@/components/legal-doc";

export const metadata: Metadata = {
  title: "Refund and cancellation policy",
  description: "When and how Dhow Partners refunds membership, verification, service and event payments, and how to ask for a refund.",
};

const sections: Section[] = [
  {
    id: "scope", title: "Who this policy covers",
    body: [
      "This policy explains when and how Dhow Partners Limited (company number PVT-MA173YRM, KRA PIN P052595794D) refunds payments. It applies to everything you pay us: membership plans, the Dhow Verified fee, advisory and setup services, and event representation, whether you pay through our online checkout (M-Pesa or card, processed by Paystack), by bank transfer or against an invoice.",
      "Nothing in this policy limits your rights under the Consumer Protection Act, 2012 or any other law of Kenya.",
    ],
  },
  {
    id: "always", title: "Charged twice or charged in error",
    body: [
      "If you are charged twice for the same thing, charged the wrong amount, or charged for something we did not provide, we refund the extra amount in full once we confirm it. This applies to every product and has no time limit beyond what the law allows.",
    ],
  },
  {
    id: "membership", title: "Membership plans",
    body: [
      "Startup and Growth plans are paid monthly or yearly in advance. Plans do not renew automatically: we remind you before your plan ends, and nothing is charged unless you pay again.",
      "You can cancel at any time in Settings → Plan. Your plan stays active until the end of the period you paid for, then moves to the Free plan. We do not refund the unused part of a period you cancel, except as below.",
      "Monthly plans: not refundable once the month has started.",
      "Yearly plans: if you ask within 14 days of paying and have not used a paid benefit (for example an investor introduction, event representation or a member discount), we refund the full amount. After 14 days, or once a paid benefit has been used, yearly plans are not refundable.",
      "Enterprise (Market Entry) plans follow the quotation or agreement for that plan.",
    ],
  },
  {
    id: "verification", title: "Dhow Verified fee",
    body: [
      "The verification fee pays for the registry, identity and screening checks. Once the check has started it is not refundable, whatever the result, because the cost of the check has been incurred.",
      "If we cannot start your check within 7 days of payment for a reason on our side, you may ask for a full refund instead of waiting.",
    ],
  },
  {
    id: "services", title: "Advisory and setup services",
    body: [
      "Services such as company registration, KRA, permits and licensing are governed by the quotation or engagement letter for the work.",
      "Unless that document says otherwise: if you cancel before we start, we refund what you paid in full; if you cancel after we start, we refund what you paid less the value of work already done.",
      "Government and third-party fees we pay for you (for example eCitizen, KRA, county or permit fees) cannot be refunded once paid to the authority. We give you the receipts.",
    ],
  },
  {
    id: "events", title: "Event representation",
    body: [
      "If you cancel at least 7 days before the event, we refund in full. If you cancel later, the fee is not refundable because the work and any registration costs have been committed.",
      "If the organiser cancels the event, or we cannot attend, we refund in full or move the booking to another event, whichever you choose.",
    ],
  },
  {
    id: "how", title: "How to ask for a refund",
    body: [
      "Email hello@dhowpartners.com with \"Refund\" in the subject. Include your company name, the payment reference on your receipt (it starts with DM-, DV- or INV-), the amount and the reason.",
      "We reply within 3 business days. If we approve the refund, we send it within 7 business days to the way you paid: back to your card or M-Pesa through Paystack, or by bank transfer for payments made by transfer. Card refunds can then take up to 10 business days to appear, depending on your bank.",
      "We refund the full approved amount; we do not deduct our payment provider's fees from refunds.",
      "If we decline a request, we tell you why. You can then raise a complaint as set out in our Terms of use.",
    ],
  },
  {
    id: "disputes", title: "Chargebacks and payment disputes",
    body: [
      "Please contact us before disputing a payment with your bank or M-Pesa. Most problems are solved faster directly. If a dispute is raised, we respond to Paystack with the records of the payment and the service provided.",
    ],
  },
  {
    id: "contact", title: "Contact",
    body: [
      "Dhow Partners Limited, Office 519, Embassy House, Harambee Avenue, P.O. Box 9422-00200, Nairobi, Kenya. Email hello@dhowpartners.com.",
    ],
  },
];

export default function Refunds() {
  return (
    <LegalDoc title="Refund and cancellation policy" updated="30 November 2026" sections={sections} intro={[
      "We want paying us to feel safe. This page sets out, in plain words, when you can get your money back and how to ask.",
    ]} />
  );
}
