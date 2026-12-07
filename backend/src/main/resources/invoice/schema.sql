-- Pickup invoices. The backend runs this on startup (InvoiceSchema), so a deploy needs no hand-run SQL; every
-- statement is IF NOT EXISTS.

-- One invoice per picked-up order: the customer sold the device, the order's partner bought it, issued through
-- Fonzkart. The customer and the partner get the same invoice (same number) as their own copy. data: what the invoice
-- says (seller, buyer, device, price, issuer), frozen when it is issued; only the payment's status is read live.
-- token: the unguessable part of the invoice's link (fonzkart.in/invoice/<token>), also in its QR code.
CREATE TABLE IF NOT EXISTS "Invoice" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "fy" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "emailedAt" TIMESTAMP(3),
    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "Invoice_orderId_key" ON "Invoice"("orderId");
CREATE UNIQUE INDEX IF NOT EXISTS "Invoice_number_key" ON "Invoice"("number");
CREATE UNIQUE INDEX IF NOT EXISTS "Invoice_token_key" ON "Invoice"("token");

-- The last invoice number used in each financial year (fy "2627" = April 2026 to March 2027). Numbers are taken in
-- the same transaction as the invoice, so they run on without gaps.
CREATE TABLE IF NOT EXISTS "InvoiceCounter" (
    "fy" TEXT NOT NULL,
    "last" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "InvoiceCounter_pkey" PRIMARY KEY ("fy")
);

-- A partner's business details for the buyer's side of their invoices (all optional; the partner's account name,
-- phone and email are used when blank).
CREATE TABLE IF NOT EXISTS "PartnerBusiness" (
    "partnerId" TEXT NOT NULL,
    "businessName" TEXT,
    "gstin" TEXT,
    "address" TEXT,
    "state" TEXT,
    "updatedBy" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PartnerBusiness_pkey" PRIMARY KEY ("partnerId")
);
