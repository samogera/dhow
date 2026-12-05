import { NextResponse } from "next/server";
import { staffOrNull } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadAgreement } from "@/lib/agreements";
import { renderAgreementPdf } from "@/lib/agreement-pdf";
import { loadIssuer } from "@/lib/dhow-profile";

export const runtime = "nodejs";

/** Staff download an agreement (signed or not) as PDF. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await staffOrNull();
  if (!s) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const a = await loadAgreement(createAdminClient(), id);
  if (!a) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const pdf = await renderAgreementPdf(a, await loadIssuer());
  return new NextResponse(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="Agreement-${a.id.slice(0, 8).toUpperCase()}.pdf"`, "Cache-Control": "private, no-store" } });
}
