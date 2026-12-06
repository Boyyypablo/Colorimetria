import {
  DESK_NOTIFY_HEADER,
  DESK_NOTIFY_PATH,
  deskNotifySecret,
  signDeskNotify,
} from "./desk-notify-signature";

export type ClientAppNotifyResult = "sent" | "disabled" | "failed";

/** URL pública do app da cliente (`CLIENT_APP_URL`, http/https). */
export function clientAppBaseUrl(
  env: Record<string, string | undefined> = process.env,
): string | null {
  const raw = env.CLIENT_APP_URL?.trim();
  if (!raw || !/^https?:\/\//i.test(raw)) return null;
  return raw.replace(/\/+$/, "");
}

/**
 * Avisa o app da cliente que a consultora respondeu (chamada assinada).
 * O app da cliente decide o e-mail: só se ela não ler, no máximo 1 a cada 30 min.
 * Sem `CLIENT_APP_URL` ou `DESK_NOTIFY_SECRET`, fica desligado. Nunca lança erro.
 */
export async function notifyClientAppOfReply(
  input: { threadId: string; messageId: string },
  deps: {
    env?: Record<string, string | undefined>;
    fetchImpl?: typeof fetch;
  } = {},
): Promise<ClientAppNotifyResult> {
  const env = deps.env ?? process.env;
  const base = clientAppBaseUrl(env);
  const secret = deskNotifySecret(env);
  if (!base || !secret) return "disabled";

  const body = JSON.stringify({ threadId: input.threadId, messageId: input.messageId });
  try {
    const res = await (deps.fetchImpl ?? fetch)(`${base}${DESK_NOTIFY_PATH}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        [DESK_NOTIFY_HEADER]: signDeskNotify(secret, body),
      },
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      console.warn(`[desk-notify] app da cliente recusou o aviso (HTTP ${res.status})`);
      return "failed";
    }
    return "sent";
  } catch {
    console.warn("[desk-notify] não foi possível avisar o app da cliente");
    return "failed";
  }
}
