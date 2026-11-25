import { NextResponse } from "next/server";
import { requireAdminRole } from "@/lib/auth-helpers";
import { computeMlMetrics } from "@/lib/ml/metrics";

export async function GET() {
  try {
    await requireAdminRole();
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json(
        { error: "Faça login para continuar." },
        { status: 401 },
      );
    }
    return NextResponse.json({ error: "Acesso negado." }, { status: 403 });
  }

  const metrics = await computeMlMetrics();
  return NextResponse.json({ metrics });
}
