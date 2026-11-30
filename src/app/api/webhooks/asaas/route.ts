import { NextResponse } from "next/server";
import { asaasWebhookToken } from "@/lib/payments/config";
import { confirmAsaasPaymentFromProvider } from "@/lib/payments/orders";
import { secretsEqual } from "@/lib/security/secrets-equal";

export const runtime = "nodejs";

/**
 * Webhook Asaas — mesmo ASAAS_WEBHOOK_TOKEN só no header `asaas-access-token`.
 * O status e o valor vêm da API do Asaas, não do corpo deste POST.
 */
export async function POST(request: Request) {
  const expected = asaasWebhookToken();
  if (!expected) {
    return NextResponse.json({ error: "Webhook não configurado." }, { status: 503 });
  }

  const headerToken =
    request.headers.get("asaas-access-token") ||
    request.headers.get("Asaas-Access-Token") ||
    "";
  if (!secretsEqual(headerToken, expected)) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  let body: {
    event?: string;
    payment?: { id?: string };
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const event = (body.event || "").toUpperCase();
  if (event && !event.includes("PAYMENT_")) {
    return NextResponse.json({ ok: true, ignored: true });
  }

  const paymentId = body.payment?.id?.trim();
  if (!paymentId) {
    return NextResponse.json({ ok: true, ignored: true });
  }

  try {
    const result = await confirmAsaasPaymentFromProvider(paymentId);
    if (result === "missing") {
      return NextResponse.json({ ok: true, missing: true });
    }
    if (result === "mismatch") {
      console.error("[webhooks/asaas] pagamento não confere com o pedido");
      return NextResponse.json({ ok: true, mismatch: true });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error(
      "[webhooks/asaas]",
      err instanceof Error ? err.message : "unknown",
    );
    return NextResponse.json(
      { error: "Não foi possível confirmar o pagamento." },
      { status: 502 },
    );
  }
}
