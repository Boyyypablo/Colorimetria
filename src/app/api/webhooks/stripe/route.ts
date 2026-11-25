import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { stripeWebhookSecret } from "@/lib/payments/config";
import {
  applyStripeChargeRefunded,
  applyStripeCheckoutSession,
} from "@/lib/payments/orders";
import {
  constructStripeWebhookEvent,
  StripeConfigError,
} from "@/lib/payments/stripe";

export const runtime = "nodejs";

/**
 * Webhook oficial da Stripe.
 * Requer corpo bruto (`request.text()`) e cabeçalho `stripe-signature` validado
 * com `STRIPE_WEBHOOK_SECRET`.
 *
 * Eventos tratados de forma estritamente idempotente:
 * - checkout.session.completed (libera acesso somente se payment_status === "paid")
 * - checkout.session.async_payment_succeeded
 * - checkout.session.async_payment_failed
 * - checkout.session.expired
 * - charge.refunded
 */
export async function POST(request: Request) {
  if (!stripeWebhookSecret()) {
    return NextResponse.json(
      { error: "Webhook Stripe não configurado." },
      { status: 503 },
    );
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json(
      { error: "Cabeçalho stripe-signature ausente." },
      { status: 400 },
    );
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return NextResponse.json(
      { error: "Não foi possível ler o corpo da requisição." },
      { status: 400 },
    );
  }

  let event: Stripe.Event;
  try {
    event = constructStripeWebhookEvent(rawBody, signature);
  } catch (err) {
    if (err instanceof StripeConfigError) {
      return NextResponse.json(
        { error: "Webhook Stripe não configurado." },
        { status: 503 },
      );
    }
    return NextResponse.json(
      { error: "Assinatura do webhook inválida." },
      { status: 400 },
    );
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        const order = await applyStripeCheckoutSession(session, "completed");
        return NextResponse.json({
          ok: true,
          event: event.type,
          missing: !order,
          status: order?.status ?? null,
        });
      }
      case "checkout.session.async_payment_succeeded": {
        const session = event.data.object as Stripe.Checkout.Session;
        const order = await applyStripeCheckoutSession(
          session,
          "async_payment_succeeded",
        );
        return NextResponse.json({
          ok: true,
          event: event.type,
          missing: !order,
          status: order?.status ?? null,
        });
      }
      case "checkout.session.async_payment_failed": {
        const session = event.data.object as Stripe.Checkout.Session;
        const order = await applyStripeCheckoutSession(
          session,
          "async_payment_failed",
        );
        return NextResponse.json({
          ok: true,
          event: event.type,
          missing: !order,
          status: order?.status ?? null,
        });
      }
      case "checkout.session.expired": {
        const session = event.data.object as Stripe.Checkout.Session;
        const order = await applyStripeCheckoutSession(session, "expired");
        return NextResponse.json({
          ok: true,
          event: event.type,
          missing: !order,
          status: order?.status ?? null,
        });
      }
      case "charge.refunded": {
        const charge = event.data.object as Stripe.Charge;
        const order = await applyStripeChargeRefunded(charge);
        return NextResponse.json({
          ok: true,
          event: event.type,
          missing: !order,
          status: order?.status ?? null,
        });
      }
      default:
        return NextResponse.json({ ok: true, ignored: true, event: event.type });
    }
  } catch (err) {
    console.error(
      "[webhooks/stripe]",
      event.type,
      err instanceof Error ? err.message : "unknown",
    );
    return NextResponse.json(
      { error: "Erro ao processar evento do webhook." },
      { status: 500 },
    );
  }
}
