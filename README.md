# Glowing

Produto web de **colorimetria pessoal** (*Colorimetria & Estética*): análise sazonal CIELAB → 12 estações, recomendações e looks, com fluxo híbrido self-service + consultora.

## Stack

- Next.js (App Router) + TypeScript + Tailwind
- **PostgreSQL no Supabase** (`sa-east-1`) + Prisma. `npm run db:up` está descontinuado e encerra com erro.
- Auth.js (email/senha) no app das clientes, com código de 6 dígitos no cadastro. **Sem** Supabase Auth no browser.
- Painel da equipe no app separado `glowing-desk/` (porta 3001, 2FA obrigatório). `/consultant` no app principal responde 404 salvo `ENABLE_EMBEDDED_CONSULTANT_DESK=true`.
- Storage local privado em `uploads/` (API autenticada)
- Pagamento padrão: Stripe Hosted Checkout. Asaas só com `PAYMENT_PROVIDER=asaas`.
- Análise pelo sistema + validação humana no desk. VTO cloud estacionado sem crédito.

## Subir o ambiente

O Postgres local via Docker não sobe mais: `npm run db:up` imprime o aviso e sai com código 1. Desenvolvimento usa a `DATABASE_URL` do Supabase (veja [`docs/architecture/supabase.md`](docs/architecture/supabase.md)).

```bash
cp .env.example .env
# Cole a URI do Session Pooler (porta 5432) em DATABASE_URL

npm install
npx prisma migrate dev
npm run db:seed   # paletas; contas demo só no caso abaixo
npm run dev
```

Abra http://localhost:3000.

Painel da consultora (mesmo banco, outra origem):

```bash
cd glowing-desk
cp .env.example .env.local
# DATABASE_URL igual à do app; DESK_AUTH_SECRET exclusivo
npm install
npm run dev   # http://localhost:3001
```

Guia: [`glowing-desk/README.md`](glowing-desk/README.md).

### Contas demo (seed)

O seed **não** cria admin/consultora quando `NODE_ENV=production` ou `ALLOW_DEMO_SEED=false`. Fora isso, só cria se o host de `DATABASE_URL` for loopback (`localhost`, `127.0.0.1`, `::1`) **ou** se `ALLOW_DEMO_SEED=true`. Não use esse opt-in no projeto Supabase de produção.

| Email | Senha | Papel |
|-------|-------|-------|
| `usuaria@colometria.app` | `teste123@@` | Usuária |
| `consultora@colometria.app` | `teste123@@` | Consultora |
| `admin@colometria.app` | `teste123@@` | Admin |

## Variáveis

Copie `.env.example` → `.env`. O runtime reescreve host `*.pooler.supabase.com:5432` para o Transaction Pooler (`:6543`, `pgbouncer=true`, `connection_limit=1`). Migrations continuam na URL crua (ou em `DIRECT_URL`).

Cadastro: `RESEND_API_KEY` ou SMTP. Sem provedor e com `NODE_ENV` diferente de `production`, o código sai no log do servidor como `[DEV EMAIL OTP]` — a API não devolve o código no JSON. Detalhe: [`docs/architecture/email-verification.md`](docs/architecture/email-verification.md).

Pagamentos: [`docs/architecture/payments-stripe.md`](docs/architecture/payments-stripe.md).

## Testes externos via túnel (sem VPS)

Com `DATABASE_URL` do Supabase já no `.env`, exponha só a porta 3000:

```bash
npm run dev
# em outro terminal:
npm run tunnel
```

Copie a URL `https://….trycloudflare.com` e envie aos testadores.  
Opcional: coloque essa URL em `AUTH_URL` no `.env` e reinicie o `npm run dev`.

Requisito: [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-apps/install-and-setup/installation/) (`winget install Cloudflare.cloudflared`).

## Supabase (produção free)

Projeto `colometria` já criado (São Paulo). Schema + 12 paletas + lockdown da Data API.

1. Cole a URI do **Session Pooler** (porta 5432, host `*.pooler.supabase.com`) em `DATABASE_URL` na Vercel e no `.env` local.
2. Se essa variável já estiver na porta **6543**, defina `DIRECT_URL` na 5432. O build (`scripts/vercel-build.mjs`) migra com `DIRECT_URL` ou, na falta dela, com a `DATABASE_URL` crua — transaction pooler quebra `migrate deploy`.
3. **Nunca** exponha chave `anon` / `service_role` no front.

O banner de erro do build ainda cita “Create Database → Neon”. Qualquer `DATABASE_URL` (Supabase inclusive) satisfaz a checagem. Não provisione Neon/Hyperdrive; ver [`docs/architecture/cloudflare.md`](docs/architecture/cloudflare.md).

## Deploy em VPS (Docker)

Caminho alternativo, **sem** Supabase: `docker-compose.prod.yml` sobe um Postgres interno e **fixa** `DATABASE_URL` para `postgres:5432`. Uma connection string de Supabase no `.env.production` não é usada pelo serviço `app`.

```bash
git clone https://github.com/Boyyypablo/Colorimetria.git
cd Colorimetria
cp .env.production.example .env.production
# Edite AUTH_URL, AUTH_SECRET, POSTGRES_PASSWORD, HF_TOKEN

chmod +x scripts/vps-up.sh
./scripts/vps-up.sh
```

- App: `http://SEU_IP:3000` (ou domínio atrás de Caddy/Nginx + HTTPS)
- Crie a conta pela UI de registro. **Não** use o seed de usuários demo na VPS.
- Firewall: liberar só `22` e `3000` (ou `80/443` se usar proxy)
- Esse compose não sobe o `glowing-desk/`. O painel da equipe é um app Next separado.

## Testes

```bash
npm test
```

## Estrutura do repositório

| Pasta | Função |
|-------|--------|
| `src/` | App Next.js das clientes (UI, API, libs) |
| `glowing-desk/` | Painel da consultora (Next separado, mesmo schema Prisma, sem pasta de migrations) |
| `prisma/` | Schema e migrations do app principal — é este deploy que aplica o banco |
| `data/` | Dados de domínio versionados (ex.: paletas) |
| `docs/` | Arquitetura do produto + QA |
| `scripts/` | Utilitários (build Vercel, ML export, VPS) |
| `aprendizado/` | **Única pasta de estudo/referência** (material + designs Figma) |
| `uploads/` | Imagens privadas (local, gitignored) |
| `artifacts/` | Exports ML (gitignored) |

## LGPD

Cadastro exige consentimento LGPD; upload exige consentimento biométrico. Imagens não vão para pasta pública.

## Colorimetria / IA

Plano vivo (face detect pluggable + modelo treinável): [`docs/architecture/colorimetry-ml.md`](docs/architecture/colorimetry-ml.md).

```bash
# .env
FACE_DETECTOR=blazeface   # heuristic só se quiser forçar o paraquedas
COLOR_PREDICTOR=rules     # trocar para tabular-v1 após treino
```

### Consultora

Atendimento da equipe fica no `glowing-desk/` (login próprio, 2FA, sessão revogável). O app das clientes esconde `/consultant` e `/api/consultant/*` com 404 enquanto `ENABLE_EMBEDDED_CONSULTANT_DESK` não for exatamente `true` (`src/middleware.ts`).

`callbackUrl` pós-login só aceita caminho relativo interno. `//`, outro host, `/login` e `/register` caem em `/dashboard` (`src/lib/auth/callback-url.ts`).

`resolveConsultantAiProvider` (`src/lib/ai/consultant-provider.ts`): valor vazio ou `cards` monta o plano pela rubrica; `ollama` só vale quando `VERCEL` não está definido (senão cai em `cards`); `none` omite o bloco; `gemini` exige a variável e uma chave. A estação continua nas regras CIELAB.

