-- A partner's device categories and their requests for more. The backend runs this on startup
-- (PartnerCategorySchema), so a deploy needs no hand-run SQL; every statement is IF NOT EXISTS. The same as
-- prisma/migrations/20261202000000_partner_categories. The backend reaches these with plain SQL only (no JPA
-- mapping), so Hibernate's startup validation never depends on them.

-- A partner's categories (smartphone, tablet, ...). Empty: not chosen yet, so the partner gets every category.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "categories" TEXT[] DEFAULT ARRAY[]::TEXT[];

CREATE TABLE IF NOT EXISTS "CategoryRequest" (
    "id" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "categories" TEXT[],
    "note" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "approved" TEXT[],
    "reviewNote" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CategoryRequest_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "CategoryRequest_partnerId_idx" ON "CategoryRequest"("partnerId");

CREATE INDEX IF NOT EXISTS "CategoryRequest_status_idx" ON "CategoryRequest"("status");
