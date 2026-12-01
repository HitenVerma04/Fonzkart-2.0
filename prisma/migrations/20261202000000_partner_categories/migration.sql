-- AlterTable: a partner's device categories (empty: not chosen yet, every category)
ALTER TABLE "User" ADD COLUMN "categories" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "CategoryRequest" (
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

-- CreateIndex
CREATE INDEX "CategoryRequest_partnerId_idx" ON "CategoryRequest"("partnerId");

-- CreateIndex
CREATE INDEX "CategoryRequest_status_idx" ON "CategoryRequest"("status");
