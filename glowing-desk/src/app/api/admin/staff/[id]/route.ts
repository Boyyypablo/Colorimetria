import { NextResponse } from "next/server";
import { z } from "zod";
import {
  listStaff,
  resetStaffTotp,
  setStaffActive,
  setStaffRole,
} from "@/lib/desk/staff-admin";
import { guardDeskRequest } from "@/lib/security/api-guard";
import { writeStaffAuditLog, type StaffAuditAction } from "@/lib/security/audit";
import { extractClientIp } from "@/lib/security/csrf";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

const patchSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("deactivate") }),
  z.object({ action: z.literal("reactivate") }),
  z.object({ action: z.literal("reset_totp") }),
  z.object({
    action: z.literal("set_role"),
    role: z.enum(["CONSULTANT", "ADMIN"]),
  }),
]);

const ERRORS: Record<string, [number, string]> = {
  STAFF_NOT_FOUND: [404, "Pessoa da equipe não encontrada."],
  SELF_DEACTIVATE: [400, "Você não pode desativar a própria conta."],
  SELF_DEMOTE: [400, "Você não pode tirar o próprio acesso de administradora."],
  LAST_ADMIN: [400, "A equipe precisa de pelo menos uma administradora ativa."],
};

export async function PATCH(request: Request, { params }: Params) {
  const guard = await guardDeskRequest(request, { admin: true });
  if (!guard.ok) return guard.response;
  const { id } = await params;
  const actorId = guard.session.user.id;

  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Ação inválida." }, { status: 400 });
  }

  let auditAction: StaffAuditAction;
  let metadata: Record<string, unknown> | undefined;
  try {
    switch (parsed.data.action) {
      case "deactivate":
        await setStaffActive({ targetId: id, actorId, active: false });
        auditAction = "STAFF_DEACTIVATED";
        break;
      case "reactivate":
        await setStaffActive({ targetId: id, actorId, active: true });
        auditAction = "STAFF_REACTIVATED";
        break;
      case "reset_totp":
        await resetStaffTotp(id);
        auditAction = "STAFF_TOTP_RESET";
        break;
      case "set_role":
        await setStaffRole({ targetId: id, actorId, role: parsed.data.role });
        auditAction = "STAFF_ROLE_CHANGED";
        metadata = { role: parsed.data.role };
        break;
    }
  } catch (err) {
    const known = err instanceof Error ? ERRORS[err.message] : undefined;
    if (known) {
      return NextResponse.json({ error: known[1] }, { status: known[0] });
    }
    throw err;
  }

  await writeStaffAuditLog({
    actorId,
    action: auditAction,
    targetId: id,
    ip: extractClientIp(request),
    metadata,
  });

  const user = (await listStaff()).find((u) => u.id === id) ?? null;
  return NextResponse.json({ user });
}
