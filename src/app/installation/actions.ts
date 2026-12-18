"use server";

import { prisma } from "@/lib/db";
import { addMember, createUserWithPassword } from "@/lib/users";
import { installerBibliotheque } from "@/lib/releves";

export type SetupState = { error?: string; done?: boolean } | undefined;

/** Première installation : crée l’entreprise et son administrateur. Refusé dès qu’une entreprise existe. */
export async function setup(_prev: SetupState, fd: FormData): Promise<SetupState> {
  if ((await prisma.organization.count()) > 0) return { error: "L’installation a déjà été faite." };
  const company = String(fd.get("company") ?? "").trim();
  const name = String(fd.get("name") ?? "").trim();
  const email = String(fd.get("email") ?? "").trim();
  const password = String(fd.get("password") ?? "");
  if (!company || !name || !email) return { error: "Tous les champs sont obligatoires." };
  try {
    const user = await createUserWithPassword({ name, email, password });
    const slug = company.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "entreprise";
    const org = await prisma.organization.create({ data: { id: crypto.randomUUID(), name: company, slug, createdAt: new Date() } });
    await addMember(org.id, user.id, "admin");
    // Les grilles prêtes à l’emploi sont proposées dès le départ.
    await installerBibliotheque(org.id, user.id);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Erreur à l’installation." };
  }
  return { done: true };
}
