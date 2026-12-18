import { Sidebar } from "@/components/Sidebar";
import { getCtx } from "@/lib/context";
import { MODULE_ORDER } from "@/lib/modules";
import { ROLE_LABELS, can, canManageUsers, canSeeJournal, ownOnly } from "@/lib/permissions";
import { repo } from "@/lib/records";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const ctx = await getCtx();
  const visible = MODULE_ORDER.filter((m) => can(ctx.role, "read", m));
  const counts = await Promise.all(
    visible.map((m) =>
      repo(m).count({
        where: {
          organizationId: ctx.orgId,
          ...(ownOnly(ctx.role, m) ? { createdById: ctx.userId } : {}),
          // Pour le stop work, le compteur montre les arrêts en cours.
          ...(m === "stopwork" ? { statut: "Arrêt en cours" } : {}),
          // Plan d’actions et constats : ce qui reste ouvert ; veille : ce qui reste à évaluer.
          ...(m === "actions" ? { OR: [{ statut: null }, { statut: { not: "Clôturée" } }] } : {}),
          ...(m === "constats" ? { OR: [{ statut: null }, { statut: { not: "Clôturé" } }] } : {}),
          ...(m === "exigences" ? { applicable: "À évaluer" } : {}),
        },
      }),
    ),
  );
  return (
    <div className="shell">
      <Sidebar
        modules={visible.map((key, i) => ({ key, count: counts[i] }))}
        showUsers={canManageUsers(ctx.role)}
        showGrilles={can(ctx.role, "read", "grilles")}
        showJournal={canSeeJournal(ctx.role)}
        userName={ctx.userName}
        roleLabel={ROLE_LABELS[ctx.role]}
        orgName={ctx.orgName}
      />
      <main className="main">{children}</main>
    </div>
  );
}
