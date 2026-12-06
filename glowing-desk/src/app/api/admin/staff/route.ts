import { NextResponse } from "next/server";
import { z } from "zod";
import { createStaff, listStaff } from "@/lib/desk/staff-admin";
import { guardDeskRequest } from "@/lib/security/api-guard";
import { writeStaffAuditLog } from "@/lib/security/audit";
import { extractClientIp } from "@/lib/security/csrf";

export const runtime = "nodejs";

const createSchema = z.object({
  email: z.string().trim().email().max(160),
  name: z.string().trim().min(2).max(80),
  role: z.enum(["CONSULTANT", "ADMIN"]).default("CONSULTANT"),
});

export async function GET(request: Request) {
  const guard = await guardDeskRequest(request, { admin: true });
  if (!guard.ok) return guard.response;
  return NextResponse.json({ staff: await listStaff() });
}

export async function POST(request: Request) {
  const guard = await guardDeskRequest(request, { admin: true });
  if (!guard.ok) return guard.response;

  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Informe nome e e-mail válidos." },
      { status: 400 },
    );
  }

  try {
    const { user, temporaryPassword } = await createStaff(parsed.data);
    await writeStaffAuditLog({
      actorId: guard.session.user.id,
      action: "STAFF_CREATED",
      targetId: user.id,
      ip: extractClientIp(request),
      metadata: { role: user.role },
    });
    // Senha temporária volta só nesta resposta (não é salva em texto em lugar nenhum).
    return NextResponse.json(
      { user, temporaryPassword },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    if (err instanceof Error && err.message === "EMAIL_IN_USE") {
      return NextResponse.json(
        { error: "Este e-mail já tem uma conta. Use outro e-mail para a equipe." },
        { status: 409 },
      );
    }
    throw err;
  }
}
