import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff, seesMoney } from "@/lib/auth";
import { ActionForm } from "@/components/forms";
import { Drawer } from "@/components/drawer";
import { Card, Field, Input, PageHeader, Select, Textarea } from "@/components/ui";
import { cn, day, kes, label } from "@/lib/format";
import { addTask, saveProject } from "@/actions/admin";

export const metadata: Metadata = { title: "Projects" };
const COLS = ["todo", "in_progress", "review", "done"] as const;
const TABS = [
  { key: "active", label: "Active", test: (st: string) => st !== "done" },
  { key: "todo", label: "Not started", test: (st: string) => st === "todo" },
  { key: "in_progress", label: "In progress", test: (st: string) => st === "in_progress" },
  { key: "review", label: "In review", test: (st: string) => st === "review" },
  { key: "done", label: "Done", test: (st: string) => st === "done" },
  { key: "all", label: "All", test: () => true },
];
const TONE: Record<string, string> = { todo: "bg-sunken text-ink/70", in_progress: "bg-navy-900/[0.06] text-navy-900", review: "bg-amber-100 text-amber-800", done: "bg-mint-100 text-green" };
const NAME: Record<string, string> = { todo: "Not started", in_progress: "In progress", review: "In review", done: "Done" };

export default async function Projects({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const want = (await searchParams).f ?? "active";
  const f = TABS.some((t) => t.key === want) ? want : "active";
  const tab = TABS.find((t) => t.key === f)!;
  const s = await requireStaff();
  const money = seesMoney(s.staffRole);
  const [{ data: projects }, { data: tasks }, { data: clients }] = await Promise.all([
    s.supabase.from("projects").select("id, name, status, priority, due_date, fee_kes, clients(name)").order("due_date", { ascending: true, nullsFirst: false }),
    s.supabase.from("tasks").select("id, title, status, project_id, reviewer").limit(2000),
    s.supabase.from("clients").select("id, name").order("name"),
  ]);
  const { data: staff } = await s.supabase.from("profiles").select("id, full_name").not("staff_role", "is", null).order("full_name");
  const forMe = (tasks ?? []).filter((t) => t.status === "review" && t.reviewer === s.user.id);
  const today = new Date().toISOString().slice(0, 10);
  const shown = (projects ?? []).filter((p) => tab.test(p.status));

  return (
    <>
      <PageHeader title="Projects" sub="Client work from signed agreement to done. Open one to add tasks and update progress.">
        <div className="flex flex-wrap gap-2">
          <Drawer label="Task" title="Add a task" variant="outline">
            <ActionForm action={addTask} submit="Add task" className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2"><Field label="Task"><Input name="title" required /></Field></div>
            <Field label="Project"><Select name="project_id" defaultValue=""><option value="">No project</option>{projects?.filter((p) => p.status !== "done").map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
            <Field label="Due"><Input name="due_date" type="date" /></Field>
            <Field label="Who"><Select name="assignee" defaultValue={s.user.id}>{staff?.map((x) => <option key={x.id} value={x.id}>{x.full_name ?? "Staff"}</option>)}</Select></Field>
            <Field label="Priority"><Select name="priority" defaultValue="medium"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></Select></Field>
          </ActionForm>
          </Drawer>
          <Drawer label="New project" title="New project" sub="Only the name is required. Add the rest any time.">
            <ActionForm action={saveProject} submit="Create project" className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2"><Field label="Name"><Input name="name" required /></Field></div>
            <Field label="Client"><Select name="client_id" defaultValue=""><option value="">Internal</option>{clients?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
            {money ? <Field label="Fee (KES)"><Input name="fee_kes" type="number" min="0" step="any" /></Field> : null}
            <Field label="Start"><Input name="start_date" type="date" /></Field>
            <Field label="Due"><Input name="due_date" type="date" /></Field>
            <Field label="Status"><Select name="status" defaultValue="todo">{COLS.map((c) => <option key={c} value={c}>{label(c)}</option>)}</Select></Field>
            <Field label="Priority"><Select name="priority" defaultValue="medium"><option>low</option><option>medium</option><option>high</option></Select></Field>
            <div className="sm:col-span-2"><Field label="Description"><Textarea name="description" rows={2} /></Field></div>
          </ActionForm>
          </Drawer>
        </div>
      </PageHeader>
      {forMe.length ? (
        <Link href={`/admin/projects/${forMe[0].project_id}`} className="mb-4 flex items-center justify-between gap-3 rounded-2xl bg-amber-100/70 px-5 py-3 text-sm">
          <span><span className="font-semibold">{forMe.length} task{forMe.length === 1 ? "" : "s"}</span> waiting for your review</span>
          <span aria-hidden>→</span>
        </Link>
      ) : null}
      <nav className="mb-4 flex flex-wrap gap-1.5" aria-label="Filter projects">
        {TABS.map((t) => {
          const n = (projects ?? []).filter((p) => t.test(p.status)).length;
          return (
            <Link key={t.key} href={t.key === "active" ? "/admin/projects" : `/admin/projects?f=${t.key}`} aria-current={f === t.key ? "page" : undefined}
              className={cn("rounded-full px-3.5 py-1.5 text-sm transition", f === t.key ? "bg-navy-900 text-white" : "bg-white text-ink/75 hover:text-ink")}>
              {t.label} <span className={f === t.key ? "text-white/70" : "text-faint"}>{n}</span>
            </Link>
          );
        })}
      </nav>
      <Card className="overflow-hidden p-0 sm:p-0">
        {shown.length ? (
          <ul className="divide-y divide-line">
            {shown.map((p) => {
              const pt = (tasks ?? []).filter((t) => t.project_id === p.id);
              const done = pt.filter((t) => t.status === "done").length;
              const pct = pt.length ? Math.round((done / pt.length) * 100) : p.status === "done" ? 100 : 0;
              const late = p.due_date && p.due_date < today && p.status !== "done";
              return (
                <li key={p.id}>
                  <Link href={`/admin/projects/${p.id}`} className="group flex items-center gap-4 px-5 py-4 transition hover:bg-sunken/60">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-medium">{p.name}</p>
                      <p className="mt-0.5 truncate text-sm text-muted">{(p.clients as unknown as { name: string } | null)?.name ?? "Internal"}</p>
                      <div className="mt-2 flex items-center gap-3">
                        <div className="h-1.5 w-full max-w-56 rounded-full bg-sunken"><div className="h-full rounded-full bg-green" style={{ width: `${pct}%` }} /></div>
                        <span className="shrink-0 text-xs text-muted">{pt.length ? `${done} of ${pt.length} tasks` : "No tasks yet"}</span>
                      </div>
                    </div>
                    <div className="hidden shrink-0 text-right text-xs sm:block">
                      <p className={late ? "font-medium text-bad" : "text-muted"}>{p.due_date ? `${late ? "Overdue · " : "Due "}${day(p.due_date)}` : "No due date"}</p>
                      {money && p.fee_kes ? <p className="num mt-1 text-faint">{kes(p.fee_kes)}</p> : null}
                    </div>
                    <span className={cn("hidden shrink-0 rounded-full px-2.5 py-1 text-xs font-medium sm:inline-block", TONE[p.status] ?? "bg-sunken text-ink/70")}>{NAME[p.status] ?? label(p.status)}</span>
                    <span aria-hidden className="text-faint transition group-hover:translate-x-0.5 group-hover:text-ink">→</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="px-5 py-14 text-center text-sm text-muted">{f === "active" ? "No active projects. Signed agreements create one here automatically." : "Nothing here."}</p>
        )}
      </Card>
    </>
  );
}
