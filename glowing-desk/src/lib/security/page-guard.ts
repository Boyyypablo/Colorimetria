import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import {
  getDeskSession,
  isAdminRole,
  type ActiveDeskSession,
} from "@/lib/security/session";

/**
 * Páginas do desk: exige login + 2FA verificado (redireciona para a etapa que falta).
 * Com `admin: true`, quem não é ADMIN recebe 404 (não revela que a página existe).
 */
/** Layout e página pedem a sessão na mesma requisição: uma ida ao banco só. */
const getPageSession = cache(() => getDeskSession({ requireVerified: false }));

export async function requireDeskPageSession(options?: {
  admin?: boolean;
}): Promise<ActiveDeskSession> {
  const session = await getPageSession();
  if (!session) redirect("/login");
  if (!session.user.totpEnabledAt || session.stage === "PENDING_2FA_SETUP") {
    redirect("/2fa/setup");
  }
  if (session.stage !== "VERIFIED") redirect("/2fa/verify");
  if (options?.admin && !isAdminRole(session.user.role)) notFound();
  return session;
}
