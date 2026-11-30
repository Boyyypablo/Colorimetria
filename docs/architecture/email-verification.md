# Verificação de e-mail no cadastro

`/register` pede um código de 6 dígitos antes de criar a conta. Login de quem já tem senha não passa por este fluxo. Não usa Supabase Auth.

## Contrato

1. `POST /api/auth/register/request-code` com `{ email, name? }`.
2. `POST /api/auth/register` com nome, e-mail, senha (8–128), `verificationCode` de 6 dígitos e `lgpdConsent: true`. Cidade, UF, nascimento, bio e avatar são opcionais.
3. A conta e o consumo do código acontecem na mesma transação. O código só é marcado `consumedAt` se o usuário for criado.

E-mail já cadastrado responde **409** nos dois passos (“Faça login.”). Isso distingue conta existente de e-mail novo.

## Limites (`src/lib/auth/email-verification.ts`)

| Regra | Valor |
|-------|--------|
| Validade | 10 minutos |
| Intervalo entre envios do mesmo e-mail | 60 segundos (429 + `Retry-After`) |
| Envios por e-mail na última hora | 5 (429, `Retry-After` 600) |
| Tentativas erradas do código ativo | 5; a quinta consome o código |
| Pedidos por IP | 10 a cada 15 minutos, chaves `register-otp:` e `register:` |

Um envio novo marca os códigos anteriores não consumidos daquele e-mail como consumidos antes de gravar o próximo. Se o provedor falha, a linha recém-criada é apagada para não prender o cooldown de 60s.

O código em claro não vai para o banco. O hash é HMAC-SHA256 de `e-mail-normalizado:código`, com pepper `AUTH_SECRET`, senão `NEXTAUTH_SECRET`, senão um pepper fixo só de desenvolvimento. Trocar `AUTH_SECRET` invalida códigos ainda não usados. O IP, quando existe, entra como HMAC truncado (`ipHash`), não como endereço cru.

## E-mail

`src/lib/email/mailer.ts` escolhe o primeiro provedor configurado:

1. `RESEND_API_KEY` — `POST https://api.resend.com/emails`. Remetente: `EMAIL_FROM` ou `Glowing <onboarding@resend.dev>`.
2. SMTP se `SMTP_HOST`, `SMTP_USER` e `SMTP_PASS` existem. Porta default 587; `465` liga `secure`. Remetente: `EMAIL_FROM` ou o usuário SMTP.
3. Fora de `production`, sem provedor: loga `[DEV EMAIL OTP] para=… codigo=… expira=10min` e a resposta JSON traz `devPreview: true`. O código **não** vem no JSON.
4. Em `production` sem Resend nem SMTP completo: 503 e o código é descartado. Cadastro não completa.

Assunto fixo: “Seu código de verificação — Glowing”. O HTML escapa nome e código.

## Env

```bash
AUTH_SECRET="..."          # também é o pepper do HMAC
# RESEND_API_KEY="re_..."
# EMAIL_FROM="Glowing <no-reply@seudominio.com.br>"
# SMTP_HOST="smtp.seudominio.com.br"
# SMTP_PORT="587"
# SMTP_USER=""
# SMTP_PASS=""
```

## Armadilhas

| Sintoma | Causa |
|---------|--------|
| UI diz que enviou, caixa vazia, sem log | Falta provedor em `production`, ou Resend/SMTP respondeu erro (502) |
| Log mostra o código e o e-mail não chega | Caminho `dev` — esperado sem `RESEND_API_KEY`/SMTP quando `NODE_ENV !== "production"` |
| “Aguarde Ns” logo após um erro de envio | Não deve ocorrer: falha de envio apaga o código. Se aparecer, o envio anterior chegou a ser aceito |
| Código do log recusado depois de trocar `AUTH_SECRET` | Pepper do HMAC mudou |
| 400 “Data de nascimento inválida” | `birthDate` preenchida e rejeitada por `parseBirthDateInput` antes da checagem do código |

Schema: `EmailVerificationCode` (`prisma/migrations/20261125005500_email_verification_codes`). `User.emailVerifiedAt` existe no modelo; o gate do cadastro é o código consumido na transação, não um link mágico.
