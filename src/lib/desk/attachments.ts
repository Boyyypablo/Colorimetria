/**
 * Validação e projeção de anexos de imagem nas conversas do atendimento (UX-DESK-1).
 * Limite: até 3 imagens JPG, PNG ou WebP, máximo 2 MB cada.
 */

import { DESK_ATTACHMENTS_API_BASE } from "./attachments-route";

export const MAX_ATTACHMENTS_PER_MESSAGE = 3;
export const MAX_ATTACHMENT_BYTES = 2 * 1024 * 1024;

export const ALLOWED_ATTACHMENT_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export const ATTACHMENT_ERRORS = {
  tooMany: "Você pode anexar até 3 imagens",
  tooLarge: "Imagem maior que 2 MB",
  invalidType: "Escolha uma imagem JPG, PNG ou WebP",
  uploadFailed: "Não foi possível enviar as imagens. Tente de novo.",
} as const;

export type StoredDeskAttachment = {
  id: string;
  storagePath: string;
  name: string;
  mime: "image/jpeg" | "image/png" | "image/webp";
  size: number;
};

export type PublicDeskAttachment = {
  id: string;
  name: string;
  mime: string;
  size: number;
  url: string;
};

/** Detecta o formato real pelos magic bytes (protege contra arquivos disfarçados). */
export function detectImageMimeFromBytes(
  bytes: Uint8Array,
): "image/jpeg" | "image/png" | "image/webp" | null {
  if (bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

export function extensionForAttachmentMime(
  mime: "image/jpeg" | "image/png" | "image/webp",
): "jpg" | "png" | "webp" {
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  return "jpg";
}

export function validateAttachmentBatch(
  files: Array<{ name: string; type: string; size: number }>,
  existingCount = 0,
): {
  accepted: Array<{ name: string; type: string; size: number; index: number }>;
  errors: string[];
} {
  const accepted: Array<{
    name: string;
    type: string;
    size: number;
    index: number;
  }> = [];
  const errors: string[] = [];
  let remaining = Math.max(0, MAX_ATTACHMENTS_PER_MESSAGE - existingCount);

  files.forEach((file, index) => {
    const mime = file.type.toLowerCase();
    if (!ALLOWED_ATTACHMENT_MIMES.has(mime)) {
      errors.push(`${file.name}: ${ATTACHMENT_ERRORS.invalidType}`);
      return;
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      errors.push(`${file.name}: ${ATTACHMENT_ERRORS.tooLarge}`);
      return;
    }
    if (remaining <= 0) {
      if (!errors.includes(ATTACHMENT_ERRORS.tooMany)) {
        errors.push(ATTACHMENT_ERRORS.tooMany);
      }
      return;
    }
    accepted.push({ ...file, index });
    remaining -= 1;
  });

  return { accepted, errors };
}

export function validateAttachmentBuffer(input: {
  name: string;
  size: number;
  bytes: Uint8Array;
}):
  | { ok: true; mime: "image/jpeg" | "image/png" | "image/webp" }
  | { ok: false; message: string } {
  if (input.size <= 0 || input.bytes.length === 0) {
    return { ok: false, message: ATTACHMENT_ERRORS.invalidType };
  }
  if (input.size > MAX_ATTACHMENT_BYTES || input.bytes.length > MAX_ATTACHMENT_BYTES) {
    return { ok: false, message: ATTACHMENT_ERRORS.tooLarge };
  }
  const detected = detectImageMimeFromBytes(input.bytes);
  if (!detected) {
    return { ok: false, message: ATTACHMENT_ERRORS.invalidType };
  }
  return { ok: true, mime: detected };
}

export function isInternalNoteMarker(rawAttachments: unknown): boolean {
  if (!rawAttachments || typeof rawAttachments !== "object" || Array.isArray(rawAttachments)) {
    return false;
  }
  return (rawAttachments as Record<string, unknown>).__internal === "note";
}

export function parseStoredAttachments(raw: unknown): StoredDeskAttachment[] {
  if (!Array.isArray(raw)) return [];
  const out: StoredDeskAttachment[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    if (
      typeof rec.id === "string" &&
      typeof rec.storagePath === "string" &&
      typeof rec.name === "string" &&
      typeof rec.mime === "string" &&
      typeof rec.size === "number"
    ) {
      if (ALLOWED_ATTACHMENT_MIMES.has(rec.mime)) {
        out.push({
          id: rec.id,
          storagePath: rec.storagePath,
          name: rec.name,
          mime: rec.mime as StoredDeskAttachment["mime"],
          size: rec.size,
        });
      }
    }
  }
  return out;
}

/** Projeta anexos sem jamais expor storagePath interno — usa a rota autenticada. */
export function toPublicAttachments(
  messageId: string,
  raw: unknown,
): PublicDeskAttachment[] {
  return parseStoredAttachments(raw).map((att) => ({
    id: att.id,
    name: att.name,
    mime: att.mime,
    size: att.size,
    url: `${DESK_ATTACHMENTS_API_BASE}/${encodeURIComponent(messageId)}/${encodeURIComponent(att.id)}`,
  }));
}
