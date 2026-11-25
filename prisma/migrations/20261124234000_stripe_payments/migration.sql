-- AlterTable (additive, non-destructive Stripe Checkout support)
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "stripeCustomerId" TEXT;

ALTER TABLE "PaymentOrder"
    ADD COLUMN IF NOT EXISTS "provider" TEXT NOT NULL DEFAULT 'asaas',
    ADD COLUMN IF NOT EXISTS "stripeSessionId" TEXT,
    ADD COLUMN IF NOT EXISTS "stripePaymentIntentId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "PaymentOrder_stripeSessionId_key" ON "PaymentOrder"("stripeSessionId");
CREATE UNIQUE INDEX IF NOT EXISTS "PaymentOrder_stripePaymentIntentId_key" ON "PaymentOrder"("stripePaymentIntentId");
