# Glowing Desk

App Next.js separado para consultora e admin. As clientes continuam no app da raiz do repositório. Os dois falam com o **mesmo** Postgres (Supabase) e com a mesma pasta ou Blob de uploads.

`/consultant` no app das clientes responde **404** enquanto `ENABLE_EMBEDDED_CONSULTANT_DESK` não for exatamente `true`. O painel de produção é este diretório.

Não há `prisma/migrations` aqui. O schema é cópia do `prisma/schema.prisma` da raiz. Quem roda `migrate deploy` é o build do app principal (`scripts/vercel-build.mjs`). Subir só o desk contra um banco vazio não cria tabela. O build deste app (`scripts/vercel-build.mjs`) faz `prisma generate` e `next build`.

## Subir em local

```bash
cd glowing-desk
cp .env.example .env.local
npm install
npm run dev    # http://localhost:3001
npm test
```

`DATABASE_URL` igual à do app das clientes (Session pooler, porta 5432). O client reescreve `*.pooler.supabase.com` para `:6543` com `pgbouncer=true` e `connection_limit=1`, do mesmo jeito que `src/lib/db/database-url.ts` na raiz. Migrations não passam por essa reescrita — rode-as no app principal.

`UPLOAD_DIR=../uploads` aponta para as fotos do app das clientes. Em produção o token é o mesmo `BLOB_READ_WRITE_TOKEN`.

## Quem entra

`POST /api/auth/login` aceita só `CONSULTANT` e `ADMIN`. Conta `USER`, senha errada e e-mail inexistente respondem o mesmo 401 (“Credenciais inválidas.”), com um bcrypt dummy para o tempo não entregar se a conta existe.

A requisição tem de ser same-origin (`verifySameOriginRequest`). Cross-site leva 403.

Depois da senha o cookie ainda **não** abre a fila:

| `User.totpEnabledAt` | Estágio da sessão | Próxima página |
|----------------------|-------------------|----------------|
| nulo | `PENDING_2FA_SETUP` | `/2fa/setup` |
| preenchido | `PENDING_2FA_VERIFY` | `/2fa/verify` |

Rotas de fila e revisão exigem estágio `VERIFIED`.

### 2FA

TOTP RFC 6238: SHA-1, 6 dígitos, passo de 30s, janela ±1. O step aceito fica em `User.totpLastStep` e não pode ser reutilizado.

O segredo é gravado em `User.totpSecretEnc` com AES-256-GCM. A chave é `DESK_TOTP_ENCRYPTION_KEY` (64 hex, ou qualquer outra string passada por SHA-256). Sem essa variável, a chave sai de HKDF-SHA256 de `DESK_AUTH_SECRET` (sal e info fixos em `src/lib/security/config.ts`). Rotacionar `DESK_AUTH_SECRET` sem uma `DESK_TOTP_ENCRYPTION_KEY` estável impede de abrir segredos já gravados — a pessoa precisa configurar o 2FA de novo.

O setup devolve **8** códigos de recuperação (`XXXX-XXXX`, alfabeto sem `0/O/1/I`) uma vez. No banco fica só o hash (`StaffTotpBackupCode`). Cada uso marca `usedAt`.

### Sessão e lockout

- Cookie `httpOnly`, `SameSite=Strict`, `path=/`. Nome em production: `__Host-glowing_desk_session` (exige HTTPS). Fora de production: `glowing_desk_session`.
- O valor cru tem 32 bytes. O banco guarda `DeskSession.tokenHash`.
- Teto de 12 horas (`DESK_SESSION_MAX_MS`) e ociosidade de 2 horas (`DESK_SESSION_IDLE_MS`). `revokedAt` invalida na hora.
- `POST /api/auth/logout` encerra a sessão atual. `POST /api/auth/logout-all` revoga as sessões daquela conta.
- Lockout em `StaffAuthLockout`: 5 falhas em 15 minutos, por hashes de e-mail e de IP. Vale para senha e para código TOTP. A resposta 429 pede 15 minutos.

`DESK_AUTH_SECRET` é obrigatório em `NODE_ENV=production` (mínimo 16 caracteres) e **não** cai para `AUTH_SECRET` do site. Em desenvolvimento, a variável ausente usa um valor fixo do código — cookies locais não servem em produção.

Ações de login, lockout, setup e uso de backup entram em `StaffAuditLog` (ator, ação, hash de IP, metadata). O log não guarda senha nem código.

## Superfície

| Caminho | Função |
|---------|--------|
| `/login` | Senha da equipe |
| `/2fa/setup`, `/2fa/verify` | Enrolar e desafiar TOTP |
| `/` | Fila / workspace (3 colunas, dossiê, respostas rápidas) |
| `/reviews/[id]` | Revisão da análise |
| `/api/conversations`, `/api/conversations/[threadId]` | Inbox e thread |
| `/api/reviews` | Aprovação |
| `/api/uploads/[...path]`, `/api/attachments/...` | Arquivo privado |

Cabeçalhos em todas as rotas (`next.config.ts`): HSTS, CSP (`frame-ancestors 'none'`, `connect-src 'self'`), `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex`. `src/app/robots.ts` também nega `/` inteiro.

`PAYMENTS_ENABLED=true` neste app só altera a janela de 7 dias mostrada no dossiê e na fila. A cobrança continua no app das clientes.

## Env mínima

```bash
DATABASE_URL="postgresql://postgres.[REF]:[SENHA]@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=require"
DESK_AUTH_SECRET="..."          # openssl rand -base64 48
# DESK_TOTP_ENCRYPTION_KEY=""   # openssl rand -hex 32 — recomendado antes do primeiro 2FA em produção
UPLOAD_DIR="../uploads"
PAYMENTS_ENABLED="true"
```

## Armadilhas

| Sintoma | Causa |
|---------|--------|
| Desk sobe e quebra em toda query | Banco ainda sem as migrations `20261125010500_desk_security_2fa` (e as anteriores). Migrar pelo app da raiz. |
| `EMAXCONNSESSION` | `DATABASE_URL` apontando para o host direct, ou para a 5432 **sem** ser `*.pooler.supabase.com` — aí não há reescrita para 6543. |
| Login 401 para consultora recém-seedada | Seed de demo não roda contra Supabase salvo `ALLOW_DEMO_SEED=true` e fora de production. Crie a conta staff por um caminho que grave `role` `CONSULTANT` ou `ADMIN`. |
| 2FA antigo inválido depois de trocar o segredo do desk | Chave AES derivada de `DESK_AUTH_SECRET` mudou. Defina `DESK_TOTP_ENCRYPTION_KEY` e mantenha-a. |
| Foto da cliente não abre | `UPLOAD_DIR` ou `BLOB_READ_WRITE_TOKEN` diferente do app que gravou o arquivo. |
| `/consultant` na Vercel do site público | Esperado: 404. Não ligue `ENABLE_EMBEDDED_CONSULTANT_DESK` para “consertar” o desk; use o deploy deste diretório. |
