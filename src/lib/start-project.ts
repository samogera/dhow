// What a client can ask for on the Start a project form, and how budgets are shown in their own currency.

export const SERVICE_GROUPS: { title: string; items: string[] }[] = [
  { title: "Set up in Kenya", items: ["Company registration", "Branch of a foreign company", "KRA PIN and tax registration", "Business permits and licences", "Opening a bank account"] },
  { title: "People", items: ["Work permits and visas", "Hiring and HR"] },
  { title: "Stay compliant", items: ["Annual returns and filings", "Accounting and payroll", "Data protection registration", "Contracts and legal"] },
  { title: "Grow", items: ["Market entry research", "Business plan and strategy", "Investor introductions", "Marketing and branding", "Website and IT systems", "Business travel and events"] },
];
export const SERVICES = SERVICE_GROUPS.flatMap((g) => g.items).concat("Something else");

export const CLIENT_TYPES = ["Foreign investor", "Foreign company coming to Kenya", "Kenyan startup or small business", "Established Kenyan business", "NGO or institution"];
export const TIMELINES = [
  { key: "Flexible", sub: "No fixed deadline" },
  { key: "Within a month", sub: "A few weeks" },
  { key: "Urgent", sub: "As soon as possible" },
];

// Budget bands in US dollars; shown to each visitor in their own currency.
export const BUDGET_BANDS: { min: number; max: number | null }[] = [
  { min: 0, max: 500 }, { min: 500, max: 2000 }, { min: 2000, max: 5000 }, { min: 5000, max: 15000 }, { min: 15000, max: null },
];

const EURO = ["AT", "BE", "CY", "DE", "EE", "ES", "FI", "FR", "GR", "HR", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PT", "SI", "SK"];
const BY_COUNTRY: Record<string, string> = {
  KE: "KES", UG: "UGX", TZ: "TZS", RW: "RWF", ET: "ETB", NG: "NGN", GH: "GHS", ZA: "ZAR", EG: "EGP", MA: "MAD",
  US: "USD", GB: "GBP", CA: "CAD", AU: "AUD", NZ: "NZD", CH: "CHF", SE: "SEK", NO: "NOK", DK: "DKK", PL: "PLN",
  AE: "AED", SA: "SAR", QA: "QAR", KW: "KWD", OM: "OMR", BH: "BHD", TR: "TRY", IL: "ILS",
  IN: "INR", PK: "PKR", CN: "CNY", HK: "HKD", JP: "JPY", KR: "KRW", SG: "SGD", MY: "MYR", ID: "IDR", TH: "THB", BR: "BRL", MX: "MXN",
};
export const CURRENCIES = ["KES", "USD", "EUR", "GBP", "AED", "CNY", "INR", "UGX", "TZS", "RWF", "ZAR", "NGN", "CAD", "AUD", "CHF", "JPY", "SAR", "SEK"];

export function currencyFor(country: string | null | undefined) {
  const c = (country ?? "").toUpperCase();
  if (EURO.includes(c)) return "EUR";
  return BY_COUNTRY[c] ?? "USD";
}

// Used only if the live rates can't be fetched. Units of each currency per US dollar.
const FALLBACK: Record<string, number> = {
  USD: 1, KES: 129, EUR: 0.92, GBP: 0.79, AED: 3.67, CNY: 7.2, INR: 84, UGX: 3700, TZS: 2600, RWF: 1400, ZAR: 18.5, NGN: 1550,
  CAD: 1.38, AUD: 1.52, CHF: 0.88, JPY: 150, SAR: 3.75, SEK: 10.5, ETB: 120, GHS: 15, EGP: 49, MAD: 10, NZD: 1.68, NOK: 10.8,
  DKK: 6.9, PLN: 4, QAR: 3.64, KWD: 0.31, OMR: 0.385, BHD: 0.376, TRY: 34, ILS: 3.7, PKR: 280, HKD: 7.8, KRW: 1380, SGD: 1.35,
  MYR: 4.5, IDR: 15800, THB: 35, BRL: 5.6, MXN: 19,
};

/** Today's rates (per US dollar), refreshed once a day. Falls back to fixed rates so the form never breaks. */
export async function usdRates(): Promise<Record<string, number>> {
  try {
    const r = await fetch("https://open.er-api.com/v6/latest/USD", { next: { revalidate: 86400 } });
    const j = (await r.json()) as { result?: string; rates?: Record<string, number> };
    if (j.result === "success" && j.rates?.KES) return { ...FALLBACK, ...j.rates };
  } catch { /* use the fallback */ }
  return FALLBACK;
}

/** Round to a friendly figure: 2 significant digits (1,300 not 1,293). */
function nice(n: number) {
  if (n < 10) return Math.round(n);
  const p = 10 ** (Math.floor(Math.log10(n)) - 1);
  return Math.round(n / p) * p;
}

export function bandLabel(i: number, currency: string, rates: Record<string, number>) {
  const b = BUDGET_BANDS[i];
  const r = rates[currency] ?? 1;
  const f = (n: number) => new Intl.NumberFormat("en", { style: "currency", currency, maximumFractionDigits: 0 }).format(nice(n * r));
  if (b.min === 0) return `Under ${f(b.max!)}`;
  if (b.max === null) return `${f(b.min)} or more`;
  return `${f(b.min)} – ${f(b.max)}`;
}

/** Upper end of a band in Kenya shillings, for sorting and the pipeline value. */
export function bandKesMax(i: number, rates: Record<string, number>) {
  const b = BUDGET_BANDS[i];
  return Math.round((b.max ?? b.min * 2) * (rates.KES ?? FALLBACK.KES));
}
