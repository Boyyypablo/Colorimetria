/**
 * Proteção anti-PII e validação segura de links públicos para o atendimento
 * (aplicada no servidor aos dois lados: cliente e consultora).
 */

export const PII_BLOCK_MESSAGE =
  "Retire o dado de contato para enviar esta mensagem.";

export const PUBLIC_COMPOSER_PRIVACY_HINT =
  "Mantenha o atendimento por aqui. Telefones, WhatsApp e e-mails ficam bloqueados. Você pode compartilhar links públicos.";

export type PiiCheckResult =
  | { ok: true; externalLinks: string[] }
  | { ok: false; reason: "personal_contact_blocked"; matched: string[]; message: string };

const BLOCK_PATTERNS: Array<{ id: string; re: RegExp }> = [
  { id: "email", re: /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i },
  {
    id: "phone",
    re: /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,3}\)?[\s.-]?)?\d{4,5}[\s.-]?\d{4}\b/,
  },
  {
    id: "whatsapp",
    re: /(?:wa\.me|api\.whatsapp\.com|whatsapp\.com\/send|chat\.whatsapp\.com|\bwhatsapp\b)/i,
  },
  {
    id: "telegram",
    re: /(?:t\.me\/|telegram\.me\/|\btelegram\b)/i,
  },
  {
    id: "direct_invite",
    re: /(?:me\s+chama|me\s+liga|manda\s+(?:um\s+)?(?:zap|whats|msg)|dm\s+no\s+(?:zap|insta|instagram)|chama\s+no\s+(?:zap|whats|privado|direct))/i,
  },
];

const URL_RE = /https?:\/\/[^\s<>"']+/gi;

const BLOCKED_LINK_HOSTS = new Set([
  "wa.me",
  "api.whatsapp.com",
  "whatsapp.com",
  "www.whatsapp.com",
  "chat.whatsapp.com",
  "t.me",
  "telegram.me",
  "www.telegram.me",
]);

export function sanitizePublicHttpUrl(raw: string): {
  url: string;
  hostname: string;
} | null {
  const cleaned = raw.trim().replace(/[.,);!?]+$/, "");
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    if (!host || BLOCKED_LINK_HOSTS.has(host)) {
      return null;
    }
    return { url: parsed.toString(), hostname: host };
  } catch {
    return null;
  }
}

export function extractPublicLinks(text: string): string[] {
  const matches = text.match(URL_RE) || [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const m of matches) {
    const safe = sanitizePublicHttpUrl(m);
    if (!safe || seen.has(safe.url)) continue;
    seen.add(safe.url);
    out.push(safe.url);
  }
  return out;
}

export function checkPersonalContact(text: string): PiiCheckResult {
  const matched: string[] = [];
  for (const pattern of BLOCK_PATTERNS) {
    if (pattern.re.test(text)) {
      matched.push(pattern.id);
    }
  }
  if (matched.length > 0) {
    return {
      ok: false,
      reason: "personal_contact_blocked",
      matched,
      message: PII_BLOCK_MESSAGE,
    };
  }
  return {
    ok: true,
    externalLinks: extractPublicLinks(text),
  };
}

export type TextLinkSegment =
  | { kind: "text"; value: string }
  | { kind: "link"; value: string; href: string; hostname: string };

/** Divide um texto em trechos de texto simples e links públicos http/https seguros. */
export function splitTextWithPublicLinks(text: string): TextLinkSegment[] {
  if (!text) return [];
  const segments: TextLinkSegment[] = [];
  const re = new RegExp(URL_RE.source, "gi");
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = re.exec(text)) !== null) {
    const raw = match[0];
    const start = match.index;
    const trimmed = raw.replace(/[.,);!?]+$/, "");
    const trailing = raw.slice(trimmed.length);
    const safe = sanitizePublicHttpUrl(trimmed);

    if (start > lastIndex) {
      segments.push({ kind: "text", value: text.slice(lastIndex, start) });
    }

    if (safe) {
      segments.push({
        kind: "link",
        value: trimmed,
        href: safe.url,
        hostname: safe.hostname,
      });
      if (trailing) {
        segments.push({ kind: "text", value: trailing });
      }
    } else {
      segments.push({ kind: "text", value: raw });
    }

    lastIndex = start + raw.length;
  }

  if (lastIndex < text.length) {
    segments.push({ kind: "text", value: text.slice(lastIndex) });
  }

  return segments;
}
