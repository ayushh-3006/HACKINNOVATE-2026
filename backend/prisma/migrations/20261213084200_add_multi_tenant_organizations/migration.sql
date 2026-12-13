-- CreateEnum
CREATE TYPE "BusinessType" AS ENUM ('HOSPITAL', 'CLINIC', 'SALON', 'PARLOUR', 'BANK', 'GOVERNMENT', 'OTHER');

-- DropIndex
DROP INDEX "Counter_counterNumber_key";

-- CreateTable
CREATE TABLE "Organization" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "businessType" "BusinessType" NOT NULL DEFAULT 'CLINIC',
    "ownerName" TEXT NOT NULL,
    "businessEmail" TEXT NOT NULL,
    "contactPhone" TEXT NOT NULL,
    "address" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Organization_slug_key" ON "Organization"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Organization_businessEmail_key" ON "Organization"("businessEmail");

-- CreateIndex
CREATE INDEX "Organization_isActive_idx" ON "Organization"("isActive");

-- CreateIndex
CREATE INDEX "Organization_businessType_idx" ON "Organization"("businessType");

-- CreateIndex
CREATE INDEX "Organization_createdAt_idx" ON "Organization"("createdAt");

-- AlterTable: add organizationId nullable first for safe backfill of any existing rows
ALTER TABLE "Counter" ADD COLUMN "organizationId" TEXT;
ALTER TABLE "Service" ADD COLUMN "organizationId" TEXT;
ALTER TABLE "Staff" ADD COLUMN "organizationId" TEXT,
ALTER COLUMN "clerkUserId" DROP NOT NULL;
ALTER TABLE "Token" ADD COLUMN "organizationId" TEXT;

-- Safe conditional backfill: only runs if pre-existing legacy rows are present without an organizationId
DO $$
DECLARE
  default_org_id TEXT := '00000000-0000-4000-8000-000000000001';
  has_legacy_rows BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM "Staff" WHERE "organizationId" IS NULL
    UNION ALL
    SELECT 1 FROM "Service" WHERE "organizationId" IS NULL
    UNION ALL
    SELECT 1 FROM "Counter" WHERE "organizationId" IS NULL
    UNION ALL
    SELECT 1 FROM "Token" WHERE "organizationId" IS NULL
  ) INTO has_legacy_rows;

  IF has_legacy_rows THEN
    INSERT INTO "Organization" (
      "id",
      "name",
      "slug",
      "businessType",
      "ownerName",
      "businessEmail",
      "contactPhone",
      "address",
      "isActive",
      "createdAt",
      "updatedAt"
    )
    VALUES (
      default_org_id,
      'CityCare Clinic',
      'citycare-clinic',
      'CLINIC',
      'System Administrator',
      'legacy-admin@citycare-clinic.local',
      '+919000000000',
      'Legacy Default Branch',
      true,
      NOW(),
      NOW()
    )
    ON CONFLICT ("slug") DO NOTHING;

    SELECT "id" INTO default_org_id FROM "Organization" WHERE "slug" = 'citycare-clinic' LIMIT 1;

    UPDATE "Staff" SET "organizationId" = default_org_id WHERE "organizationId" IS NULL;
    UPDATE "Service" SET "organizationId" = default_org_id WHERE "organizationId" IS NULL;
    UPDATE "Counter" SET "organizationId" = default_org_id WHERE "organizationId" IS NULL;
    UPDATE "Token" SET "organizationId" = default_org_id WHERE "organizationId" IS NULL;
  END IF;
END $$;

-- Enforce NOT NULL after safe backfill
ALTER TABLE "Counter" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "Service" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "Staff" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "Token" ALTER COLUMN "organizationId" SET NOT NULL;

-- CreateIndex
CREATE INDEX "Counter_organizationId_idx" ON "Counter"("organizationId");
CREATE INDEX "Counter_organizationId_isActive_idx" ON "Counter"("organizationId", "isActive");
CREATE UNIQUE INDEX "Counter_organizationId_counterNumber_key" ON "Counter"("organizationId", "counterNumber");

-- CreateIndex
CREATE INDEX "Service_organizationId_idx" ON "Service"("organizationId");
CREATE INDEX "Service_organizationId_isActive_idx" ON "Service"("organizationId", "isActive");

-- CreateIndex
CREATE INDEX "Staff_organizationId_idx" ON "Staff"("organizationId");
CREATE INDEX "Staff_organizationId_isActive_idx" ON "Staff"("organizationId", "isActive");
CREATE INDEX "Staff_email_idx" ON "Staff"("email");
CREATE UNIQUE INDEX "Staff_organizationId_email_key" ON "Staff"("organizationId", "email");

-- CreateIndex
CREATE INDEX "Token_organizationId_idx" ON "Token"("organizationId");
CREATE INDEX "Token_organizationId_status_idx" ON "Token"("organizationId", "status");
CREATE INDEX "Token_organizationId_createdAt_idx" ON "Token"("organizationId", "createdAt");
CREATE INDEX "Token_organizationId_queueDate_status_idx" ON "Token"("organizationId", "queueDate", "status");

-- AddForeignKey
ALTER TABLE "Staff" ADD CONSTRAINT "Staff_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Service" ADD CONSTRAINT "Service_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Counter" ADD CONSTRAINT "Counter_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Token" ADD CONSTRAINT "Token_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
