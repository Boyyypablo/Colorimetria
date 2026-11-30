# Supabase (banco online — free)

Projeto **colometria** provisionado via MCP (custo **US$ 0**/mês).

| Campo | Valor |
|-------|--------|
| Project ref | `ismrqprvcfgrwhkyriox` |
| Região | `sa-east-1` (São Paulo) |
| Dashboard | https://supabase.com/dashboard/project/ismrqprvcfgrwhkyriox |
| Host DB | `db.ismrqprvcfgrwhkyriox.supabase.co` |

Schema Prisma aplicado + 12 paletas. **Sem usuários demo** em produção.

## Modelo de acesso (máxima proteção)

Este app **não** usa Supabase Auth / client JS no browser.

1. **Só o servidor Next** fala com o Postgres (Prisma + `DATABASE_URL`).
2. **Data API / PostgREST fechada** para as tabelas da app:
   - `REVOKE` de `anon`, `authenticated` e `PUBLIC`
   - **RLS ligado** em todas as 12 tabelas
   - **Nenhuma policy** para `anon`/`authenticated` → zero linhas via API REST mesmo com a chave `anon`
3. **Nunca** coloque `NEXT_PUBLIC_SUPABASE_URL`, `anon` key ou `service_role` no front.
4. Fotos continuam em disco/`UPLOAD_DIR` (ou Blob depois) — **não** Storage público do Supabase por enquanto.

O advisor “RLS Enabled No Policy” é **esperado** (é o modo “deny all” na Data API).

## Colar a senha (1 passo manual)

O MCP não devolve a senha do role `postgres`. No dashboard:

1. [Database Settings](https://supabase.com/dashboard/project/ismrqprvcfgrwhkyriox/settings/database)
2. Copie a URI do **Session pooler** (host `aws-0-sa-east-1.pooler.supabase.com`, porta **5432**, usuário `postgres.[ref]`)
3. Cole em `.env` e nas env da Vercel como `DATABASE_URL`

Formato esperado:

```text
postgresql://postgres.[REF]:[SENHA]@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=require
```

A URI **direct** (`db.ismrqprvcfgrwhkyriox.supabase.co:5432`) também conecta, mas o código **não** a reescreve para o pooler. Em serverless, prefira a URI do Session pooler para o runtime cair no Transaction pooler (abaixo).

## Runtime vs migration (EMAXCONNSESSION)

O Session pooler na porta 5432 limita a sessão (erro `EMAXCONNSESSION` quando o Prisma abre conexões demais na Vercel). `normalizeRuntimeDatabaseUrl` em `src/lib/db/database-url.ts` (cópia igual em `glowing-desk/src/lib/db/database-url.ts`) só mexe em host que termina com `.pooler.supabase.com`:

| URL crua | O que o Prisma Client usa |
|----------|---------------------------|
| pooler, porta 5432 | porta **6543** + `pgbouncer=true` |
| pooler, porta 6543 | mantém 6543 + `pgbouncer=true` |
| sem `connection_limit` | acrescenta `connection_limit=1` |
| sem `pool_timeout` | acrescenta `pool_timeout=20` |
| host direct, localhost ou `postgres` do Compose | inalterada |

`connection_limit` e `pool_timeout` já presentes na URI são preservados.

`src/lib/db/prisma.ts` guarda um `PrismaClient` em `globalThis` em todo ambiente, inclusive produção, para o container quente não abrir outro pool.

`prisma migrate` **não** passa por essa normalização. `scripts/vercel-build.mjs` roda `migrate deploy` com `DIRECT_URL` se existir; senão, com a `DATABASE_URL` crua. Por isso a variável de runtime deve continuar na **5432**. Se alguém gravar a 6543 em `DATABASE_URL`, defina `DIRECT_URL` na sessão/direct (5432) antes do próximo deploy — transaction mode não serve para migration.

O `glowing-desk` não tem pasta `prisma/migrations` e o build dele só faz `prisma generate` + `next build`. Quem aplica o schema é o app principal.

Aliases lidos se `DATABASE_URL` estiver vazia (`resolveRawDatabaseUrl`): `POSTGRES_PRISMA_URL`, `DATABASE_URL_UNPOOLED`, `POSTGRES_URL`, `POSTGRES_URL_NON_POOLING`, `DIRECT_URL`. O banner de falha do build ainda pede um banco Neon; isso é texto antigo. Basta a URI do Supabase.

## Checklist dashboard (recomendado)

Em **Project Settings → API**:

- Não use a chave `anon` / publishable no app Glowing
- Em **Data API**: deixe schemas expostos o mais vazio possível (ideal: nenhum schema da app)

Em **Authentication**: pode ficar desligado — login é Auth.js no Next.

Em **Storage**: não criar buckets públicos.

## Cloudflare / Neon

Abandonados para este projeto (R2 cobrava; Neon ficou órfão). Preferir Supabase free + app Node/VPS.
