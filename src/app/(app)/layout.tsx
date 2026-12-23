import { EtatAppareil } from "@/components/hors-connexion/EtatAppareil";
import { Sidebar } from "@/components/Sidebar";
import { SectionTabs } from "@/components/SectionTabs";
import { getCtx } from "@/lib/context";
import { rubriquesPour } from "@/lib/navigation";
import { accesTerrain, ROLE_LABELS, can, ownOnly } from "@/lib/permissions";
import { alertesDepart } from "@/lib/depart";
import { nbALire } from "@/lib/diffusions";
import { repo } from "@/lib/records";
import { prisma } from "@/lib/db";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const ctx = await getCtx();
  const rubriques = rubriquesPour(ctx.role);
  const modules = rubriques.flatMap((r) => r.onglets.map((o) => o.module).filter((x) => x !== undefined));
  const counts = await Promise.all(
    modules.map((m) =>
      repo(m).count({
        where: {
          organizationId: ctx.orgId,
          ...(ownOnly(ctx.role, m) ? { createdById: ctx.userId } : {}),
          // Ce qui demande une suite : arrêts en cours, actions et constats ouverts, textes à évaluer.
          ...(m === "stopwork" ? { statut: "Arrêt en cours" } : {}),
          ...(m === "actions" ? { OR: [{ statut: null }, { statut: { not: "Clôturée" } }] } : {}),
          ...(m === "constats" ? { OR: [{ statut: null }, { statut: { not: "Clôturé" } }] } : {}),
          ...(m === "exigences" ? { applicable: "À évaluer" } : {}),
        },
      }),
    ),
  );
  const count = new Map(modules.map((m, i) => [m, counts[i]]));
  for (const r of rubriques) {
    for (const o of r.onglets) {
      if (!o.module) continue;
      // Les compteurs ne s’affichent que là où ils signalent quelque chose à faire.
      if (["stopwork", "actions", "constats", "exigences"].includes(o.module)) o.count = count.get(o.module);
      if (o.module === "stopwork") o.hot = (o.count ?? 0) > 0;
    }
    if (r.key === "suivre") {
      const stops = count.get("stopwork") ?? 0;
      r.count = stops || count.get("actions");
      r.hot = stops > 0;
    }
    if (r.key === "conformite") r.count = count.get("exigences") || undefined;
  }

  // Humeurs, défauts et retards avant les départs du jour.
  const alertes = (await alertesDepart(ctx)).total;
  for (const r of rubriques) {
    for (const o of r.onglets) if (o.href === "/departs" && alertes) Object.assign(o, { count: alertes, hot: true });
    if (r.key === "suivre" && alertes) Object.assign(r, { count: (r.hot ? r.count ?? 0 : 0) + alertes, hot: true });
  }

  // Documents reçus que la personne connectée n’a pas encore confirmés.
  const aLire = await nbALire(ctx);
  for (const r of rubriques) for (const o of r.onglets) if (o.href === "/diffusions" && aLire) Object.assign(o, { count: aLire, hot: true });

  // Logo du groupe (société de type « Groupe ») affiché en tête du menu.
  const groupe = await prisma.societe.findFirst({ where: { organizationId: ctx.orgId, type: "Groupe", logoId: { not: null } }, select: { nom: true, logoId: true } });

  return (
    <div className="shell">
      <Sidebar
        rubriques={rubriques}
        salarie={accesTerrain(ctx.role)}
        gerePlanning={can(ctx.role, "update", "planning")}
        peutDeclarer={can(ctx.role, "create", "releves")}
        voitDocuments={can(ctx.role, "read", "documents")}
        aLire={aLire}
        alertesDepart={alertes}
        utilisateur={{ id: ctx.userId, orgId: ctx.orgId, nom: ctx.userName }}
        roleLabel={ROLE_LABELS[ctx.role]}
        orgName={ctx.orgName}
        logo={groupe ? { src: `/api/fichiers/${groupe.logoId}`, alt: groupe.nom } : null}
      />
      <main className="main">
        <EtatAppareil utilisateur={{ id: ctx.userId, orgId: ctx.orgId, nom: ctx.userName }} />
        <SectionTabs rubriques={rubriques} />
        {children}
      </main>
    </div>
  );
}
