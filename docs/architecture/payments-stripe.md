# Pagamentos Stripe (padrão)

Cobrança one-shot. Sem assinatura. O provedor ativo é `paymentProvider()` em `src/lib/payments/config.ts`: qualquer valor que não seja `asaas` usa Stripe, inclusive variável ausente.

Asaas permanece para cobranças antigas e para `PAYMENT_PROVIDER=asaas`. Ver [`payments-asaas.md`](./payments-asaas.md).

Os gates de produto não dependem do provedor. `src/lib/payments/access.ts` libera a leitura quando existe `PaymentOrder` `PAID` do SKU. `src/lib/desk/chat-access.ts` conta 7 dias (`CHAT_TRIAL_MS`) a partir de `paidAt` da `ANALYSIS`; `REVIEW` pago segue o acesso ao chat.

## SKUs

| SKU | Preço default | Onde cobra | Libera |
|-----|---------------|------------|--------|
| `ANALYSIS` | R$ 67 (`PAYMENT_PRICE_ANALYSIS_CENTS=6700`) | Paywall em `/analyses/[id]` após foto aprovada | Laudo + 7 dias de chat |
| `REVIEW` | R$ 129 (`PAYMENT_PRICE_REVIEW_CENTS=12900`) | Revisão humana ou chat após a janela | Fila de revisão + continuidade do chat |

`PAYMENTS_ENABLED` diferente de `true` (default do beta) libera os gates. Preços seguem na landing.

`priceCentsForSku` prefere `PAYMENT_PRICE_*_CENTS` e cai para `ASAAS_*_PRICE_CENTS` se a variável nova estiver vazia.

Foto com `qualityBand === "ruim"` ou `faceDetected === false` não entra em checkout (`needs_retake`).

## Fluxo

1. `POST /api/payments` cria ou reaproveita `PaymentOrder` (`provider=stripe`, `billingType=STRIPE_CHECKOUT`, moeda `BRL`).
2. `createStripeCheckoutSession` abre Hosted Checkout: `mode=payment`, `locale=pt-BR`, sem `payment_method_types` (o Dashboard da Stripe escolhe cartão, Pix, Link). Metadata e `client_reference_id` carregam `orderId`, `userId`, `analysisId`, `kind`.
3. Preço: `STRIPE_PRICE_ANALYSIS` / `STRIPE_PRICE_REVIEW` quando preenchidos; senão `price_data` dinâmico em BRL com o valor em centavos.
4. Retorno: sucesso vai para `/analyses/[id]` (ou `/analyze` sem análise) com `payment_status=success`, `order_id` e `session_id={CHECKOUT_SESSION_ID}`. `REVIEW` acrescenta `#consultora`. Cancelamento usa `payment_status=canceled`.
5. Webhook `POST /api/webhooks/stripe` lê o corpo bruto e exige `stripe-signature` conferida com `STRIPE_WEBHOOK_SECRET`. Sem segredo, responde 503.
6. A UI faz polling de 4s em `GET /api/payments/:id?sync=1` enquanto o pedido está `PENDING` ou `AWAITING_PAYMENT` (`PaymentCheckout`).

### Eventos que mudam o pedido

| Evento | Efeito |
|--------|--------|
| `checkout.session.completed` | `PAID` só se `payment_status === "paid"`. `unpaid` (Pix ainda pendente) não libera. |
| `checkout.session.async_payment_succeeded` | `PAID` idempotente |
| `checkout.session.async_payment_failed` | `CANCELLED` se ainda estava pendente |
| `checkout.session.expired` | `EXPIRED` se ainda estava pendente |
| `charge.refunded` | pedido vai para `REFUNDED` (busca por `stripePaymentIntentId` ou `metadata.orderId`). O gate só conta status `PAID`, então a leitura deixa de liberar. |

Reenvio do mesmo evento não cria outro pagamento: `markOrderPaidIdempotent` e os ids únicos `stripeSessionId` / `stripePaymentIntentId`.

Sessão Stripe ainda `open`, com URL e o mesmo `amountCents`, é reutilizada. Sessão expirada ou inválida marca o pedido `EXPIRED` e abre outra. Falha ao criar a sessão marca o pedido novo como `CANCELLED`. Janela de fallback quando a Stripe não manda `expires_at`: 24h (`REUSE_WINDOW_MS`).

`appBaseUrl` usa a origem do request quando é http(s); senão `NEXT_PUBLIC_APP_URL`, `AUTH_URL` ou `NEXTAUTH_URL`.

## Env

```bash
PAYMENTS_ENABLED="true"
PAYMENT_PROVIDER="stripe"          # omitir também seleciona stripe
STRIPE_SECRET_KEY="sk_test_..."    # só no servidor
STRIPE_WEBHOOK_SECRET="whsec_..."
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY="pk_test_..."
PAYMENT_PRICE_ANALYSIS_CENTS="6700"
PAYMENT_PRICE_REVIEW_CENTS="12900"
# STRIPE_PRICE_ANALYSIS="price_..."
# STRIPE_PRICE_REVIEW="price_..."
```

Webhook no Dashboard da Stripe: `https://<host>/api/webhooks/stripe`, eventos da tabela acima. O endpoint não aceita o corpo já parseado em JSON pelo framework — a rota chama `request.text()` de propósito.

## Armadilhas

| Sintoma | Causa |
|---------|--------|
| Laudo não abre depois do Pix | `checkout.session.completed` chegou com `payment_status=unpaid`. A liberação espera `async_payment_succeeded` ou um `sync=1` já com `paid`. |
| 503 no webhook | `STRIPE_WEBHOOK_SECRET` vazio |
| 400 no webhook | Assinatura inválida ou corpo alterado por proxy |
| Checkout sem URL | `STRIPE_SECRET_KEY` ausente (`StripeConfigError`) ou a API não devolveu `session.url` |
| Preço diferente do Asaas antigo | `PAYMENT_PRICE_*_CENTS` ganha de `ASAAS_*` |

## Arquivos

- `src/lib/payments/stripe.ts` — cliente, line items, URLs, assinatura do webhook
- `src/lib/payments/orders.ts` — criar, reutilizar, reconciliar
- `src/lib/payments/config.ts` — flag, provedor, preços
- `src/app/api/webhooks/stripe/route.ts`
- `src/components/payments/PaymentCheckout.tsx`
- `prisma/migrations/20261124234000_stripe_payments/`

## Fora deste fluxo

Assinatura, reembolso self-service na UI, VTO pago. CPF não entra no checkout Stripe (o Asaas ainda exige CPF/CNPJ).
