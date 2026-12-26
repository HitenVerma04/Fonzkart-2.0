-- The partner wallet's tables. The backend runs this on startup (WalletSchema), so a deploy needs no hand-run SQL;
-- every statement is IF NOT EXISTS. Money is in paise (BIGINT). A wallet's balance is never stored: it is the sum of
-- its WalletEntry rows (availablePaise: money the partner can spend; heldPaise: money set aside for open pickups).

-- Settings of a partner's wallet (no balance here). instantPay: customers of this partner who chose UPI or a bank
-- transfer are paid from the wallet at pickup (hold at executive assignment, debit at pickup).
CREATE TABLE IF NOT EXISTS "WalletAccount" (
    "partnerId" TEXT NOT NULL,
    "instantPay" BOOLEAN NOT NULL DEFAULT false,
    "updatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WalletAccount_pkey" PRIMARY KEY ("partnerId")
);

-- The ledger. One row per event, never updated or deleted:
--   TOPUP       available +x            money added through Razorpay
--   HOLD        available -x, held +x   an executive was assigned: the order's price is set aside
--   RELEASE     available +x, held -x   the order was cancelled, re-routed or its price went down
--   DEBIT       held -x (available -y)  the device was picked up: the customer is paid from the wallet
--   ADJUSTMENT  available +/-x          a correction by a Fonzkart admin (with a note)
-- idempotencyKey makes every event happen once (topup:<paymentId>, debit:<orderId>, ...).
CREATE TABLE IF NOT EXISTS "WalletEntry" (
    "id" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "availablePaise" BIGINT NOT NULL DEFAULT 0,
    "heldPaise" BIGINT NOT NULL DEFAULT 0,
    "orderId" TEXT,
    "topUpId" TEXT,
    "payoutId" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "note" TEXT,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WalletEntry_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "WalletEntry_idempotencyKey_key" ON "WalletEntry"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "WalletEntry_partnerId_createdAt_idx" ON "WalletEntry"("partnerId", "createdAt");
CREATE INDEX IF NOT EXISTS "WalletEntry_orderId_idx" ON "WalletEntry"("orderId");

-- A top-up: a Razorpay order the partner pays through Checkout. status: created → paid (or failed).
CREATE TABLE IF NOT EXISTS "WalletTopUp" (
    "id" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "amountPaise" BIGINT NOT NULL,
    "feePaise" BIGINT NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'created',
    "razorpayOrderId" TEXT,
    "razorpayPaymentId" TEXT,
    "method" TEXT,
    "failureReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paidAt" TIMESTAMP(3),
    CONSTRAINT "WalletTopUp_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "WalletTopUp_razorpayOrderId_key" ON "WalletTopUp"("razorpayOrderId");
CREATE INDEX IF NOT EXISTS "WalletTopUp_partnerId_createdAt_idx" ON "WalletTopUp"("partnerId", "createdAt");

-- Paying the customer of an order from the partner's wallet (one per order). mode: razorpayx (UPI / IMPS through
-- RazorpayX) or manual (a Fonzkart admin transfers it and enters the UTR). status: sending → paid, due → paid,
-- failed (an admin retries or transfers by hand). destination is masked; the full details stay in the order.
CREATE TABLE IF NOT EXISTS "CustomerPayout" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "customerId" TEXT,
    "amountPaise" BIGINT NOT NULL,
    "method" TEXT NOT NULL,
    "destination" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "razorpayPayoutId" TEXT,
    "utr" TEXT,
    "failureReason" TEXT,
    "paidBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paidAt" TIMESTAMP(3),
    CONSTRAINT "CustomerPayout_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "CustomerPayout_orderId_key" ON "CustomerPayout"("orderId");
CREATE INDEX IF NOT EXISTS "CustomerPayout_status_idx" ON "CustomerPayout"("status");
CREATE INDEX IF NOT EXISTS "CustomerPayout_razorpayPayoutId_idx" ON "CustomerPayout"("razorpayPayoutId");

-- Razorpay webhook events already handled (X-Razorpay-Event-Id), so a delivery that comes twice is applied once.
CREATE TABLE IF NOT EXISTS "RazorpayEvent" (
    "eventId" TEXT NOT NULL,
    "event" TEXT NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RazorpayEvent_pkey" PRIMARY KEY ("eventId")
);

-- Retry queue for webhook deliveries (added 2026-12). A delivery whose handling fails is kept here and answered 200,
-- so Razorpay does not disable the webhook; WalletJobs applies it again with exponential backoff. status:
--   done       applied (payload is cleared)
--   retry      waiting for its next attempt (nextAttemptAt)
--   dead       gave up after the last attempt; an admin retries or dismisses it (Wallets → Webhook events)
--   dismissed  an admin decided it needs nothing
-- Rows from before this change have no status and count as done.
ALTER TABLE "RazorpayEvent" ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'done';
ALTER TABLE "RazorpayEvent" ADD COLUMN IF NOT EXISTS "attempts" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "RazorpayEvent" ADD COLUMN IF NOT EXISTS "nextAttemptAt" TIMESTAMP(3);
ALTER TABLE "RazorpayEvent" ADD COLUMN IF NOT EXISTS "lastError" TEXT;
ALTER TABLE "RazorpayEvent" ADD COLUMN IF NOT EXISTS "payload" TEXT;
ALTER TABLE "RazorpayEvent" ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3);
CREATE INDEX IF NOT EXISTS "RazorpayEvent_status_nextAttemptAt_idx" ON "RazorpayEvent"("status", "nextAttemptAt");

-- Customer payout follow-up (added 2026-12):
--   razorpayStatus  the last RazorpayX status applied for the current attempt (only moves forward, see PayoutTransitions)
--   sendTries       create calls of the current attempt whose outcome was unknown (timeout, 5xx)
--   nextTryAt       when the next create call or status check may run (backoff, and a short claim against doubles)
--   lastCheckedAt   when RazorpayX was last asked about this payout
--   reviewReason    set when the outcome is unknown or does not match (amount, currency): an admin checks the
--                   RazorpayX dashboard before anything else is sent
ALTER TABLE "CustomerPayout" ADD COLUMN IF NOT EXISTS "razorpayStatus" TEXT;
ALTER TABLE "CustomerPayout" ADD COLUMN IF NOT EXISTS "sendTries" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "CustomerPayout" ADD COLUMN IF NOT EXISTS "nextTryAt" TIMESTAMP(3);
ALTER TABLE "CustomerPayout" ADD COLUMN IF NOT EXISTS "lastCheckedAt" TIMESTAMP(3);
ALTER TABLE "CustomerPayout" ADD COLUMN IF NOT EXISTS "reviewReason" TEXT;
