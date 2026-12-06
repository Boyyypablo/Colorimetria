-- Migration aditiva: pacote Premium e dias de chat gravados no pedido.
-- Pedidos antigos ficam com chatDays NULL e mantêm a regra da época (análise sem chat, extensão de 72h).
ALTER TYPE "PaymentSku" ADD VALUE IF NOT EXISTS 'PREMIUM';
ALTER TABLE "PaymentOrder" ADD COLUMN IF NOT EXISTS "chatDays" INTEGER;
