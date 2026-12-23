-- AlterTable
ALTER TABLE "ResponsableDepart" ADD COLUMN     "ordre" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "AlerteDepart" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "cle" TEXT NOT NULL,
    "palier" INTEGER NOT NULL DEFAULT 0,
    "prochainLe" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "prisPar" TEXT,
    "prisLe" TIMESTAMP(3),
    "closLe" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AlerteDepart_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AbonnementPush" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AbonnementPush_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CleServeur" (
    "id" TEXT NOT NULL,
    "publique" TEXT NOT NULL,
    "privee" TEXT NOT NULL,

    CONSTRAINT "CleServeur_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AlerteDepart_organizationId_cle_key" ON "AlerteDepart"("organizationId", "cle");

-- CreateIndex
CREATE UNIQUE INDEX "AbonnementPush_endpoint_key" ON "AbonnementPush"("endpoint");

-- CreateIndex
CREATE INDEX "AbonnementPush_organizationId_userId_idx" ON "AbonnementPush"("organizationId", "userId");
