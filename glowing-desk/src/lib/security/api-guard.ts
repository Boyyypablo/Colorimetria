import { NextResponse } from "next/server";
import { verifySameOriginRequest } from "@/lib/security/csrf";
import {
  getDeskSession,
  isAdminRole,
  type ActiveDeskSession,
} from "@/lib/security/session";

export type GuardResult =
  | { ok: true; session: ActiveDeskSession }
  | { ok: false; response: NextResponse };

/**
 * Guarda comum das rotas do desk: Origin (mutações), sessão com 2FA verificado
 * e, quando pedido, papel ADMIN.
 */
export async function guardDeskRequest(
  request: Request,
  options?: { admin?: boolean },
): Promise<GuardResult> {
  const originCheck = verifySameOriginRequest(request);
  if (!originCheck.ok) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Requisição inválida." }, { status: 403 }),
    };
  }

  const session = await getDeskSession({ requireVerified: true });
  if (!session) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Faça login com 2FA para continuar." },
        { status: 401 },
      ),
    };
  }

  if (options?.admin && !isAdminRole(session.user.role)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Somente administradoras podem fazer isso." },
        { status: 403 },
      ),
    };
  }

  return { ok: true, session };
}
