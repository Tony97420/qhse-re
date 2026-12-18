import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { AuthArt } from "@/components/AuthArt";
import { SignInForm } from "./SignInForm";

export const metadata: Metadata = { title: "Connexion" };

export default async function Page({ searchParams }: PageProps<"/connexion">) {
  const { erreur } = await searchParams; // lu en premier : page rendue à chaque requête
  if ((await prisma.organization.count()) === 0) redirect("/installation");
  return (
    <div className="auth">
      <AuthArt />
      <main className="auth-form">
        <SignInForm noOrg={erreur === "sans-entreprise"} />
      </main>
    </div>
  );
}
