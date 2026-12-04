import { CheckCircle2, Download } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { AgreementSign } from "@/components/agreement-sign";
import { day, kes } from "@/lib/format";

/** Agreements on the client's page. One waiting for signature comes first, with the full text and the sign form. */
export async function ClientAgreements({ clientId, token, email }: { clientId: string; token: string; email: string | null }) {
  const db = createAdminClient();
  const { data } = await db.from("agreements")
    .select("id, title, scope, items, total_kes, deposit_pct, start_date, end_date, terms, status, created_at, signed_name, signed_at, viewed_at")
    .eq("client_id", clientId).neq("status", "cancelled").order("created_at", { ascending: false });
  const list = data ?? [];
  if (!list.length) return null;
  const unseen = list.filter((a) => a.status === "sent" && !a.viewed_at).map((a) => a.id);
  if (unseen.length) await db.from("agreements").update({ viewed_at: new Date().toISOString() }).in("id", unseen);

  return (
    <>
      {list.map((a) => {
        const items = a.items as { description: string; amount: number }[];
        const deposit = Math.round(Number(a.total_kes) * Number(a.deposit_pct)) / 100;
        const pdf = `/api/client/${token}/agreements/${a.id}`;
        if (a.status === "signed") {
          return (
            <section key={a.id} className="card">
              <div className="flex flex-wrap items-center gap-3">
                <CheckCircle2 className="size-5 text-green" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{a.title}</p>
                  <p className="text-sm text-muted">Agreement signed by {a.signed_name} on {day(a.signed_at)}</p>
                </div>
                <a href={pdf} className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-xs font-medium hover:bg-sunken"><Download className="size-3.5" />Signed copy</a>
              </div>
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer text-navy-700">Read the agreement</summary>
                <Body scope={a.scope} items={items} total={Number(a.total_kes)} deposit={deposit} pct={Number(a.deposit_pct)} start={a.start_date} end={a.end_date} terms={a.terms} />
              </details>
            </section>
          );
        }
        return (
          <section key={a.id} className="card border-2 border-navy-900/15">
            <p className="label">Step 1 · Agreement to sign</p>
            <div className="mt-1 flex flex-wrap items-baseline justify-between gap-3">
              <h2 className="text-2xl font-semibold tracking-tight text-navy-900">{a.title}</h2>
              <a href={pdf} className="inline-flex items-center gap-1.5 text-sm font-medium text-navy-700"><Download className="size-4" />Download PDF</a>
            </div>
            <p className="mt-2 text-sm text-muted">Read it through, then sign below. {deposit > 0 ? "The deposit invoice appears here once it's signed." : ""}</p>
            <div className="mt-5 max-h-[28rem] overflow-y-auto rounded-2xl border border-line bg-white p-5 text-sm">
              <Body scope={a.scope} items={items} total={Number(a.total_kes)} deposit={deposit} pct={Number(a.deposit_pct)} start={a.start_date} end={a.end_date} terms={a.terms} />
            </div>
            <AgreementSign token={token} id={a.id} email={email} />
          </section>
        );
      })}
    </>
  );
}

function Body({ scope, items, total, deposit, pct, start, end, terms }: { scope: string; items: { description: string; amount: number }[]; total: number; deposit: number; pct: number; start: string | null; end: string | null; terms: string }) {
  return (
    <div className="space-y-4 leading-relaxed">
      <div><p className="label mb-1">Scope</p><p className="whitespace-pre-line">{scope}</p></div>
      <div>
        <p className="label mb-1">Fees</p>
        <ul className="divide-y divide-line">
          {items.map((i, n) => <li key={n} className="flex justify-between gap-4 py-2"><span>{i.description}</span><span className="num">{kes(Number(i.amount))}</span></li>)}
          <li className="flex justify-between gap-4 py-2 font-semibold"><span>Total</span><span className="num">{kes(total)}</span></li>
        </ul>
        {pct > 0 ? <p className="mt-1 text-muted">Deposit to start: {pct}% ({kes(deposit)}).</p> : null}
        {start || end ? <p className="text-muted">Start {start ? day(start) : "on receipt of the deposit"} · target completion {end ? day(end) : "as agreed"}.</p> : null}
      </div>
      <div>
        <p className="label mb-1">Terms</p>
        <ol className="list-decimal space-y-2 pl-5">{terms.split(/\n\n+/).map((t, i) => <li key={i}>{t}</li>)}</ol>
      </div>
    </div>
  );
}
