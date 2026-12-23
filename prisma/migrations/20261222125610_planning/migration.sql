-- CreateTable
CREATE TABLE "PlanningLigne" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "section" TEXT NOT NULL,
    "activite" TEXT NOT NULL,
    "nom" TEXT,
    "userId" TEXT,
    "creneau" TEXT,
    "horaire" TEXT,
    "vehicule" TEXT,
    "remorque" TEXT,
    "mission" TEXT,
    "client" TEXT,
    "voyages" TEXT,
    "consigne" TEXT,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlanningLigne_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PlanningLigne_organizationId_date_idx" ON "PlanningLigne"("organizationId", "date");

-- CreateIndex
CREATE INDEX "PlanningLigne_organizationId_userId_date_idx" ON "PlanningLigne"("organizationId", "userId", "date");
