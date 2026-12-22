-- CreateTable
CREATE TABLE "Diffusion" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "titre" TEXT NOT NULL,
    "categorie" TEXT NOT NULL,
    "message" TEXT,
    "dateLimite" DATE,
    "documentId" TEXT,
    "statut" TEXT NOT NULL DEFAULT 'En cours',
    "auteurNom" TEXT NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Diffusion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DiffusionFichier" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "diffusionId" TEXT NOT NULL,
    "fichierId" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "taille" INTEGER NOT NULL,
    "ordre" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "DiffusionFichier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DiffusionDestinataire" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "diffusionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "ouverts" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "ouvertLe" TIMESTAMP(3),
    "confirmeLe" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DiffusionDestinataire_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Diffusion_organizationId_createdAt_idx" ON "Diffusion"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "DiffusionFichier_diffusionId_idx" ON "DiffusionFichier"("diffusionId");

-- CreateIndex
CREATE INDEX "DiffusionFichier_fichierId_idx" ON "DiffusionFichier"("fichierId");

-- CreateIndex
CREATE INDEX "DiffusionDestinataire_organizationId_userId_idx" ON "DiffusionDestinataire"("organizationId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "DiffusionDestinataire_diffusionId_userId_key" ON "DiffusionDestinataire"("diffusionId", "userId");

-- AddForeignKey
ALTER TABLE "DiffusionFichier" ADD CONSTRAINT "DiffusionFichier_diffusionId_fkey" FOREIGN KEY ("diffusionId") REFERENCES "Diffusion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiffusionDestinataire" ADD CONSTRAINT "DiffusionDestinataire_diffusionId_fkey" FOREIGN KEY ("diffusionId") REFERENCES "Diffusion"("id") ON DELETE CASCADE ON UPDATE CASCADE;
