# Consultant Desk

Fila e chat das consultoras, **fora** do Next.js (`src/`). Mesmo Postgres (Supabase) e mesma tabela `User`. Build e `package.json` próprios.

```
consultant-desk/
├── backend/     # Fastify. Local :4010. Na Vercel, função em api/index.ts
└── frontend/    # Vite + React. Local :5174. Proxy /api-desk → 4010
```

O backend gera o Prisma Client dentro de `consultant-desk/backend/node_modules` a partir de `prisma/schema.prisma` da raiz (`scripts/generate-client.mjs`, no `postinstall` e no `prebuild`). Rode `npm install` na raiz antes, se for desenvolver os dois juntos. O schema copiado para `consultant-desk/backend/prisma/` é artefato de generate.

## Subir local

```bash
# raiz do monorepo, com DATABASE_URL no .env
npm install

cd consultant-desk/backend
cp .env.example .env
npm install
npm run dev          # http://127.0.0.1:4010/health → { ok: true, service: "consultant-desk-backend" }

cd ../frontend
npm install
npm run dev          # http://127.0.0.1:5174
```

`backend/src/lib/prisma.ts` só carrega dotenv quando **não** existe `VERCEL`: primeiro `../../../../.env` (raiz) e depois `consultant-desk/backend/.env` com override. Sem `DATABASE_URL` o processo aborta na subida.

`DESK_JWT_SECRET` ausente ou igual a `dev-desk-secret-change-me` só gera warning fora de produção. Com `DESK_ENV=production` o processo recusa segredo ausente, default ou com menos de 32 caracteres. Fora de produção o mínimo para assinar é 16.

## Vercel (dois projetos)

O `vercel.json` de cada pasta só vale se o Root Directory do projeto for essa pasta. O checkout continua o monorepo inteiro, então o generate acha `../../prisma/schema.prisma`.

| Projeto | O que faz |
|---------|-----------|
| `consultant-desk/backend` | `build` = `tsc`. `rewrites` manda `/(.*)` para `/api`. `api/index.ts` segura um Fastify (`buildApp` + `ready`) e emite `request` no servidor. `maxDuration` 60. `includeFiles` traz `dist`, `node_modules/.prisma` e `prisma`. |
| `consultant-desk/frontend` | SPA. `/api-desk/:path*` reescreve para `https://backend-nu-olive.vercel.app/:path*`. O resto cai em `/index.html`. |

Na Vercel o dotenv **não** roda. Defina no painel do backend: `DATABASE_URL`, `DESK_JWT_SECRET` (≥ 32), `DESK_ENV=production`, `CORS_ORIGIN` com a origem exata do frontend (vírgula se houver mais de uma), `DESK_COOKIE_SECURE=true` em HTTPS. Se a URL do backend mudar, atualize o rewrite do frontend. O browser fala com o host do frontend em `/api-desk`; o `Origin` que o Fastify vê é o do frontend, não o do rewrite.

## O que persiste e o que não

| Dado | Onde |
|------|------|
| Consultora (`User.role` `CONSULTANT` ou `ADMIN`) | Postgres |
| `DeskReview`, `DeskThread`, `DeskMessage`, `DeskThreadTransfer` | Postgres. Arquivar preenche `archivedAt`. Não há rota de delete. |
| Assinantes SSE (`sseByThread`) | Memória do processo. Restart ou outra instância não recebe o evento. |
| Lockout de login (5 falhas, janela 15 min) | Memória do processo. Reiniciar zera. |
| Mensagem da cliente no Glowing | `POST /api/analyses/:id/chat` grava `DeskMessage` via Prisma (`src/lib/desk/client-chat.ts`). **Não** chama `publishToThread`. |

A inbox lista threads do banco e faz polling a cada **6 s** com a aba visível. A thread aberta abre `EventSource` em `/chat/threads/:id/stream` (`ready`, depois `message` / `thread`). Se o stream falha, o front passa a polling a cada **2 s**. Mensagem nova da cliente **não** dispara SSE: a consultora vê o não-lido no ciclo de 6 s da inbox. Com o stream “saudável”, a thread aberta não atualiza sozinha até um evento do próprio backend ou um refresh.

`POST /reviews/intake` cria review + thread e duas mensagens fixas (sistema e um texto de “cliente”). Isso não é a usuária do app. O default de estação no intake é `Outono Suave` e o rótulo `Cliente Glowing`, com `analysisId` sintético se o body não mandar um.

## HTTP

Prefixos em `backend/src/app.ts`. CORS default `http://localhost:5174` (`CORS_ORIGIN`, lista separada por vírgula). Métodos registrados: `GET`, `POST`, `OPTIONS`.

Mutações exigem `Origin` ou `Referer` nessa lista (`csrf-origin.ts`). Sem os dois, a chamada passa só quando `DESK_ENV` não é `production` (`403` em produção).

Auth: cookie httpOnly `desk_session` (JWT 7 dias, `SameSite=Lax`). `Secure` só com `DESK_COOKIE_SECURE=true`. Bearer no header só se `DESK_ALLOW_BEARER=true`. Login e rotas aceitam `CONSULTANT` e `ADMIN`. `POST /auth/register` **cria** `User` com role `CONSULTANT` e `lgpdConsentAt` agora — não há convite. Senha de cadastro: mínimo 10, com letra, número e caractere especial. Login e register: no máximo 5 req/min, além do limite global de 100 req/min (ban após 2 estouros).

| Método | Caminho | Auth |
|--------|---------|------|
| `GET` | `/health` | não |
| `POST` | `/auth/register`, `/auth/login`, `/auth/logout` | não (logout só limpa o cookie) |
| `GET` | `/auth/me`, `/auth/consultants` | sim |
| `GET` | `/reviews`, `/reviews/:reviewId` | sim |
| `POST` | `/reviews/intake`, `/reviews/:reviewId/send-report` | sim |
| `GET` | `/chat/threads?filter=` | sim |
| `GET` | `/chat/threads/:id/messages?after=` | sim (também zera unread) |
| `GET` | `/chat/threads/:id/client-avatar` | sim |
| `GET` | `/chat/threads/:id/stream` | sim (SSE) |
| `POST` | `/chat/threads/:id/messages` | sim |
| `POST` | `/chat/threads/:id/archive`, `…/unarchive`, `…/transfer` | sim |

Filtro da inbox: `active` (não arquivadas, atribuídas à consultora **ou** sem dono), `unread`, `answered` (`OPEN` e unread 0), `archived`, `all` (sem filtro de arquivo nem de dono).

`POST` de mensagem da consultora: texto até 4000 caracteres e/ou até 3 anexos em data URL (imagem, ou pdf / texto / word), cada um até 2 MB. Body do Fastify limitado a 8 MB. Texto com e-mail, telefone, WhatsApp, Telegram ou convite direto volta `422` (`pii-filter.ts`). URL comum, inclusive Instagram, passa e vai para `externalLinks`. O chat da cliente no Next usa outro regex e **também bloqueia** `instagram.com`. Thread arquivada: `409` ao enviar ou transferir. Transferir para si mesmo: `400`. Destino precisa existir com role `CONSULTANT` ou `ADMIN`.

O proxy do Vite (`/api-desk`) tira `Domain` e `Secure` do `Set-Cookie` para a sessão funcionar em `http://127.0.0.1:5174`.

## UI

| Rota | Página |
|------|--------|
| `/login` | Entrar ou cadastrar consultora |
| `/` | Inbox (filtro, intake simulado, relatório automático) |
| `/threads/:threadId` | Conversa, arquivo, transferência |

O primeiro clique na página destrava o som de não-lido (`notify-chime`). Sem esse gesto o browser bloqueia o áudio.

## Quem paga para falar

O gate dos 7 dias está no Next, não neste processo: `src/lib/desk/chat-access.ts` e [`docs/architecture/payments-asaas.md`](../docs/architecture/payments-asaas.md). `POST /api/analyses/:id/chat` responde `402` sem `ANALYSIS` paga (ou com o trial vencido e sem `REVIEW`). Com `PAYMENTS_ENABLED=false` a cliente envia. Texto da cliente: até 2000 caracteres.

## Fora deste processo

- Não há fila `LISTEN/NOTIFY` nem outbox. O README antigo descrevia isso como desenho; não está implementado.
- `docker-compose.yml` e `docker-compose.prod.yml` não sobem o desk.
- SSE não atravessa instâncias serverless. Trate o stream como atalho local; a verdade da inbox é o polling no Postgres.
- Logs do Fastify redactam `authorization`, `cookie`, `set-cookie`, `password`, `passwordHash` e `token`. Erro 5xx e mensagem que pareça connection string, JWT ou segredo viram `"Erro interno."`.
