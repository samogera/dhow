import "server-only";
import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { WORDMARK_NAVY_PNG, WORDMARK_RATIO } from "@/lib/brand-logo";
import { pdfText } from "@/lib/invoice-pdf";
import type { Issuer } from "@/lib/dhow-profile";

export type AgreementForPdf = {
  id: string; title: string; scope: string; items: { description: string; amount: number }[];
  total_kes: number; deposit_pct: number; start_date: string | null; end_date: string | null;
  terms: string; terms_hash: string; created_at: string; status: string;
  issued_by: string | null;
  client: { name: string; email: string | null; country: string | null };
  signed_name: string | null; signed_title: string | null; signed_email: string | null; signed_at: string | null; signed_ip: string | null; signature: string | null;
};

const NAVY = "#00395f", INK = "#0d1c29", MUTED = "#6b7785", LINE = "#e3e8ed", MINT = "#63b8a8";
const money = (n: number) => `KSh ${new Intl.NumberFormat("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`;
const d = (x: string | null) => (x ? new Date(x).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Nairobi" }) : "");
const t = pdfText;

const s = StyleSheet.create({
  page: { paddingTop: 0, paddingBottom: 64, paddingHorizontal: 52, fontSize: 9.5, color: INK, fontFamily: "Helvetica", lineHeight: 1.5 },
  band: { flexDirection: "row", height: 5, marginHorizontal: -52 },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 36 },
  h1: { fontSize: 17, fontFamily: "Helvetica-Bold", color: NAVY, marginTop: 26 },
  label: { fontSize: 7.5, color: MUTED, letterSpacing: 1.2, textTransform: "uppercase", marginBottom: 4, marginTop: 18 },
  bold: { fontFamily: "Helvetica-Bold" },
  muted: { color: MUTED },
  tr: { flexDirection: "row", paddingVertical: 6, borderBottom: `0.75 solid ${LINE}` },
  clause: { flexDirection: "row", marginBottom: 6 },
  sig: { flex: 1, borderTop: `0.75 solid ${LINE}`, paddingTop: 8, marginRight: 18 },
  foot: { position: "absolute", bottom: 26, left: 52, right: 52, fontSize: 7, color: MUTED, flexDirection: "row", justifyContent: "space-between" },
});

function Doc({ a, issuer }: { a: AgreementForPdf; issuer: Issuer }) {
  const deposit = Math.round(a.total_kes * a.deposit_pct) / 100;
  const terms = a.terms.split(/\n\n+/);
  return (
    <Document title={`Agreement - ${t(a.title)}`} author={t(issuer.name)}>
      <Page size="A4" style={s.page}>
        <View style={s.band} fixed><View style={{ flex: 5, backgroundColor: NAVY }} /><View style={{ flex: 1, backgroundColor: MINT }} /></View>
        <View style={s.head}>
          <Image src={WORDMARK_NAVY_PNG} style={{ height: 18, width: 18 * WORDMARK_RATIO }} />
          <Text style={[s.muted, { fontSize: 8 }]}>{a.status === "signed" ? `Signed ${d(a.signed_at)}` : "For signature"}</Text>
        </View>
        <Text style={s.h1}>Services agreement</Text>
        <Text style={{ marginTop: 4, fontSize: 11 }}>{t(a.title)}</Text>

        <View style={{ flexDirection: "row", marginTop: 6 }}>
          <View style={{ flex: 1 }}>
            <Text style={s.label}>Between</Text>
            <Text style={s.bold}>{t(issuer.name)}</Text>
            <Text style={s.muted}>{t([issuer.address, issuer.email].filter(Boolean).join(" · "))}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.label}>And</Text>
            <Text style={s.bold}>{t(a.client.name)}</Text>
            <Text style={s.muted}>{t([a.client.country, a.client.email].filter(Boolean).join(" · "))}</Text>
          </View>
        </View>

        <Text style={s.label}>Scope</Text>
        <Text>{t(a.scope)}</Text>

        <Text style={s.label}>Fees</Text>
        {a.items.map((it, i) => (
          <View key={i} style={s.tr} wrap={false}><Text style={{ flex: 1, paddingRight: 10 }}>{t(it.description)}</Text><Text>{money(it.amount)}</Text></View>
        ))}
        <View style={[s.tr, { borderBottom: `1 solid ${NAVY}` }]}><Text style={[s.bold, { flex: 1 }]}>Total</Text><Text style={s.bold}>{money(a.total_kes)}</Text></View>
        {a.deposit_pct > 0 ? <Text style={[s.muted, { marginTop: 4 }]}>Deposit to start: {a.deposit_pct}% ({money(deposit)}).</Text> : null}
        {a.start_date || a.end_date ? <Text style={[s.muted, { marginTop: 2 }]}>Start {a.start_date ? d(a.start_date) : "on receipt of the deposit"} · target completion {a.end_date ? d(a.end_date) : "as agreed"}.</Text> : null}

        <Text style={s.label}>Terms</Text>
        {terms.map((c, i) => (
          <View key={i} style={s.clause} wrap={false}><Text style={{ width: 16 }}>{i + 1}.</Text><Text style={{ flex: 1 }}>{t(c)}</Text></View>
        ))}

        <Text style={s.label}>Signatures</Text>
        <View style={{ flexDirection: "row", marginTop: 6 }} wrap={false}>
          <View style={s.sig}>
            <Text style={s.bold}>For {t(issuer.name)}</Text>
            <Text>{t(a.issued_by ?? "")}</Text>
            <Text style={s.muted}>Issued {d(a.created_at)}</Text>
          </View>
          <View style={s.sig}>
            <Text style={s.bold}>For {t(a.client.name)}</Text>
            {a.signature ? <Image src={a.signature} style={{ height: 40, width: 150, objectFit: "contain", marginVertical: 4 }} /> : null}
            {a.signed_name ? (
              <>
                <Text>{t(a.signed_name)}{a.signed_title ? `, ${t(a.signed_title)}` : ""}</Text>
                <Text style={s.muted}>Signed {a.signed_at ? new Date(a.signed_at).toLocaleString("en-GB", { timeZone: "Africa/Nairobi" }) : ""} EAT</Text>
                <Text style={s.muted}>Confirmed by email code sent to {t(a.signed_email ?? "")} · IP {t(a.signed_ip ?? "")}</Text>
              </>
            ) : <Text style={s.muted}>Not yet signed</Text>}
          </View>
        </View>

        <View style={s.foot} fixed>
          <Text>Agreement {a.id.slice(0, 8).toUpperCase()} · document fingerprint {a.terms_hash.slice(0, 16)}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

export function renderAgreementPdf(a: AgreementForPdf, issuer: Issuer) {
  return renderToBuffer(<Doc a={a} issuer={issuer} />);
}
