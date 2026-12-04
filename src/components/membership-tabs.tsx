import { Tabs } from "@/components/ui";

/** Members, applications and requests: one Memberships section, three tabs. */
export function MembershipTabs({ current, admin }: { current: string; admin?: boolean }) {
  const items = [
    { href: "/admin/memberships", label: "Members" },
    { href: "/admin/applications", label: "Applications" },
    { href: "/admin/requests", label: "Requests" },
    ...(admin ? [{ href: "/admin/discounts", label: "Discounts" }] : []),
  ];
  return <Tabs current={current} items={items} />;
}
