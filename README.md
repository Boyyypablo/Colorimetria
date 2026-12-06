# Glowing

Produto web de **colorimetria pessoal** (*Colorimetria & Estética*): análise sazonal CIELAB → 12 estações, recomendações e looks, com fluxo híbrido self-service + consultora.

## Stack

- Next.js (App Router) + TypeScript + Tailwind
- **PostgreSQL** no **Supabase free** `sa-east-1` + Prisma (só servidor; Docker local descontinuado)
- Auth.js (email/senha) — **sem** Supabase Auth no browser
- Storage local privado em `uploads/` (API autenticada)
- Análise pelo sistema + atendimento humano no painel isolado `glowing-desk/` (2FA)
- Pagamentos: **Stripe** Hosted Checkout (Essencial R$ 147 de R$ 197 com 7 dias de chat · Premium R$ 397 · +7 dias de chat R$ 49) — [`docs/architecture/payments-stripe.md`](docs/architecture/payments-stripe.md)
- Chat com a consultora **100% humano** (sem resposta automática de IA)
- Looks de roupa: catálogo próprio na análise. VTO cloud estacionado sem crédito.

## Subir o ambiente

```bash
# 1) .env com DATABASE_URL do Supabase (veja docs/architecture/supabase.md)
cp .env.example .env

# 2) Dependências
npm install

# 3) Migrations
npm run db:deploy

# 4) App (clientes em :3000) — painel da consultora: cd glowing-desk && npm run dev (:3001)
npm run dev
```

Abra http://localhost:3000

### Contas demo (seed local)

Só existem no Postgres de **localhost**. O seed **não** cria admin/consultora se `NODE_ENV=production` ou se `DATABASE_URL` não for loopback. Nunca rode `db:seed` contra o banco de produção (nem via `ssh -L`).

| Email | Senha | Papel |
|-------|-------|-------|
| `usuaria@colometria.app` | `teste123@@` | Usuária |
| `consultora@colometria.app` | `teste123@@` | Consultora |
| `admin@colometria.app` | `teste123@@` | Admin |

## Variáveis

Copie `.env.example` → `.env`. Principal: `DATABASE_URL` (Supabase). Pagamentos: `PAYMENTS_ENABLED` + chaves `STRIPE_*`.

## Testes externos via túnel (sem VPS)

Com o app local, exponha só a porta 3000:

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

1. Cole a `DATABASE_URL` do dashboard em `.env.production` (veja `docs/architecture/supabase.md`)
3. **Nunca** exponha chave `anon` / `service_role` no front

## Deploy em VPS (Docker)

Stack completa no servidor: app Next.js + Postgres **só na rede interna** (porta do banco não fica pública).

```bash
# Na VPS (Ubuntu/Debian com Docker + Compose)
git clone https://github.com/Boyyypablo/Colometria.git
cd Colometria
cp .env.production.example .env.production
# Edite AUTH_URL, AUTH_SECRET, POSTGRES_PASSWORD, HF_TOKEN

chmod +x scripts/vps-up.sh
./scripts/vps-up.sh
```

- App: `http://SEU_IP:3000` (ou domínio atrás de Caddy/Nginx + HTTPS)
- Crie a conta pela UI de registro. **Não** use o seed de usuários demo na VPS.
- Firewall: liberar só `22` e `3000` (ou `80/443` se usar proxy)

## Testes

```bash
npm test
```

## Estrutura do repositório

| Pasta | Função |
|-------|--------|
| `src/` | App Next.js (UI, API, libs) |
| `prisma/` | Schema e migrations |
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

### Consultora online (Vercel)

Ollama só existe no PC. No ar, o **plano da consultora é montado pelos cards e pela rubrica** — sem token, sem Gemini. A estação continua vindo das regras CIELAB.

No painel da Vercel (opcional; o código já cai nisso se `CONSULTANT_AI=ollama`):

- `CONSULTANT_AI` = `cards`

O resultado mostra o mesmo bloco “Plano personalizado”, alinhado à intenção e à cartela medida. LLM local (Qwen) permanece só em desenvolvimento.

