// Cópia idêntica em src/lib/desk e glowing-desk/src/lib/desk (ver shared-copies.test.ts no app das clientes).
// Arquivo puro (sem Prisma): também é importado por componentes de cliente via @/lib/payments/config.

/** SKUs de pagamento (espelha o enum PaymentSku do Prisma). */
export type ChatPlanSku = "ANALYSIS" | "PREMIUM" | "CHAT_EXTENSION" | "REVIEW";

/** Essencial (ANALYSIS) inclui 7 dias de chat; cada extensão avulsa soma +7 dias. */
export const CHAT_WINDOW_DAYS = 7;
export const CHAT_WINDOW_HOURS = CHAT_WINDOW_DAYS * 24;
/** Premium inclui 30 dias de chat, videochamada de 30 min e garantia de reanálise. */
export const PREMIUM_CHAT_DAYS = 30;
export const PREMIUM_VIDEO_CALL_MINUTES = 30;
/** Compromisso de tempo de resposta da consultora (horas). */
export const CONSULTANT_RESPONSE_HOURS = 12;
/** Extensões compradas antes de `PaymentOrder.chatDays` existir valiam 72h. */
export const LEGACY_EXTENSION_DAYS = 3;

/** SKUs que liberam a cartela (análise completa). */
export const UNLOCK_SKUS = ["ANALYSIS", "PREMIUM"] as const;

export function isUnlockSku(sku: string): boolean {
  return sku === "ANALYSIS" || sku === "PREMIUM";
}

/** Dias de chat gravados no pedido no momento da compra (`PaymentOrder.chatDays`). */
export function chatDaysForSku(sku: ChatPlanSku): number | null {
  if (sku === "ANALYSIS") return CHAT_WINDOW_DAYS;
  if (sku === "PREMIUM") return PREMIUM_CHAT_DAYS;
  if (sku === "CHAT_EXTENSION") return CHAT_WINDOW_DAYS;
  return null; // REVIEW (legado): acesso sem expiração
}

/**
 * Dias de chat que um pedido PAGO concede. `chatDays` é o snapshot gravado na compra;
 * pedidos antigos (null) seguem a regra da época: análise sem chat, extensão de 72h.
 */
export function grantedChatDays(sku: ChatPlanSku, chatDays: number | null | undefined): number {
  if (typeof chatDays === "number" && Number.isFinite(chatDays) && chatDays > 0) {
    return chatDays;
  }
  if (sku === "CHAT_EXTENSION") return LEGACY_EXTENSION_DAYS;
  return 0;
}
