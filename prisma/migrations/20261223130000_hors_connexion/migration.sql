-- Contrôles hors connexion : identifiants donnés par l’appareil (pas de doublon) et date de réception
ALTER TABLE "Fichier" ADD COLUMN "cleClient" TEXT;
ALTER TABLE "Releve" ADD COLUMN "cleClient" TEXT, ADD COLUMN "recuLe" TIMESTAMP(3);
CREATE UNIQUE INDEX "Fichier_organizationId_cleClient_key" ON "Fichier"("organizationId", "cleClient");
CREATE UNIQUE INDEX "Releve_organizationId_cleClient_key" ON "Releve"("organizationId", "cleClient");
