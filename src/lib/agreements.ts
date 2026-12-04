import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AgreementForPdf } from "@/lib/agreement-pdf";

const COLS = "id, title, scope, items, total_kes, deposit_pct, start_date, end_date, terms, terms_hash, created_at, status, created_by, client_id, signed_name, signed_title, signed_email, signed_at, signed_ip, signature, clients(name, email, country)";

/** One agreement ready for the PDF, with the name of the staff member who issued it. */
export async function loadAgreement(db: SupabaseClient, id: string): Promise<(AgreementForPdf & { client_id: string }) | null> {
  const { data } = await db.from("agreements").select(COLS).eq("id", id).maybeSingle();
  if (!data) return null;
  const row = data as unknown as Record<string, any>;
  const { data: p } = row.created_by ? await db.from("profiles").select("full_name").eq("id", row.created_by).maybeSingle() : { data: null };
  return {
    id: row.id, title: row.title, scope: row.scope,
    items: (row.items ?? []).map((i: { description: string; amount: number }) => ({ description: String(i.description), amount: Number(i.amount) })),
    total_kes: Number(row.total_kes), deposit_pct: Number(row.deposit_pct), start_date: row.start_date, end_date: row.end_date,
    terms: row.terms, terms_hash: row.terms_hash, created_at: row.created_at, status: row.status,
    issued_by: p?.full_name ?? null, client: row.clients, client_id: row.client_id,
    signed_name: row.signed_name, signed_title: row.signed_title, signed_email: row.signed_email, signed_at: row.signed_at, signed_ip: row.signed_ip, signature: row.signature,
  };
}
