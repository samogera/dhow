import type { Metadata } from "next";
import { headers } from "next/headers";
import { shareMeta } from "@/lib/share-meta";
import { BUDGET_BANDS, CURRENCIES, bandLabel, currencyFor, usdRates } from "@/lib/start-project";
import { StartForm } from "./form";

export const metadata: Metadata = shareMeta(
  "Start a project · Dhow Partners",
  "Tell us what you need to set up or grow in Kenya. We'll reply within one working day with an honest answer and a clear price.",
  "/start",
);

export default async function Start() {
  const h = await headers();
  const country = h.get("x-vercel-ip-country") ?? "";
  const detected = currencyFor(country);
  const rates = await usdRates();
  const currencies = CURRENCIES.includes(detected) ? CURRENCIES : [detected, ...CURRENCIES];
  // Every band in every offered currency, so switching currency is instant.
  const bands = Object.fromEntries(currencies.map((c) => [c, BUDGET_BANDS.map((_, i) => bandLabel(i, c, rates))]));
  const countryName = country ? new Intl.DisplayNames(["en"], { type: "region" }).of(country) ?? "" : "";

  return (
    <div className="mx-auto max-w-6xl px-5 py-12 sm:px-6 sm:py-20">
      <p className="label">Start a project</p>
      <h1 className="mt-3 max-w-3xl text-4xl font-semibold tracking-tight text-navy-900 sm:text-5xl">Tell us what you need.</h1>
      <p className="mt-4 max-w-2xl text-lg text-muted">Setting up in Kenya, staying compliant or growing here: pick what fits and add a few lines. We reply within one working day with an honest answer and a clear price.</p>
      <StartForm currencies={currencies} currency={detected} bands={bands} country={countryName} />
    </div>
  );
}
