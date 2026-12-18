-- AlterTable
ALTER TABLE "Constat" ADD COLUMN     "societeId" TEXT;

-- AlterTable
ALTER TABLE "Evenement" ADD COLUMN     "societeId" TEXT;

-- AlterTable
ALTER TABLE "Intervention" ADD COLUMN     "societeId" TEXT;

-- AlterTable
ALTER TABLE "Signalement" ADD COLUMN     "societeId" TEXT;

-- AlterTable
ALTER TABLE "Site" ADD COLUMN     "societeId" TEXT;

-- AlterTable
ALTER TABLE "StopWork" ADD COLUMN     "societeId" TEXT;

-- AlterTable
ALTER TABLE "Vehicule" ADD COLUMN     "categorie" TEXT,
ADD COLUMN     "codeParc" TEXT,
ADD COLUMN     "compteur" INTEGER,
ADD COLUMN     "dateCT" DATE,
ADD COLUMN     "dateMEC" DATE,
ADD COLUMN     "secteur" TEXT,
ADD COLUMN     "societeId" TEXT;

-- CreateTable
CREATE TABLE "Societe" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "code" TEXT,
    "type" TEXT,
    "logoId" TEXT,
    "adresse" TEXT,
    "telephone" TEXT,
    "email" TEXT,
    "statut" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Societe_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Personne" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "societeId" TEXT,
    "service" TEXT,
    "fonction" TEXT,
    "telephone" TEXT,
    "email" TEXT,
    "statut" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Personne_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Echeance" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "vehiculeId" TEXT NOT NULL,
    "nature" TEXT NOT NULL,
    "dateLimite" DATE,
    "datePrecedente" DATE,
    "rdvDate" DATE,
    "rdvHeure" TEXT,
    "operateur" TEXT,
    "statut" TEXT,
    "observations" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Echeance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Societe_organizationId_idx" ON "Societe"("organizationId");

-- CreateIndex
CREATE INDEX "Personne_organizationId_idx" ON "Personne"("organizationId");

-- CreateIndex
CREATE INDEX "Echeance_organizationId_dateLimite_idx" ON "Echeance"("organizationId", "dateLimite");

-- CreateIndex
CREATE INDEX "Echeance_vehiculeId_idx" ON "Echeance"("vehiculeId");
