import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
import {
  normalizeLocale,
  resolveMarketFromRequest,
} from "@/lib/i18n/locale";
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
  sku: z.enum(["ANALYSIS", "CHAT_EXTENSION", "REVIEW"]),
  analysisId: z.string().min(1).optional().nullable(),
  currency: z.enum(["BRL", "USD"]).optional(),
  locale: z.enum(["pt", "en"]).optional(),
  cpfCnpj: z.string().max(18).optional().nullable(),
  billingType: z.enum(["PIX", "CREDIT_CARD", "UNDEFINED"]).optional(),
});

export async function GET(request: Request) {
  const session = await auth();
  const market = resolveMarketFromRequest(request);
  const isEn = market.locale === "en";

  if (!session?.user?.id) {
    return NextResponse.json(
      { error: isEn ? "Sign in to continue." : "Faça login para continuar." },
      { status: 401 },
    );
  }

  const { searchParams } = new URL(request.url);
  const sku = searchParams.get("sku");
  const analysisId = searchParams.get("analysisId");

  if (sku === "ANALYSIS" || sku === "CHAT_EXTENSION" || sku === "REVIEW") {
    const order = await findReusableOrder({
      userId: session.user.id,
      sku,
      analysisId: analysisId || null,
    });
    return NextResponse.json({
      enabled: paymentsEnabled(),
      provider: paymentProvider(),
      currency: market.currency,
      locale: market.locale,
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
      currency: market.currency,
      locale: market.locale,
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
    currency: market.currency,
    locale: market.locale,
    orders: orphans.map(serializePaymentOrder),
  });
}

export async function POST(request: Request) {
  const session = await auth();
  const detectedMarket = resolveMarketFromRequest(request);
  const isEnDefault = detectedMarket.locale === "en";

  if (!session?.user?.id) {
    return NextResponse.json(
      {
        error: isEnDefault
          ? "Sign in to continue."
          : "Faça login para continuar.",
      },
      { status: 401 },
    );
  }

  if (!paymentsEnabled()) {
    return NextResponse.json(
      {
        error: isEnDefault
          ? "Payments are disabled in this environment."
          : "Pagamentos desabilitados neste ambiente.",
      },
      { status: 503 },
    );
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json(
      { error: isEnDefault ? "Invalid JSON." : "JSON inválido." },
      { status: 400 },
    );
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: isEnDefault
          ? "Invalid payment details."
          : "Dados inválidos para iniciar o pagamento.",
      },
      { status: 400 },
    );
  }

  const provider = paymentProvider();
  const { sku, analysisId, billingType } = parsed.data;
  const requestedLocale = normalizeLocale(parsed.data.locale);
  // Moeda é determinada exclusivamente pela localização/país da visitante (desacoplada do idioma PT/EN).
  const currency = detectedMarket.currency;
  const locale = requestedLocale ?? detectedMarket.locale;
  const isEn = locale === "en";

  if (provider === "asaas" && currency !== "BRL") {
    return NextResponse.json(
      {
        error: isEn
          ? "USD checkout is currently unavailable. Please try again shortly."
          : "Checkout em USD indisponível neste provedor.",
      },
      { status: 400 },
    );
  }

  let normalizedCpfCnpj: string | null = null;
  if (provider === "asaas") {
    normalizedCpfCnpj = normalizeCpfCnpj(parsed.data.cpfCnpj || "");
    if (normalizedCpfCnpj.length !== 11 && normalizedCpfCnpj.length !== 14) {
      return NextResponse.json({ error: "CPF/CNPJ inválido." }, { status: 400 });
    }
  }

  if (sku === "ANALYSIS" && analysisId) {
    const analysis = await prisma.analysis.findUnique({
      where: { id: analysisId },
    });
    if (!analysis || analysis.userId !== session.user.id) {
      return NextResponse.json(
        { error: isEn ? "Analysis not found." : "Análise não encontrada." },
        { status: 404 },
      );
    }
    if (photoNeedsRetake(analysis.photoQuality)) {
      return NextResponse.json(
        {
          error: isEn
            ? "This photo needs an adjustment before payment. Upload a new photo for free."
            : "Esta foto precisa de ajuste antes do pagamento. Envie outra foto gratuitamente.",
        },
        { status: 400 },
      );
    }
  }

  if (sku === "CHAT_EXTENSION" || sku === "REVIEW") {
    if (!analysisId) {
      return NextResponse.json(
        {
          error: isEn
            ? "analysisId is required to renew consultant chat."
            : "analysisId obrigatório para renovar o chat com a consultora.",
        },
        { status: 400 },
      );
    }
    const analysis = await prisma.analysis.findUnique({
      where: { id: analysisId },
    });
    if (!analysis || analysis.userId !== session.user.id) {
      return NextResponse.json(
        { error: isEn ? "Analysis not found." : "Análise não encontrada." },
        { status: 404 },
      );
    }
  }

  const user = await prisma.user.findUnique({ where: { id: session.user.id } });
  if (!user) {
    return NextResponse.json(
      { error: isEn ? "User not found." : "Usuário não encontrado." },
      { status: 404 },
    );
  }

  try {
    const order = await createOrReusePaymentOrder({
      userId: user.id,
      userEmail: user.email,
      userName: user.name,
      asaasCustomerId: user.asaasCustomerId,
      sku,
      analysisId: analysisId || null,
      currency,
      locale,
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
          isEn
            ? "We couldn't start the secure checkout."
            : "Não foi possível iniciar o pagamento seguro.",
        ),
      },
      { status },
    );
  }
}
