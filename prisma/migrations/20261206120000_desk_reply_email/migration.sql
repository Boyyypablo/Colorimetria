-- Aviso por e-mail quando a consultora responde (no máximo 1 a cada 30 min por conversa).

-- AlterTable
ALTER TABLE "DeskThread" ADD COLUMN "clientEmailNotifiedAt" TIMESTAMP(3);
