-- AlterTable
ALTER TABLE "Evenement" ADD COLUMN     "actionsImmediates" TEXT,
ADD COLUMN     "declarant" TEXT,
ADD COLUMN     "heure" TEXT,
ADD COLUMN     "photoId" TEXT,
ADD COLUMN     "siteId" TEXT,
ADD COLUMN     "temoins" TEXT,
ADD COLUMN     "vehiculeId" TEXT;

-- CreateTable
CREATE TABLE "Site" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "type" TEXT,
    "adresse" TEXT,
    "responsable" TEXT,
    "statut" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Site_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Vehicule" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "immatriculation" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "marque" TEXT,
    "siteId" TEXT,
    "prestataireId" TEXT,
    "flexibles" TEXT,
    "attelage" TEXT,
    "etat" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Vehicule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Prestataire" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "type" TEXT,
    "contact" TEXT,
    "telephone" TEXT,
    "email" TEXT,
    "statut" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Prestataire_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StopWork" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "date" DATE,
    "heure" TEXT,
    "siteId" TEXT,
    "vehiculeId" TEXT,
    "lieu" TEXT NOT NULL,
    "motif" TEXT,
    "description" TEXT,
    "photoId" TEXT,
    "declarant" TEXT,
    "statut" TEXT,
    "mesures" TEXT,
    "reprisePar" TEXT,
    "repriseLe" DATE,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StopWork_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Intervention" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "date" DATE,
    "vehiculeId" TEXT,
    "urgence" TEXT NOT NULL,
    "description" TEXT,
    "localisation" TEXT,
    "demandeur" TEXT,
    "statut" TEXT,
    "suite" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Intervention_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Grille" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "titre" TEXT NOT NULL,
    "code" TEXT,
    "categorie" TEXT NOT NULL,
    "frequence" TEXT NOT NULL,
    "cible" TEXT NOT NULL,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "modele" TEXT,
    "structure" JSONB NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Grille_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Releve" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "grilleId" TEXT NOT NULL,
    "titre" TEXT NOT NULL,
    "code" TEXT,
    "categorie" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "structure" JSONB NOT NULL,
    "date" DATE NOT NULL,
    "siteId" TEXT,
    "tracteurId" TEXT,
    "citerneId" TEXT,
    "evalue" TEXT,
    "entete" JSONB,
    "reponses" JSONB NOT NULL,
    "nbEcarts" INTEGER NOT NULL DEFAULT 0,
    "score" INTEGER,
    "scoreMax" INTEGER,
    "resultat" TEXT,
    "elimine" BOOLEAN NOT NULL DEFAULT false,
    "eliminatoires" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "commentaire" TEXT,
    "signature" TEXT,
    "auteurNom" TEXT NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Releve_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Site_organizationId_idx" ON "Site"("organizationId");

-- CreateIndex
CREATE INDEX "Vehicule_organizationId_idx" ON "Vehicule"("organizationId");

-- CreateIndex
CREATE INDEX "Prestataire_organizationId_idx" ON "Prestataire"("organizationId");

-- CreateIndex
CREATE INDEX "StopWork_organizationId_idx" ON "StopWork"("organizationId");

-- CreateIndex
CREATE INDEX "Intervention_organizationId_idx" ON "Intervention"("organizationId");

-- CreateIndex
CREATE INDEX "Grille_organizationId_idx" ON "Grille"("organizationId");

-- CreateIndex
CREATE INDEX "Releve_organizationId_date_idx" ON "Releve"("organizationId", "date");

-- CreateIndex
CREATE INDEX "Releve_grilleId_idx" ON "Releve"("grilleId");
