-- AlterTable
ALTER TABLE "Action" ADD COLUMN     "actionClient" TEXT,
ADD COLUMN     "cloturePar" TEXT,
ADD COLUMN     "constatId" TEXT,
ADD COLUMN     "dateCloture" DATE,
ADD COLUMN     "dateVerification" DATE,
ADD COLUMN     "resultat" TEXT,
ADD COLUMN     "type" TEXT,
ADD COLUMN     "verdict" TEXT;

-- CreateTable
CREATE TABLE "Constat" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "numero" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "heure" TEXT,
    "categorie" TEXT NOT NULL,
    "rattrapage" TEXT,
    "typeControle" TEXT,
    "clientId" TEXT,
    "siteId" TEXT,
    "vehiculeId" TEXT,
    "lieu" TEXT,
    "declarant" TEXT,
    "reclamation" TEXT,
    "graviteReelle" INTEGER,
    "gravitePotentielle" INTEGER,
    "probabilite" INTEGER,
    "typeEvenement" TEXT,
    "description" TEXT,
    "ficheEnquete" TEXT,
    "analyse" TEXT,
    "causesImmediates" TEXT,
    "causesProfondes" TEXT,
    "consequences" TEXT,
    "impacts" TEXT,
    "referenceDoc" TEXT,
    "commentaires" TEXT,
    "statut" TEXT,
    "dateCloture" DATE,
    "cloturePar" TEXT,
    "sourceModule" TEXT,
    "sourceId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Constat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Exigence" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "titre" TEXT NOT NULL,
    "reference" TEXT,
    "theme" TEXT,
    "source" TEXT,
    "url" TEXT,
    "datePublication" DATE,
    "dateVigueur" DATE,
    "resume" TEXT,
    "applicable" TEXT,
    "conformite" TEXT,
    "preuve" TEXT,
    "responsable" TEXT,
    "prochaineEvaluation" DATE,
    "commentaires" TEXT,
    "externeId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Exigence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VeilleConfig" (
    "organizationId" TEXT NOT NULL,
    "motsCles" JSONB NOT NULL,
    "derniereRecherche" TIMESTAMP(3),
    "dernierResultat" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VeilleConfig_pkey" PRIMARY KEY ("organizationId")
);

-- CreateIndex
CREATE INDEX "Constat_organizationId_date_idx" ON "Constat"("organizationId", "date");

-- CreateIndex
CREATE INDEX "Constat_sourceModule_sourceId_idx" ON "Constat"("sourceModule", "sourceId");

-- CreateIndex
CREATE UNIQUE INDEX "Constat_organizationId_numero_key" ON "Constat"("organizationId", "numero");

-- CreateIndex
CREATE INDEX "Exigence_organizationId_idx" ON "Exigence"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "Exigence_organizationId_externeId_key" ON "Exigence"("organizationId", "externeId");

-- CreateIndex
CREATE INDEX "Action_constatId_idx" ON "Action"("constatId");

-- Les actions « Fait » deviennent « Clôturée » (liste d'états du plan d'actions EN-QUA 011).
UPDATE "Action" SET "statut" = 'Clôturée' WHERE "statut" = 'Fait';
