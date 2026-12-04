import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { Card, Empty, PageHeader, Table } from "@/components/ui";
import { MembershipTabs } from "@/components/membership-tabs";
import { TIERS, tierOf } from "@/lib/plans";
import { day, daysUntil } from "@/lib/format";

export const metadata: Metadata = { title: "Memberships" };

export default async function Memberships() {
  const s = await requireStaff();
  const { data } = await s.supabase.from("organizations")
    .select("id, name, plan, plan_period, plan_until, plan_cancelled_at, verification_status")
    .neq("plan", "free").order("plan_until", { ascending: true, nullsFirst: false });
  const members = (data ?? []).filter((o) => tierOf(o) !== "free");

  return (
    <>
      <PageHeader title="Memberships" sub={`${members.length} current ${members.length === 1 ? "member" : "members"} on a paid plan.`} />
      <MembershipTabs current="/admin/memberships" admin={s.staffRole === "admin"} />
      <Card>
        {members.length ? (
          <Table head={["Company", "Plan", "Billing", "Paid until"]}>
            {members.map((o) => {
              const left = o.plan_until ? daysUntil(o.plan_until) : null;
              return (
                <tr key={o.id}>
                  <td><Link href={`/admin/members/${o.id}`} className="font-medium hover:underline">{o.name}</Link></td>
                  <td>{TIERS[tierOf(o)].name}</td>
                  <td className="capitalize text-muted">{o.plan_period ?? "—"}</td>
                  <td className={left !== null && left <= 7 ? "font-medium text-amber-700" : "text-muted"}>
                    {o.plan_until ? day(o.plan_until) : "No end date"}
                    {o.plan_cancelled_at ? " · cancelled, not renewing" : left !== null && left <= 7 ? ` · ${left} days left` : ""}
                  </td>
                </tr>
              );
            })}
          </Table>
        ) : <Empty title="No paid members yet" sub="Companies on Startup, Growth or Enterprise plans show here. Applications and requests are in the other tabs." />}
      </Card>
    </>
  );
}
