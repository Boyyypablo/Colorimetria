import Link from "next/link";
import { RepliesByDayChart } from "@/components/metrics/RepliesByDayChart";
import { prisma } from "@/lib/db/prisma";
import { formatDuration } from "@/lib/desk/metrics-calc";
import {
  METRIC_PERIODS,
  getDeskMetrics,
  type MetricPeriod,
} from "@/lib/desk/metrics";
import { formatRelativeWait } from "@/lib/desk/chat-window";
import { requireDeskPageSession } from "@/lib/security/page-guard";
import { isAdminRole } from "@/lib/security/session";

export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<{ periodo?: string; consultora?: string }>;
};

function money(cents: number, currency: string): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency }).format(
    cents / 100,
  );
}

function Tile({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="metrics-tile">
      <p className="metrics-tile__label">{label}</p>
      <p className="metrics-tile__value">{value}</p>
      {hint ? <p className="metrics-tile__hint">{hint}</p> : null}
    </div>
  );
}

export default async function MetricsPage({ searchParams }: Props) {
  const session = await requireDeskPageSession();
  const isAdmin = isAdminRole(session.user.role);
  const sp = await searchParams;

  const periodDays = (METRIC_PERIODS as readonly number[]).includes(
    Number(sp.periodo),
  )
    ? (Number(sp.periodo) as MetricPeriod)
    : 30;

  // Consultora vê só os próprios números; ADMIN escolhe equipe ou uma pessoa.
  const staff = isAdmin
    ? await prisma.user.findMany({
        where: { role: { in: ["CONSULTANT", "ADMIN"] } },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      })
    : [];
  const requested = sp.consultora?.trim() || "";
  const consultantId = isAdmin
    ? staff.some((s) => s.id === requested)
      ? requested
      : null
    : session.user.id;

  const m = await getDeskMetrics({ periodDays, consultantId });

  const qs = (over: { periodo?: number; consultora?: string | null }) => {
    const p = new URLSearchParams();
    p.set("periodo", String(over.periodo ?? periodDays));
    const c = over.consultora === undefined ? consultantId : over.consultora;
    if (isAdmin && c) p.set("consultora", c);
    return `/metricas?${p.toString()}`;
  };

  const scopeLabel = consultantId
    ? isAdmin
      ? m.scope.consultantName || "Consultora"
      : "Seus números"
    : "Equipe toda";

  return (
    <main className="desk-main">
      <div className="desk-page" id="conteudo" tabIndex={-1}>
        <header className="desk-page__head">
          <div>
            <p className="dash-leituras__eyebrow">Painel da consultora</p>
            <h1 className="font-display desk-page__title">Métricas</h1>
            <p className="desk-page__sub">
              {scopeLabel} · últimos {periodDays} dias
            </p>
          </div>
          <div className="desk-page__filters">
            <nav className="metrics-seg" aria-label="Período">
              {METRIC_PERIODS.map((p) => (
                <Link
                  key={p}
                  href={qs({ periodo: p })}
                  className={`metrics-seg__btn${p === periodDays ? " metrics-seg__btn--on" : ""}`}
                  aria-current={p === periodDays ? "page" : undefined}
                >
                  {p} dias
                </Link>
              ))}
            </nav>
            {isAdmin ? (
              <form className="metrics-scope" action="/metricas">
                <input type="hidden" name="periodo" value={periodDays} />
                <label className="sr-only" htmlFor="metrics-consultora">
                  Consultora
                </label>
                <select
                  id="metrics-consultora"
                  name="consultora"
                  className="p2-desk__select"
                  defaultValue={consultantId ?? ""}
                >
                  <option value="">Equipe toda</option>
                  {staff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name?.trim() || "Consultora"}
                    </option>
                  ))}
                </select>
                <button type="submit" className="p2-btn p2-btn--secondary p2-btn--sm">
                  Ver
                </button>
              </form>
            ) : null}
          </div>
        </header>

        <section className="metrics-hero" aria-label="Tempo de resposta">
          <p className="metrics-tile__label">Tempo até a primeira resposta (mediana)</p>
          <p className="metrics-hero__value">
            {formatDuration(m.firstResponse.medianMs)}
          </p>
          <p className="metrics-tile__hint">
            90% das primeiras respostas em até {formatDuration(m.firstResponse.p90Ms)}
            {" · "}
            {m.firstResponse.n} {m.firstResponse.n === 1 ? "conversa" : "conversas"}
          </p>
        </section>

        <section className="metrics-tiles" aria-label="Indicadores">
          <Tile
            label="Aguardando resposta agora"
            value={String(m.pendingNow)}
            hint={
              m.oldestPendingSince
                ? `mais antiga ${formatRelativeWait(m.oldestPendingSince)}`
                : "nenhuma na fila"
            }
          />
          <Tile
            label="Tempo de resposta (todas, mediana)"
            value={formatDuration(m.anyResponse.medianMs)}
            hint={`90% em até ${formatDuration(m.anyResponse.p90Ms)}`}
          />
          <Tile
            label="Respostas enviadas"
            value={m.replies.toLocaleString("pt-BR")}
            hint={`${m.threadsAttended} ${m.threadsAttended === 1 ? "conversa atendida" : "conversas atendidas"}`}
          />
          <Tile
            label="Cartelas validadas"
            value={String(m.reviews.total)}
            hint={
              m.reviews.agreementRate != null
                ? `${Math.round(m.reviews.agreementRate * 100)}% mantiveram a estação prevista`
                : "nenhuma no período"
            }
          />
          <Tile
            label="Extensões de chat vendidas"
            value={String(m.sales.chatExtensions)}
            hint={money(m.sales.chatExtensionsCents, m.sales.currency)}
          />
          <Tile
            label="Essencial vendidos"
            value={String(m.sales.analyses)}
            hint={money(m.sales.analysesCents, m.sales.currency)}
          />
          <Tile
            label="Premium vendidos"
            value={String(m.sales.premiums)}
            hint={money(m.sales.premiumsCents, m.sales.currency)}
          />
        </section>

        <section className="desk-card">
          <h2 className="desk-card__title">Respostas por dia</h2>
          <RepliesByDayChart data={m.repliesByDay} />
        </section>

        <section className="desk-card">
          <h2 className="desk-card__title">
            {consultantId ? "Resumo da consultora" : "Por consultora"}
          </h2>
          {m.perConsultant.length === 0 ? (
            <p className="metrics-empty">Sem atividade no período.</p>
          ) : (
            <div className="desk-table-wrap">
              <table className="desk-table">
                <thead>
                  <tr>
                    <th scope="col">Consultora</th>
                    <th scope="col" className="num">Respostas</th>
                    <th scope="col" className="num">Conversas</th>
                    <th scope="col" className="num">Resposta (mediana)</th>
                    <th scope="col" className="num">Validações</th>
                  </tr>
                </thead>
                <tbody>
                  {m.perConsultant.map((r) => (
                    <tr key={r.consultantId}>
                      <th scope="row">{r.name}</th>
                      <td className="num">{r.replies}</td>
                      <td className="num">{r.threads}</td>
                      <td className="num">{formatDuration(r.medianResponseMs)}</td>
                      <td className="num">{r.reviews}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="desk-page__note">
            Vendas mostram a operação toda. Tempo de resposta mede da primeira mensagem
            pendente da cliente até a resposta da consultora (notas internas não contam).
            {m.truncated ? " Período muito movimentado: cálculo feito sobre as 20 mil mensagens mais recentes." : ""}
          </p>
        </section>
      </div>
    </main>
  );
}
