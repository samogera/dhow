import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { runHealth, type HealthCheck } from "@/lib/health";
import { Badge, Card, PageHeader } from "@/components/ui";
import { AutoRefresh } from "@/components/auto-refresh";
import { cn } from "@/lib/format";

export const metadata: Metadata = { title: "System health" };
export const dynamic = "force-dynamic";

const GROUPS: HealthCheck["group"][] = ["Dhow", "Data", "Payments", "Messages", "Connected apps"];
const LABEL: Record<HealthCheck["state"], string> = { up: "Operational", degraded: "Slow", down: "Down", off: "Not set up" };
const TONE: Record<HealthCheck["state"], "good" | "warn" | "bad" | "neutral"> = { up: "good", degraded: "warn", down: "bad", off: "neutral" };
const DOT: Record<HealthCheck["state"], string> = { up: "bg-emerald-500", degraded: "bg-amber-500", down: "bg-red-500", off: "bg-slate-300" };

export default async function SystemHealth() {
  await requireStaff(["admin"]);
  const h = await runHealth();
  const down = h.checks.filter((c) => c.state === "down");
  const slow = h.checks.filter((c) => c.state === "degraded");
  const off = h.checks.filter((c) => c.state === "off");

  return (
    <>
      <PageHeader title="System health" sub="Every service Dhow OS and dhowpartners.com depend on, checked live from the server." />

      <Card className={cn("mb-6 flex flex-wrap items-center gap-4 border-l-4", h.overall === "up" ? "border-l-emerald-500" : h.overall === "down" ? "border-l-red-500" : "border-l-amber-500")}>
        <span className={cn("grid size-10 shrink-0 place-items-center rounded-full text-lg font-bold text-white", h.overall === "up" ? "bg-emerald-500" : h.overall === "down" ? "bg-red-500" : "bg-amber-500")} aria-hidden="true">
          {h.overall === "up" ? "✓" : h.overall === "down" ? "×" : "!"}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-lg font-semibold">{h.overall === "up" ? "All systems operational" : h.overall === "down" ? `${down.length} service${down.length === 1 ? "" : "s"} down` : "Some services need attention"}</p>
          <p className="text-sm text-muted">
            {down.length ? `Down: ${down.map((c) => c.name).join(", ")}` : slow.length ? `Slow: ${slow.map((c) => c.name).join(", ")}` : `${h.checks.length - off.length} services checked`}
            {off.length ? ` · Not set up: ${off.map((c) => c.name).join(", ")}` : ""}
          </p>
        </div>
        <AutoRefresh at={h.checked_at} every={60} />
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {GROUPS.map((g) => (
          <Card key={g}>
            <h2 className="mb-3 text-base font-semibold">{g}</h2>
            <ul className="divide-y divide-line">
              {h.checks.filter((c) => c.group === g).map((c) => (
                <li key={c.id} className="flex items-center gap-3 py-3">
                  <span className={cn("size-2.5 shrink-0 rounded-full", DOT[c.state])} aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{c.name}</p>
                    <p className="text-sm text-muted">{c.what}{c.note && c.state !== "up" ? ` · ${c.note}` : ""}</p>
                  </div>
                  <span className="hidden text-sm tabular-nums text-muted sm:inline">{c.state === "down" || c.state === "off" ? "" : `${c.ms} ms`}</span>
                  <Badge tone={TONE[c.state]}>{LABEL[c.state]}</Badge>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>

      <p className="mt-6 text-sm text-muted">
        Payment, email and SMS checks use your saved keys, so &quot;Operational&quot; means the key works, not only that the provider is online. The public status page reads <a className="underline" href="/api/health" target="_blank" rel="noreferrer">/api/health</a>, which shows up or down only.
      </p>
    </>
  );
}
