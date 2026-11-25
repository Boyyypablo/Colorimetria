import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
import { AsaasError, normalizeCpfCnpj } from "@/lib/payments/asaas";
import { photoNeedsRetake } from "@/lib/payments/access";
import {
  appBaseUrl,
  paymentProvider,
  paymentsEnabled,
} from "@/lib/payments/config";
import {
  createOrReusePaymentOrder,
  findReusableOrder,
  serializePaymentOrder,
} from "@/lib/payments/orders";
import { isStripeApiError, StripeConfigError } from "@/lib/payments/stripe";
import { clientSafeErrorMessage } from "@/lib/security/redact";

export const runtime = "nodejs";

const bodySchema = z.object({
  sku: z.enum(["ANALYSIS", "REVIEW"]),
  analysisId: z.string().min(1).optional().nullable(),
  cpfCnpj: z.string().max(18).optional().nullable(),
  billingType: z.enum(["PIX", "CREDIT_CARD", "UNDEFINED"]).optional(),
});

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Faça login para continuar." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const sku = searchParams.get("sku");
  const analysisId = searchParams.get("analysisId");

  if (sku === "ANALYSIS" || sku === "REVIEW") {
    const order = await findReusableOrder({
      userId: session.user.id,
      sku,
      analysisId: analysisId || null,
    });
    return NextResponse.json({
      enabled: paymentsEnabled(),
      provider: paymentProvider(),
      order: order ? serializePaymentOrder(order) : null,
    });
  }

  const all = searchParams.get("all") === "1";
  if (all) {
    const history = await prisma.paymentOrder.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
      take: 30,
    });
    return NextResponse.json({
      enabled: paymentsEnabled(),
      provider: paymentProvider(),
      orders: history.map(serializePaymentOrder),
    });
  }

  const orphans = await prisma.paymentOrder.findMany({
    where: {
      userId: session.user.id,
      sku: "ANALYSIS",
      status: "PAID",
      analysisId: null,
    },
    orderBy: { paidAt: "desc" },
    take: 5,
  });

  return NextResponse.json({
    enabled: paymentsEnabled(),
    provider: paymentProvider(),
    orders: orphans.map(serializePaymentOrder),
  });
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Faça login para continuar." }, { status: 401 });
  }

  if (!paymentsEnabled()) {
    return NextResponse.json(
      { error: "Pagamentos desabilitados neste ambiente." },
      { status: 503 },
    );
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Dados inválidos para iniciar o pagamento." },
      { status: 400 },
    );
  }

  const provider = paymentProvider();
  const { sku, analysisId, billingType } = parsed.data;

  let normalizedCpfCnpj: string | null = null;
  if (provider === "asaas") {
    normalizedCpfCnpj = normalizeCpfCnpj(parsed.data.cpfCnpj || "");
    if (normalizedCpfCnpj.length !== 11 && normalizedCpfCnpj.length !== 14) {
      return NextResponse.json({ error: "CPF/CNPJ inválido." }, { status: 400 });
    }
  }

  if (sku === "ANALYSIS" && analysisId) {
    const analysis = await prisma.analysis.findUnique({ where: { id: analysisId } });
    if (!analysis || analysis.userId !== session.user.id) {
      return NextResponse.json({ error: "Análise não encontrada." }, { status: 404 });
    }
    if (photoNeedsRetake(analysis.photoQuality)) {
      return NextResponse.json(
        {
          error:
            "Esta foto precisa de ajuste antes do pagamento. Envie outra foto gratuitamente.",
        },
        { status: 400 },
      );
    }
  }

  if (sku === "REVIEW") {
    if (!analysisId) {
      return NextResponse.json(
        { error: "analysisId obrigatório para consultoria individual." },
        { status: 400 },
      );
    }
    const analysis = await prisma.analysis.findUnique({ where: { id: analysisId } });
    if (!analysis || analysis.userId !== session.user.id) {
      return NextResponse.json({ error: "Análise não encontrada." }, { status: 404 });
    }
    // Permite contratar Consultoria individual (REVIEW) mesmo quando a análise já está APPROVED
    // (ex.: após encerrar a janela inclusa de 7 dias de acompanhamento).
  }

  const user = await prisma.user.findUnique({ where: { id: session.user.id } });
  if (!user) {
    return NextResponse.json({ error: "Usuário não encontrado." }, { status: 404 });
  }

  try {
    const order = await createOrReusePaymentOrder({
      userId: user.id,
      userEmail: user.email,
      userName: user.name,
      asaasCustomerId: user.asaasCustomerId,
      sku,
      analysisId: analysisId || null,
      cpfCnpj: normalizedCpfCnpj,
      billingType: billingType || "PIX",
      baseUrl: appBaseUrl(request.url),
    });
    const serialized = serializePaymentOrder(order);
    return NextResponse.json({
      order: serialized,
      url: serialized.checkoutUrl,
    });
  } catch (err) {
    let status = 500;
    if (err instanceof StripeConfigError) {
      status = 503;
    } else if (isStripeApiError(err)) {
      status =
        err.statusCode && err.statusCode >= 400 && err.statusCode < 500
          ? err.statusCode
          : 502;
    } else if (err instanceof AsaasError) {
      status = err.status >= 400 && err.status < 500 ? err.status : 502;
    }
    return NextResponse.json(
      {
        error: clientSafeErrorMessage(
          err,
          "Não foi possível iniciar o pagamento seguro.",
        ),
      },
      { status },
    );
  }
}
