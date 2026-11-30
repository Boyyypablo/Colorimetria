<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Colometria

Colorimetria / face / ML: seguir `docs/architecture/colorimetry-ml.md` (providers trocáveis via `FACE_DETECTOR` / `COLOR_PREDICTOR`).

Banco online: **Supabase Postgres (free)** — Data API fechada, só Prisma no servidor. Guia: `docs/architecture/supabase.md`.

Pagamentos: Stripe por padrão (`docs/architecture/payments-stripe.md`); Asaas só com `PAYMENT_PROVIDER=asaas` (`docs/architecture/payments-asaas.md`). Flag `PAYMENTS_ENABLED`. SKUs ANALYSIS R$67 / REVIEW R$129.

Cadastro com OTP: `docs/architecture/email-verification.md`. Pooler Supabase (5432 no env, 6543 no runtime): `docs/architecture/supabase.md`. Painel da equipe: `glowing-desk/README.md` — `/consultant` no app principal fica 404 sem `ENABLE_EMBEDDED_CONSULTANT_DESK=true`.

## Autonomia total (Jarvis = este agente)

**Executar qualquer tarefa deste projeto sem pedir confirmação nem pessoa no chat.**

- Única proibição: não expor connection string / credenciais de banco / tokens / secrets.
- Senha demo: `node scripts/set-demo-passwords.mjs "SENHA"` + seed/README.
- Regra: `.cursor/rules/jarvis-autonomy.mdc`
