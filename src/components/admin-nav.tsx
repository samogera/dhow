"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/format";

type Item = { href: string; label: string; also?: string[] };
type Role = "employee" | "reviewer" | "finance" | "admin";
// Who sees each page. Unlisted pages are for every staff member.
const ONLY: Record<string, Role[]> = {
  "/admin/finance": ["finance", "admin"],
  "/admin/company": ["admin"],
  "/admin/team": ["admin"],
};
// Plain text menu, like Frappe: no icons, just the page names.
const groups: { title: string; items: Item[] }[] = [
  { title: "Overview", items: [
    { href: "/admin", label: "Dashboard" },
    { href: "/admin/calendar", label: "Calendar" },
  ] },
  { title: "Companies", items: [
    { href: "/admin/members", label: "Companies", also: ["/admin/reviews"] },
    { href: "/admin/memberships", label: "Memberships", also: ["/admin/applications", "/admin/requests", "/admin/discounts"] },
    { href: "/admin/opportunities", label: "Opportunities" },
    { href: "/admin/investors", label: "Investors" },
  ] },
  { title: "Clients and work", items: [
    { href: "/admin/leads", label: "Leads" },
    { href: "/admin/clients", label: "Clients" },
    { href: "/admin/partners", label: "Partners" },
    { href: "/admin/projects", label: "Projects" },
  ] },
  { title: "Money", items: [{ href: "/admin/finance", label: "Finance" }] },
  { title: "Dhow", items: [
    { href: "/admin/company", label: "Dhow profile" },
    { href: "/admin/team", label: "Team and access" },
    { href: "/admin/help", label: "Help and guides" },
  ] },
];

export function AdminNav({ role, counts = {} }: { role: "employee" | "reviewer" | "finance" | "admin"; counts?: Record<string, number> }) {
  const path = usePathname();
  // Employees see the work only, reviewers add verification, money is for finance and admins.
  // The pages check roles on the server too; this just keeps the menu honest.
  const visible = groups.map((g) => ({ ...g, items: g.items.filter((i) => !ONLY[i.href] || ONLY[i.href].includes(role)) })).filter((g) => g.items.length);
  return (
    <nav aria-label="Admin" className="space-y-4">
      {visible.map((g) => (
        <div key={g.title}>
          <p className="mb-1 px-3 text-[11px] font-medium tracking-wide text-faint uppercase">{g.title}</p>
          <ul>
            {g.items.map((item) => {
              const { href, label } = item;
              const on = href === "/admin" ? path === "/admin" : [href, ...(item.also ?? [])].some((h) => path === h || path.startsWith(h + "/"));
              return (
                <li key={href}>
                  <Link href={href} aria-current={on ? "page" : undefined}
                    className={cn("flex items-center rounded-lg px-3 py-1.5 text-sm transition", on ? "bg-navy-900/[0.06] font-semibold text-navy-900" : "text-ink/75 hover:bg-navy-900/[0.04] hover:text-ink")}>
                    <span className="flex-1">{label}</span>
                    {counts[href] ? <span className="num min-w-5 rounded-full bg-navy-900/10 px-1.5 py-0.5 text-center text-[11px] font-semibold text-navy-900">{counts[href]}</span> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
