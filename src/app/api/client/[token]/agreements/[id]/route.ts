import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadAgreement } from "@/lib/agreements";
import { renderAgreementPdf } from "@/lib/agreement-pdf";
import { loadIssuer } from "@/lib/dhow-profile";

export const runtime = "nodejs";

/** A client downloads their agreement (signed or waiting for signature) from their private page. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await params;
  if (!/^[A-Za-z0-9_-]{24,64}$/.test(token) || !/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const db = createAdminClient();
  const { data: c } = await db.from("clients").select("id").eq("portal_token", token).maybeSingle();
  const a = c ? await loadAgreement(db, id) : null;
  if (!c || !a || a.client_id !== c.id || a.status === "cancelled") return NextResponse.json({ error: "Not found." }, { status: 404 });
  try {
    const pdf = await renderAgreementPdf(a, await loadIssuer());
    return new NextResponse(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="Dhow-Partners-Agreement-${a.id.slice(0, 8).toUpperCase()}.pdf"`, "Cache-Control": "private, no-store" } });
  } catch (e) {
    console.error("agreement pdf failed", e);
    return new NextResponse("Could not make the PDF. Please contact hello@dhowpartners.com.", { status: 500 });
  }
}
