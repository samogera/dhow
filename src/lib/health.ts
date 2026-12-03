import "server-only";
import { keys, envAny } from "@/lib/env-alias";

// Live checks of every service Dhow OS depends on. The public endpoint reports only up/down;
// the admin page also shows whether each integration's keys are set (never the keys themselves).

export type HealthState = "up" | "degraded" | "down" | "off";
export type HealthCheck = { id: string; name: string; group: "Dhow" | "Data" | "Payments" | "Messages" | "Connected apps"; what: string; state: HealthState; ms: number; note?: string; configured: boolean };

const SLOW_MS = 2500;
const SUPA = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

async function probe(url: string, init: RequestInit = {}, okIf: (s: number, body: string) => boolean = (s) => s < 500) {
  const t0 = Date.now();
  try {
    const r = await fetch(url, { ...init, cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(6000) });
    const body = r.status >= 400 ? (await r.text().catch(() => "")).slice(0, 400) : "";
    return { ok: okIf(r.status, body), ms: Date.now() - t0, status: r.status } as { ok: boolean; ms: number; status: number; err?: string };
  } catch (e) {
    return { ok: false, ms: Date.now() - t0, status: 0, err: (e as Error).name === "TimeoutError" ? "timed out" : "unreachable" };
  }
}

type Def = Omit<HealthCheck, "state" | "ms" | "note"> & { run: () => ReturnType<typeof probe>; keyCheck?: boolean };

function defs(): Def[] {
  const ps = keys.paystackSecret();
  const resend = process.env.RESEND_API_KEY;
  const atUser = process.env.AT_USERNAME, atKey = process.env.AT_API_KEY;
  const mpesa = Boolean(process.env.MPESA_CONSUMER_KEY && process.env.MPESA_CONSUMER_SECRET);
  const mpesaHost = process.env.MPESA_ENV === "production" ? "https://api.safaricom.co.ke/" : "https://sandbox.safaricom.co.ke/";
  const r2 = Boolean(process.env.R2_ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY);
  const r2Host = process.env.R2_ACCOUNT_ID ? `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/` : "https://www.cloudflare.com/";
  const kyb = Boolean((keys.dojahAppId() && keys.dojahSecret()) || (keys.smilePartnerId() && keys.smileApiKey()));
  const google = Boolean(keys.googleClientId() && keys.googleClientSecret());
  const microsoft = Boolean(keys.microsoftClientSecret());
  const inngest = Boolean(envAny("INNGEST_EVENT_KEY") && envAny("INNGEST_SIGNING_KEY"));
  const app = process.env.NEXT_PUBLIC_APP_URL ?? "https://workspace.dhowpartners.com";
  return [
    { id: "website", name: "Website", group: "Dhow", what: "dhowpartners.com", configured: true, run: () => probe("https://dhowpartners.com/robots.txt", {}, (s) => s === 200) },
    { id: "workspace", name: "Dhow OS", group: "Dhow", what: "Workspace, member and client areas", configured: true, run: () => probe(`${app}/login`, {}, (s) => s === 200) },
    { id: "database", name: "Database", group: "Data", what: "Companies, clients, invoices and tasks", configured: Boolean(SUPA && ANON), run: () => probe(`${SUPA}/rest/v1/`, { headers: { apikey: ANON } }, (s) => s < 500) },
    { id: "auth", name: "Sign-in", group: "Data", what: "Staff, member and client accounts", configured: Boolean(SUPA), run: () => probe(`${SUPA}/auth/v1/health`, { headers: { apikey: ANON } }, (s) => s === 200) },
    { id: "files", name: "Document storage", group: "Data", what: "Company documents (Cloudflare R2)", configured: r2, run: () => probe(r2Host, {}, (s) => s < 500) },
    { id: "paystack", name: "Paystack", group: "Payments", what: ps?.startsWith("sk_live_") ? "Live mode: real card and mobile money payments" : ps ? "Test mode: no real money moves" : "Card and mobile money checkout for members", configured: Boolean(ps), keyCheck: Boolean(ps),
      run: () => ps ? probe("https://api.paystack.co/balance", { headers: { Authorization: `Bearer ${ps}` } }, (s) => s === 200) : probe("https://api.paystack.co/") },
    { id: "mpesa", name: "M-Pesa (Daraja)", group: "Payments", what: "Direct M-Pesa payments", configured: mpesa, run: () => probe(`${mpesaHost}oauth/v1/generate?grant_type=client_credentials`, {}, (s) => s < 500) },
    { id: "email", name: "Email (Resend)", group: "Messages", what: "Member, client and staff emails", configured: Boolean(resend), keyCheck: Boolean(resend),
      run: () => resend ? probe("https://api.resend.com/domains", { headers: { Authorization: `Bearer ${resend}` } }, (s, b) => s === 200 || (s === 401 && /restricted/i.test(b))) : probe("https://api.resend.com/") },
    { id: "sms", name: "SMS (Africa's Talking)", group: "Messages", what: "Reminders and alerts by text", configured: Boolean(atUser && atKey), keyCheck: Boolean(atUser && atKey),
      run: () => atUser && atKey
        ? probe(`${atUser === "sandbox" ? "https://api.sandbox.africastalking.com" : "https://api.africastalking.com"}/version1/user?username=${encodeURIComponent(atUser)}`, { headers: { apiKey: atKey, Accept: "application/json" } }, (s) => s === 200)
        : probe("https://api.africastalking.com/") },
    { id: "kyb", name: "Business checks (KYB)", group: "Connected apps", what: "Automatic company verification", configured: kyb, run: () => probe(keys.dojahAppId() ? "https://api.dojah.io/" : "https://api.smileidentity.com/") },
    { id: "google", name: "Google Calendar", group: "Connected apps", what: "Calendar sync and Google sign-in", configured: google, run: () => probe("https://oauth2.googleapis.com/", {}, (s) => s < 500) },
    { id: "microsoft", name: "Outlook Calendar", group: "Connected apps", what: "Calendar sync with Outlook", configured: microsoft, run: () => probe("https://login.microsoftonline.com/common/v2.0/.well-known/openid-configuration", {}, (s) => s === 200) },
    { id: "jobs", name: "Background jobs (Inngest)", group: "Connected apps", what: "Scheduled emails and workflows", configured: inngest, run: () => probe("https://api.inngest.com/", {}, (s) => s < 500) },
  ];
}

export async function runHealth() {
  const checks: HealthCheck[] = await Promise.all(defs().map(async ({ run, keyCheck, ...d }) => {
    const r = await run();
    const slow = d.group === "Dhow" || d.group === "Data" ? SLOW_MS : 4500;
    let state: HealthState = !r.ok ? "down" : r.ms > slow ? "degraded" : "up";
    let note: string | undefined = !r.ok ? (r.err ?? `HTTP ${r.status}`) : r.ms > slow ? "slow" : undefined;
    if (!d.configured) { state = r.ok ? "off" : "down"; note = r.ok ? "keys not set" : note; }
    else if (keyCheck && !r.ok && (r.status === 401 || r.status === 403)) note = "key rejected";
    return { ...d, state, ms: r.ms, note };
  }));
  const core = checks.filter((c) => c.group === "Dhow" || c.group === "Data");
  const overall: Exclude<HealthState, "off"> = core.some((c) => c.state === "down") ? "down"
    : checks.some((c) => c.state === "down" || c.state === "degraded") ? "degraded" : "up";
  return { checked_at: new Date().toISOString(), overall, checks };
}
