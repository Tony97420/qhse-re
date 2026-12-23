import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCtx } from "@/lib/context";
import { prisma } from "@/lib/db";
import { ROLES, ROLE_LABELS, asRole, canManageUsers } from "@/lib/permissions";
import { changeRole, designerResponsable, removeMember } from "./actions";
import { NewUserForm } from "./NewUserForm";

export const metadata: Metadata = { title: "Utilisateurs" };

export default async function UsersPage() {
  const ctx = await getCtx();
  if (!canManageUsers(ctx.role)) notFound();
  const members = await prisma.member.findMany({ where: { organizationId: ctx.orgId }, include: { user: true }, orderBy: { createdAt: "asc" } });
  const designes = new Set((await prisma.responsableDepart.findMany({ where: { organizationId: ctx.orgId }, select: { userId: true } })).map((d) => d.userId));
  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Utilisateurs</h1>
          <p>Les personnes qui ont accès à l’espace de {ctx.orgName}, et leur rôle.</p>
        </div>
      </div>
      <div className="tablewrap" style={{ marginBottom: 36 }}>
        <table className="stack">
          <thead><tr><th>Nom</th><th>E-mail</th><th>Rôle</th><th>Alertes avant départ</th><th>Double authentification</th><th /></tr></thead>
          <tbody>
            {members.map((m) => {
              const self = m.userId === ctx.userId;
              return (
                <tr key={m.id}>
                  <td data-label="Nom"><b>{m.user.name}</b></td>
                  <td data-label="E-mail">{m.user.email}</td>
                  <td data-label="Rôle">
                    {self ? ROLE_LABELS[asRole(m.role)] : (
                      <form action={changeRole.bind(null, m.id)} style={{ display: "flex", gap: 8 }}>
                        <select name="role" defaultValue={asRole(m.role)} aria-label={`Rôle de ${m.user.name}`} style={{ minHeight: 36, borderRadius: 8, border: "1px solid var(--line-strong)", background: "var(--bg)", color: "var(--ink)", padding: "0 8px" }}>
                          {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                        </select>
                        <button className="btn btn-ghost btn-sm" type="submit">Changer</button>
                      </form>
                    )}
                  </td>
                  <td data-label="Alertes départ">
                    {asRole(m.role) === "salarie" ? <span className="muted">Non</span> : (
                      <form action={designerResponsable.bind(null, m.userId, !designes.has(m.userId))} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        {designes.has(m.userId) && <span className="badge t-ok">Oui</span>}
                        <button className="btn btn-ghost btn-sm" type="submit" aria-label={`${designes.has(m.userId) ? "Retirer" : "Désigner"} ${m.user.name} pour les alertes avant départ`}>{designes.has(m.userId) ? "Retirer" : "Désigner"}</button>
                      </form>
                    )}
                  </td>
                  <td data-label="Double auth.">{m.user.twoFactorEnabled ? <span className="badge t-ok">Activée</span> : <span className="badge">Non</span>}</td>
                  <td>
                    {!self && (
                      <form action={removeMember.bind(null, m.id)}>
                        <button className="btn btn-danger btn-sm" type="submit">Retirer</button>
                      </form>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="muted" style={{ margin: "-22px 0 36px" }}>Les personnes désignées pour les alertes avant départ lisent l’humeur des chauffeurs et sont prévenues des défauts. Sans désignation, ce sont les administrateurs.</p>
      <section className="form">
        <h2>Ajouter une personne</h2>
        <NewUserForm />
      </section>
    </>
  );
}
