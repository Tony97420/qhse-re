-- CreateTable
CREATE TABLE "Depart" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "vehicule" TEXT NOT NULL,
    "remorque" TEXT NOT NULL DEFAULT '',
    "trajetLe" TIMESTAMP(3),
    "trajetResume" TEXT,
    "decision" TEXT,
    "motif" TEXT,
    "decidePar" TEXT,
    "decideLe" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Depart_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Humeur" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "niveau" TEXT NOT NULL,
    "commentaire" TEXT,
    "vuPar" TEXT,
    "vuLe" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Humeur_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResponsableDepart" (
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ResponsableDepart_pkey" PRIMARY KEY ("organizationId","userId")
);

-- CreateIndex
CREATE UNIQUE INDEX "Depart_organizationId_userId_date_vehicule_remorque_key" ON "Depart"("organizationId", "userId", "date", "vehicule", "remorque");

-- CreateIndex
CREATE UNIQUE INDEX "Humeur_organizationId_userId_date_key" ON "Humeur"("organizationId", "userId", "date");
