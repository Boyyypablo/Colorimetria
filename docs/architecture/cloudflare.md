# Deploy Cloudflare (legado)

> **Não usar neste projeto.** O banco online é Supabase e o app das clientes sobe na Vercel (ou, em caminho separado, na VPS Docker). Guia atual: [`supabase.md`](./supabase.md).

O que segue é o registro do que foi provisionado em 2026-11-15 e depois abandonado. Não criar Hyperdrive, Neon nem R2 para o Glowing a partir daqui. O banner antigo deste arquivo dizia para usar Hyperdrive; isso não é o caminho do código atual.

## Por que saiu do ar

- R2 parou no checkout (plano pago).
- O runtime em uso é Node/Next na Vercel (ou o Compose da VPS), com Prisma falando direto com Postgres. `wrangler.jsonc` ainda está na raiz e aponta o binding `HYPERDRIVE` para `08003e727a194db19303e9a6ab6963fd`, com `localConnectionString` em `127.0.0.1:5433` — porta do Docker que `npm run db:up` já não sobe. Nenhum client em `src/` lê esse binding.
- `normalizeRuntimeDatabaseUrl` só reescreve host `*.pooler.supabase.com`. Uma URL de Hyperdrive ou do Neon não ganha `pgbouncer` nem `connection_limit=1` por esse código.

`npm run tunnel` ainda chama `scripts/tunnel.ps1` (cloudflared) para expor o `next dev` local. Isso não hospeda o app na Cloudflare.

## Inventário histórico

Não reconectar o app a estes recursos.

| Recurso | Valor |
|---------|--------|
| Cloudflare account | `a3141ca352baaf12bdc4c24eddbf29af` |
| Neon project | `colometria` / `royal-mountain-27391011` (us-east-1, PG16) |
| Hyperdrive | `colometria-pg` / `08003e727a194db19303e9a6ab6963fd` |
| R2 | não chegou a ser criado |

Na época, migrations e paletas foram aplicadas nesse Neon com `ALLOW_DEMO_SEED=false`. O projeto vivo passou a ser o Supabase `ismrqprvcfgrwhkyriox` (`sa-east-1`).

## O que não fazer

- Não apontar `DATABASE_URL` de produção para o Neon `royal-mountain-27391011`.
- Não configurar o Hyperdrive `colometria-pg` como pool do Prisma.
- Não trocar o `provider` do Prisma para `sqlite` / D1.
- Não rodar `db:seed` de contas demo nesse banco órfão nem no Supabase de produção.
- Não tratar o texto “Create Database → Neon” de `scripts/vercel-build.mjs` como instrução. O script só exige alguma URL de Postgres; use a do Supabase.
