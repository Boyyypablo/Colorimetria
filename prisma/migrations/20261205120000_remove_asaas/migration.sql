-- Asaas foi removido do produto: pagamentos são 100% Stripe.
-- Verificado antes da remoção: nenhum PaymentOrder/User com dados do Asaas.

-- DropIndex
DROP INDEX IF EXISTS "PaymentOrder_asaasPaymentId_key";

-- AlterTable
ALTER TABLE "PaymentOrder"
    DROP COLUMN IF EXISTS "asaasPaymentId",
    DROP COLUMN IF EXISTS "asaasCustomerId",
    DROP COLUMN IF EXISTS "pixQrCode",
    DROP COLUMN IF EXISTS "pixCopyPaste",
    ALTER COLUMN "provider" SET DEFAULT 'stripe';

-- AlterTable
ALTER TABLE "User" DROP COLUMN IF EXISTS "asaasCustomerId";
