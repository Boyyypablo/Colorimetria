import { NextResponse } from "next/server";
import { listConsultantConversations } from "@/lib/desk/consultant-inbox";
import { getDeskSession } from "@/lib/security/session";

export const runtime = "nodejs";

export async function GET() {
  const session = await getDeskSession({ requireVerified: true });
  if (!session) {
    return NextResponse.json(
      { error: "Faça login com 2FA para continuar." },
      { status: 401 },
    );
  }

  const data = await listConsultantConversations();
  return NextResponse.json(data);
}
