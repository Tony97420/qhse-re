import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { prisma } from "@/lib/db";
import { AuthArt } from "@/components/AuthArt";
import { SetupForm } from "./SetupForm";

export const metadata: Metadata = { title: "Installation" };

export default async function Page() {
  await connection();
  if ((await prisma.organization.count()) > 0) redirect("/connexion");
  return (
    <div className="auth">
      <AuthArt />
      <main className="auth-form">
        <SetupForm />
      </main>
    </div>
  );
}
