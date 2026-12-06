# Pagamentos — Stripe Hosted Checkout

Cobrança one-shot no Glowing, sem assinatura. **Provedor único: Stripe.** O Asaas foi removido por completo (código, env e colunas do banco — migration `20261205120000_remove_asaas`).

## SKUs

| SKU | Preço default | Gate | Libera |
|-----|---------------|------|--------|
| `ANALYSIS` (Essencial) | **R$ 147** de lançamento, mostrado como "de R$ 197" (`PAYMENT_PRICE_ANALYSIS_CENTS_BRL`, âncora `PAYMENT_PRICE_ANALYSIS_LIST_CENTS_BRL`) | Paywall no resultado (`/analyses/[id]`) após foto aprovada | Laudo completo + **7 dias de chat** com a consultora (resposta em até 12h). |
| `PREMIUM` | **R$ 397** (`PAYMENT_PRICE_PREMIUM_CENTS_BRL`) | Mesmo paywall (escolha de plano) ou upgrade no card do chat | Tudo do Essencial + **videochamada de 30 min** (combinada pelo chat) + **30 dias de chat** + garantia de reanálise. Quem já pagou o Essencial da análise paga **só a diferença** (`premiumUpgradeAmountCents`). |
| `CHAT_EXTENSION` | **R$ 49** (`PAYMENT_PRICE_CHAT_EXTENSION_CENTS_BRL`) | Card de chat no resultado, depois da análise paga | Soma **+7 dias** ao chat. Pode ser comprado quantas vezes a cliente quiser. |
| `REVIEW` | — | Legado (não é vendido; `POST /api/payments` recusa) | Pedidos antigos `PAID` mantêm o chat aberto sem expiração. |

Fim do preço de lançamento: definir `PAYMENT_PRICE_ANALYSIS_CENTS_BRL=19700`; o "de R$ 197" some sozinho quando o preço cobrado alcança a âncora. Os nomes antigos sem sufixo (`PAYMENT_PRICE_ANALYSIS_CENTS`, `PAYMENT_PRICE_REVIEW_CENTS`, `STRIPE_PRICE_REVIEW*`) são ignorados: fixavam a oferta antiga.

USD: convertido do BRL pela cotação ao vivo (cache 6h, fallback `BRL_TO_USD_RATE`) ou por override `PAYMENT_PRICE_*_CENTS_USD`. A moeda vem do **país** da visitante (BR → BRL; outro país → USD) e nunca do idioma PT/EN.

Feature flag: `PAYMENTS_ENABLED=true`. Com `false` (dev/beta), os gates liberam tudo, inclusive o chat.

## Janela do chat

Constantes em `src/lib/desk/chat-plans.ts` (7 dias Essencial/extensão, 30 dias Premium, resposta em 12h). Regra em `src/lib/desk/chat-access.ts` (`computeChatWindowExpiresAt`):

```
para cada pedido PAID da análise com dias de chat, em ordem de paidAt:
  expiresAt = max(expiresAtAnterior, paidAt) + chatDays
```

- Os dias valem o que foi gravado no pedido na compra (`PaymentOrder.chatDays`). Pedidos antigos (`chatDays` nulo) seguem a regra da época: `ANALYSIS` sem chat, `CHAT_EXTENSION` com 72h.
- Comprar antes de acabar **soma** os dias ao prazo atual. Comprar depois que acabou abre uma janela nova a partir do pagamento.
- Estados: `analysis_unpaid` (cartela ainda não paga), `chat_unpaid` (cartela paga, chat não), `trial` (janela ativa), `expired`, `paid` (legado `REVIEW`), `payments_off`.
- Aviso de urgência nas últimas 12h (`chat-window.ts`). A mesma regra está duplicada no `glowing-desk/` (chip da fila/dossiê). **Altere os dois juntos.**
- O chat é **100% humano**: a mensagem da cliente entra na fila do `glowing-desk` e só a consultora responde. Não há resposta automática de IA.

## Regras de produto (paywall no resultado)

1. **Upload gratuito (`/analyze`)**: a cliente envia foto, intenção, áreas e contexto sem pagar antes.
2. **Troca gratuita de foto ruim**: com `qualityBand === "ruim"` ou `faceDetected === false`, `/analyses/[id]` não cobra e oferece outra foto. `POST /api/payments` recusa `ANALYSIS` nesses casos.
3. **Travado no servidor até pagar**: com foto aprovada e `PAYMENTS_ENABLED=true`, `/analyses/[id]`, `GET /api/analyses/[id]`, `POST /api/analyses` e `/dashboard` retêm a leitura (estação, eixos, paleta) e mostram só a foto validada + checkout.
4. **Histórico e CDC**: `/conta` mostra *Meus pagamentos* (status, retomada de checkout aberto via `invoiceUrl`). O checkout informa o direito de arrependimento de 7 dias da compra (CDC art. 49). Esse prazo é **legal** e não tem relação com a janela do chat.

## Fluxo

1. `POST /api/payments` `{ sku, analysisId }` cria a `PaymentOrder` (`provider="stripe"`, `billingType="STRIPE_CHECKOUT"`) e a Checkout Session. Devolve `url` para redirecionar. Reaproveita sessão aberta válida e `ANALYSIS` já paga ou órfã. `CHAT_EXTENSION` nunca reaproveita pedido pago (cada compra soma 7 dias). Sessão aberta com valor diferente do atual (preço mudou ou virou upgrade) é expirada e recriada.
2. A cliente paga no Stripe Hosted Checkout (cartão, Pix ou Link em BRL; cartão ou Link em USD; métodos controlados no Dashboard).
3. O webhook `POST /api/webhooks/stripe` (assinatura `STRIPE_WEBHOOK_SECRET`) trata `checkout.session.completed`, `async_payment_succeeded`, `async_payment_failed`, `expired` e `charge.refunded`. É idempotente e só marca `PAID` com `payment_status === "paid"` (Pix pendente não libera).
4. Desbloqueio imediato: polling de 4s em `GET /api/payments/:id?sync=1` (relê a sessão na Stripe) + `router.refresh()`.

## Env

```bash
PAYMENTS_ENABLED="true"
STRIPE_SECRET_KEY="sk_..."                    # nunca no client
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY="pk_..."
STRIPE_WEBHOOK_SECRET="whsec_..."             # endpoint https://<host>/api/webhooks/stripe
# Opcionais (defaults no código): PAYMENT_PRICE_{ANALYSIS,PREMIUM,CHAT_EXTENSION}_CENTS_BRL, PAYMENT_PRICE_ANALYSIS_LIST_CENTS_BRL
BRL_TO_USD_RATE="0.175"                       # fallback da cotação
# Opcional: STRIPE_PRICE_{ANALYSIS,PREMIUM,CHAT_EXTENSION}_{BRL,USD}="price_..." (upgrade Premium sempre usa price_data)
```

## Riscos mitigados

| Risco | Mitigação |
|-------|-----------|
| Foto ruim cobrada | Troca gratuita antes do checkout + validação em `POST /api/payments` |
| Vazamento da cartela no HTML/API | Retenção server-side nas rotas/páginas listadas acima |
| Webhook atrasado | Polling 4s + `?sync=1` consultando a Stripe |
| Webhook forjado | Verificação de assinatura; status vem da sessão Stripe, não do corpo |
| Pix assíncrono | Só `async_payment_succeeded` ou `payment_status="paid"` libera |
| Abandono de checkout | `/conta` lista pendentes com "Retomar pagamento" |
| Vazamento de chave | Secrets só em env; `redactSecrets` mascara `stripe_secret_key` / `whsec` |

## Arquivos principais

- `src/lib/payments/config.ts`: flag, preços, moeda
- `src/lib/payments/fx.ts`: cotação BRL→USD
- `src/lib/payments/stripe.ts`: Checkout Session
- `src/lib/payments/orders.ts`: create/reuse/sync/webhook apply
- `src/lib/payments/access.ts`: `unlocked` | `needs_retake` | `payment_required`
- `src/lib/desk/chat-plans.ts` + `chat-access.ts` + `chat-window.ts`: planos e janela do chat (espelhados em `glowing-desk/`; o painel mostra o selo Premium)
- `src/app/api/payments/**`, `src/app/api/webhooks/stripe/route.ts`
- `src/components/payments/PaymentCheckout.tsx`, `PaymentHistorySection.tsx`, `UnlockCheckoutButton.tsx`
- `src/components/analysis/AnalysisLockedGate.tsx`, `ConsultantCareCard.tsx`

## Fora do escopo

Assinatura, carteira de créditos, reembolso self-service na UI.
