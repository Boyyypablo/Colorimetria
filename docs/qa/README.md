# Colometria — Living QA Docs

Árvore canônica de QA real-user. Planejamento: skill `qa-report`. Execução: skill `qa-execution`.

## Area codes

| Código | Escopo |
|--------|--------|
| `AUTH` | Cadastro, login, sessão, LGPD |
| `ANL` | Upload, análise CIELAB, resultado sazonal |
| `DSH` | Dashboard / histórico de análises |
| `CNS` | Fila e aprovação da consultora |
| `VTO` | Simulação visual (drape / blusa) |

## Entry points

| URL | Quem | Notas |
|-----|------|-------|
| `http://localhost:3000/` | público | Landing → register / analyze |
| `/login` | público | Demo: `usuaria@colometria.app` / `teste123@@` |
| `/register` | público | Checkbox LGPD obrigatório |
| `/dashboard` | USER+ | Lista de análises |
| `/analyze` | USER+ | Upload + consentimento biométrico |
| `/analyses/[id]` | dona ou staff | Resultado, VTO, pedir revisão |
| `/consultant` | CONSULTANT / ADMIN | 404 no app das clientes, salvo `ENABLE_EMBEDDED_CONSULTANT_DESK=true`. Painel real: `glowing-desk` em `http://localhost:3001` |

Contas seed **só com host loopback** (ou `ALLOW_DEMO_SEED=true` fora de `NODE_ENV=production`). `ALLOW_DEMO_SEED=false` bloqueia sempre. Depois de `npm run db:seed`:

- `usuaria@colometria.app` / `teste123@@` — USER  
- `consultora@colometria.app` / `teste123@@` — CONSULTANT  
- `admin@colometria.app` / `teste123@@` — ADMIN  

## Dev server

```bash
# DATABASE_URL = Session Pooler Supabase (:5432). npm run db:up encerra com erro.
npm install
npx prisma migrate dev
npm run db:seed
npm run dev
```

App: `http://localhost:3000`. Postgres: Supabase via `DATABASE_URL` (runtime reescreve pooler para `:6543`). Desk: `cd glowing-desk && npm run dev` na porta 3001.

Pré-condição de execução: suite automatizada verde (`npm test`) + build de paridade com auth real (sem mocks).

## Evidence policy

Padrão lean: `docs/qa/evidence/` é **gitignored**. Relatórios referenciam paths locais; só checkpoints e falhas. Vídeos/HAR ficam fora da árvore.

## Cadence atual

Bootstrap inicial — ciclo **smoke** em `charters/` (5 sessões; uma por jornada P0).

Taxonomia (planejamento): happy path + roles + upload/network cobertos. Adiado para ciclo full: Locale Tour, Paste/Autofill, Accessibility charter dedicado (persona Renata mapeada, sem sessão smoke).

Próximo passo: `qa-execution` — pré-condições: `npm test` verde + `npm run dev` com seed.
