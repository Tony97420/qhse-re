import { Sidebar } from "@/components/Sidebar";
import { getCtx } from "@/lib/context";
import { MODULE_ORDER } from "@/lib/modules";
import { ROLE_LABELS, can, canManageUsers, canSeeJournal } from "@/lib/permissions";
import { repo } from "@/lib/records";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const ctx = await getCtx();
  const visible = MODULE_ORDER.filter((m) => can(ctx.role, "read", m));
  const counts = await Promise.all(visible.map((m) => repo(m).count({ where: { organizationId: ctx.orgId } })));
  return (
    <div className="shell">
      <Sidebar
        modules={visible.map((key, i) => ({ key, count: counts[i] }))}
        showUsers={canManageUsers(ctx.role)}
        showJournal={canSeeJournal(ctx.role)}
        userName={ctx.userName}
        roleLabel={ROLE_LABELS[ctx.role]}
        orgName={ctx.orgName}
      />
      <main className="main">{children}</main>
    </div>
  );
}
