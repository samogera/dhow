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
          <section key={a.id} className="card">
            <p className="label">Agreement to sign</p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight text-navy-900">{a.title}</h2>
            <p className="mt-2 text-sm text-muted">Please read the agreement below, then sign it.{deposit > 0 ? " Your deposit invoice appears here once it's signed." : ""}</p>
            <div className="mt-5 max-h-[30rem] overflow-y-auto rounded-2xl border border-line bg-white px-5 py-6 sm:px-8">
              <Body scope={a.scope} items={items} total={Number(a.total_kes)} deposit={deposit} pct={Number(a.deposit_pct)} start={a.start_date} end={a.end_date} terms={a.terms} />
            </div>
            <AgreementSign token={token} id={a.id} email={email} pdf={pdf} />
          </section>
        );
      })}
    </>
  );
}

function Body({ scope, items, total, deposit, pct, start, end, terms }: { scope: string; items: { description: string; amount: number }[]; total: number; deposit: number; pct: number; start: string | null; end: string | null; terms: string }) {
  const clauses = terms.split(/\n\n+/).map((t) => { const m = t.match(/^([^.]{2,40})\.\s+([\s\S]*)$/); return m ? { h: m[1], t: m[2] } : { h: null, t }; });
  const H = ({ children }: { children: React.ReactNode }) => <h3 className="text-base font-semibold text-navy-900">{children}</h3>;
  return (
    <div className="space-y-7 text-[15px] leading-relaxed text-ink/85">
      <section className="space-y-2"><H>1. The work</H><p className="whitespace-pre-line">{scope}</p></section>
      <section className="space-y-2">
        <H>2. Fees and timing</H>
        <ul className="divide-y divide-line border-y border-line">
          {items.map((i, n) => <li key={n} className="flex justify-between gap-4 py-2.5"><span>{i.description}</span><span className="num shrink-0">{kes(Number(i.amount))}</span></li>)}
          <li className="flex justify-between gap-4 py-2.5 font-semibold text-ink"><span>Total</span><span className="num">{kes(total)}</span></li>
        </ul>
        {pct > 0 ? <p>A deposit of {pct}% ({kes(deposit)}) is due before work starts.</p> : null}
        {start || end ? <p>Start {start ? day(start) : "on receipt of the deposit"}, target completion {end ? day(end) : "as agreed"}.</p> : null}
      </section>
      <section className="space-y-4">
        <H>3. Terms</H>
        {clauses.map((c, i) => (
          <div key={i}>
            {c.h ? <p className="font-semibold text-ink">3.{i + 1} {c.h}</p> : null}
            <p className={c.h ? "mt-1" : ""}>{c.h ? c.t : `3.${i + 1} ${c.t}`}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
