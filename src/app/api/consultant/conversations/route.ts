import { NextResponse } from "next/server";
import { requireStaffRole } from "@/lib/auth-helpers";
import { listConsultantConversations } from "@/lib/desk/consultant-inbox";

export async function GET() {
  try {
    await requireStaffRole();
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json(
        { error: "Faça login para continuar." },
        { status: 401 },
      );
    }
    return NextResponse.json({ error: "Acesso negado." }, { status: 403 });
  }

  const data = await listConsultantConversations();
  return NextResponse.json(data);
}
