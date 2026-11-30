import { runHealth } from "@/lib/health";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

/** Public health endpoint for status.dhowpartners.com and uptime monitors: up/down and timings only. */
export async function GET() {
  const h = await runHealth();
  return Response.json(
    { checked_at: h.checked_at, overall: h.overall, checks: h.checks.filter((c) => c.state !== "off").map(({ id, name, group, state, ms }) => ({ id, name, group, state, ms })) },
    { status: h.overall === "down" ? 503 : 200, headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=30", "Access-Control-Allow-Origin": "*" } },
  );
}
