// Starting points for replies to project requests. Written to sound like a person, not a template:
// short, specific, honest. Words in [square brackets] are for you to fill in before sending.

type LeadLike = { name: string; company: string | null; ref: string | null; services: string[] | null; client_type: string | null; budget_label: string | null };

const QUESTIONS: Record<string, string> = {
  "Company registration": "Do you have a company name in mind, and who will the directors and shareholders be?",
  "Branch of a foreign company": "Which country is the parent company registered in, and do you have its certificate of incorporation to hand?",
  "KRA PIN and tax registration": "Is the business already registered in Kenya, or are we starting from the beginning?",
  "Business permits and licences": "Where will you operate from, and what exactly will the business do there?",
  "Opening a bank account": "Have you already spoken to any banks, and will you need foreign-currency accounts as well?",
  "Work permits and visas": "How many people need permits, and what roles will they hold?",
  "Hiring and HR": "How many people are you looking to hire, and for which roles?",
  "Annual returns and filings": "When did you last file annual returns and tax returns?",
  "Accounting and payroll": "Roughly how many staff and transactions do you have each month?",
  "Data protection registration": "What personal data do you hold, and roughly how many customers or staff does it cover?",
  "Contracts and legal": "What kind of contract is it, and who is the other side?",
  "Market entry research": "Which customers or sectors in Kenya are you most interested in?",
  "Business plan and strategy": "Who is the plan for: investors, a bank, or your own team?",
  "Investor introductions": "How much are you raising, and at what stage is the business?",
  "Marketing and branding": "What do you already have (logo, website, social media), and who are you trying to reach?",
  "Website and IT systems": "Do you have a website or systems today, and what do you want them to do that they don't?",
  "Business travel and events": "When are you travelling, and how many people are coming?",
};

const first = (n: string) => n.trim().split(/\s+/)[0] || "there";
const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

export function leadDrafts(l: LeadLike): { key: string; label: string; subject: string; body: string }[] {
  const hi = `Hi ${first(l.name)},`;
  const what = list((l.services ?? []).slice(0, 3).map((s) => s.toLowerCase())) || "your project";
  const re = `Re: your request${l.ref ? ` (${l.ref})` : ""}`;
  const foreign = /foreign/i.test(l.client_type ?? "");
  const qs = (l.services ?? []).map((s) => QUESTIONS[s]).filter(Boolean).slice(0, 3);
  if (qs.length < 3) qs.push("Is there a date you need this done by?");

  return [
    {
      key: "help", label: "We can help", subject: re,
      body: `${hi}\n\nThank you for getting in touch about ${what}. This is work we do regularly${foreign ? ", including for companies setting up in Kenya for the first time" : ""}, and we'd be glad to help.\n\nSo I can give you an accurate price and timeline, could you tell me:\n${qs.map((q) => `- ${q}`).join("\n")}\n\nIf it's easier, we can go through it on a short call. Just let me know a time that suits you this week.\n\nKind regards,`,
    },
    {
      key: "proposal", label: "Scope and price", subject: `${re}: scope and price`,
      body: `${hi}\n\nThank you for the extra detail. Here is what we'd propose.\n\nWhat we'll do:\n- [First piece of work]\n- [Second piece of work]\n\nFee: KSh [amount], with [50]% to start and the balance on completion. Government fees are extra, passed on at cost with receipts.\n\nTimeline: about [number] weeks from the deposit, depending on how quickly the government offices respond.\n\nIf this works for you, I'll send the agreement to sign online, and we can start as soon as the deposit is in.\n\nKind regards,`,
    },
    {
      key: "budget", label: "Budget doesn't fit", subject: re,
      body: `${hi}\n\nThank you for sharing the details. I'd rather be straight with you now than surprise you later: to do everything you've listed properly, the cost is above the budget you mentioned${l.budget_label && l.budget_label !== "Not sure yet" ? ` (${l.budget_label})` : ""}, mainly because [reason].\n\nThere are two good ways forward. We can start with the essentials, [first step], which keeps you within budget, and do the rest later. Or we can do the full scope for about KSh [amount].\n\nI'm happy to talk through either option.\n\nKind regards,`,
    },
    {
      key: "decline", label: "Not something we do", subject: re,
      body: `${hi}\n\nThank you for thinking of us. To be honest, ${what} isn't something we do ourselves, and I'd rather say so now than take it on and do it less well than a specialist would.\n\n[If you know one: We work with (partner), who handle exactly this, and I'm happy to introduce you.]\n\nI hope we can help with something else as your plans in Kenya grow.\n\nKind regards,`,
    },
    {
      key: "followup", label: "Follow up", subject: re,
      body: `${hi}\n\nI'm just checking in on my last message. There's no rush; I only wanted to make sure it didn't get lost.\n\nIf anything has changed, or you have questions, simply reply here.\n\nKind regards,`,
    },
    { key: "blank", label: "Write my own", subject: re, body: `${hi}\n\n\n\nKind regards,` },
  ];
}
