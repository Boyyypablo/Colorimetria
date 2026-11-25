import { NextResponse } from "next/server";
import { getDeskSession } from "@/lib/security/session";
import { readUpload } from "@/lib/storage/local";
import {
  assertRelativeUploadPath,
  contentTypeForExtension,
} from "@/lib/storage/paths";

export const runtime = "nodejs";

type Params = { params: Promise<{ path: string[] }> };

export async function GET(_request: Request, { params }: Params) {
  const session = await getDeskSession({ requireVerified: true });
  if (!session) {
    return NextResponse.json({ error: "Não autenticada." }, { status: 401 });
  }

  const { path: segments } = await params;
  const relative = segments.join("/");

  try {
    const { filename } = assertRelativeUploadPath(relative);
    const ext = filename.split(".").pop() || "jpg";
    const buffer = await readUpload(relative);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": contentTypeForExtension(ext),
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Arquivo não encontrado." },
      { status: 404 },
    );
  }
}
