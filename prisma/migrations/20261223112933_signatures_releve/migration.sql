-- CreateTable
CREATE TABLE "ReleveSignature" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "releveId" TEXT NOT NULL,
    "signataire" TEXT NOT NULL,
    "libelle" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "image" TEXT,
    "motif" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReleveSignature_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ReleveSignature_organizationId_idx" ON "ReleveSignature"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "ReleveSignature_releveId_signataire_key" ON "ReleveSignature"("releveId", "signataire");
