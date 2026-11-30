-- Migration aditiva: adiciona SKU CHAT_EXTENSION para renovação avulsa de +3 dias (72h) de chat
ALTER TYPE "PaymentSku" ADD VALUE IF NOT EXISTS 'CHAT_EXTENSION';
