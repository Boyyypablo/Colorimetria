import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { hashIpForAudit } from "@/lib/security/crypto";

export type StaffAuditAction =
  | "LOGIN_SUCCESS"
  | "LOGIN_FAILED"
  | "LOGIN_LOCKED"
  | "TOTP_SETUP_STARTED"
  | "TOTP_SETUP_COMPLETED"
  | "TOTP_VERIFY_SUCCESS"
  | "TOTP_VERIFY_FAILED"
  | "BACKUP_CODE_USED"
  | "LOGOUT"
  | "LOGOUT_ALL"
  | "THREAD_ASSIGN"
  | "THREAD_TRANSFER"
  | "THREAD_ARCHIVE"
  | "THREAD_UNARCHIVE"
  | "REVIEW_SUBMITTED"
  | "REPLY_AFTER_CLOSE"
  | "QUICK_REPLY_CREATED"
  | "QUICK_REPLY_UPDATED"
  | "QUICK_REPLY_DELETED"
  | "CLIENT_NOTE_CREATED"
  | "CLIENT_NOTE_UPDATED"
  | "CLIENT_NOTE_DELETED"
  | "CLIENT_TAG_ADDED"
  | "CLIENT_TAG_REMOVED"
  | "STAFF_CREATED"
  | "STAFF_DEACTIVATED"
  | "STAFF_REACTIVATED"
  | "STAFF_ROLE_CHANGED"
  | "STAFF_TOTP_RESET"
  | "PASSWORD_CHANGED"
  | "BACKUP_CODES_REGENERATED"
  | "SESSION_REVOKED";

/** Rótulos em português para a tela de auditoria. */
export const STAFF_AUDIT_ACTION_LABELS: Record<StaffAuditAction, string> = {
  LOGIN_SUCCESS: "Login",
  LOGIN_FAILED: "Login recusado",
  LOGIN_LOCKED: "Login bloqueado (tentativas)",
  TOTP_SETUP_STARTED: "2FA: configuração iniciada",
  TOTP_SETUP_COMPLETED: "2FA: configurado",
  TOTP_VERIFY_SUCCESS: "2FA: verificado",
  TOTP_VERIFY_FAILED: "2FA: código recusado",
  BACKUP_CODE_USED: "2FA: código de backup usado",
  LOGOUT: "Saiu",
  LOGOUT_ALL: "Saiu de todos os dispositivos",
  THREAD_ASSIGN: "Assumiu conversa",
  THREAD_TRANSFER: "Encaminhou conversa",
  THREAD_ARCHIVE: "Arquivou conversa",
  THREAD_UNARCHIVE: "Reabriu conversa",
  REVIEW_SUBMITTED: "Validou cartela",
  REPLY_AFTER_CLOSE: "Respondeu com chat encerrado",
  QUICK_REPLY_CREATED: "Criou resposta rápida",
  QUICK_REPLY_UPDATED: "Editou resposta rápida",
  QUICK_REPLY_DELETED: "Apagou resposta rápida",
  CLIENT_NOTE_CREATED: "Criou nota da cliente",
  CLIENT_NOTE_UPDATED: "Editou nota da cliente",
  CLIENT_NOTE_DELETED: "Apagou nota da cliente",
  CLIENT_TAG_ADDED: "Adicionou etiqueta",
  CLIENT_TAG_REMOVED: "Removeu etiqueta",
  STAFF_CREATED: "Criou conta da equipe",
  STAFF_DEACTIVATED: "Desativou conta da equipe",
  STAFF_REACTIVATED: "Reativou conta da equipe",
  STAFF_ROLE_CHANGED: "Mudou papel",
  STAFF_TOTP_RESET: "Resetou 2FA",
  PASSWORD_CHANGED: "Trocou a senha",
  BACKUP_CODES_REGENERATED: "Gerou novos códigos de backup",
  SESSION_REVOKED: "Encerrou uma sessão",
};

export async function writeStaffAuditLog(input: {
  actorId?: string | null;
  action: StaffAuditAction;
  targetId?: string | null;
  ip?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    await prisma.staffAuditLog.create({
      data: {
        actorId: input.actorId ?? null,
        action: input.action,
        targetId: input.targetId ?? null,
        ipHash: hashIpForAudit(input.ip),
        metadata: input.metadata
          ? (input.metadata as Prisma.InputJsonValue)
          : undefined,
      },
    });
  } catch (err) {
    console.error(
      "[desk-audit]",
      input.action,
      err instanceof Error ? err.message : "unknown",
    );
  }
}
