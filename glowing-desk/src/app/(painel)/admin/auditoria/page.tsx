import Link from "next/link";
import { prisma } from "@/lib/db/prisma";
import { listAuditLog } from "@/lib/desk/staff-admin";
import {
  STAFF_AUDIT_ACTION_LABELS,
  type StaffAuditAction,
} from "@/lib/security/audit";
import { requireDeskPageSession } from "@/lib/security/page-guard";

export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<{
    pessoa?: string;
    acao?: string;
    de?: string;
    ate?: string;
    cursor?: string;
  }>;
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Dia no fuso de Brasília (UTC-3, sem horário de verão desde 2019). */
function brtDay(value: string | undefined, end: boolean): Date | undefined {
  if (!value || !DATE_RE.test(value)) return undefined;
  const d = new Date(`${value}T${end ? "23:59:59.999" : "00:00:00.000"}-03:00`);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Mostra só valores simples do metadata (nada de objetos inteiros). */
function summarizeMetadata(meta: unknown): string {
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) return "";
  return Object.entries(meta as Record<string, unknown>)
    .filter(([, v]) => ["string", "number", "boolean"].includes(typeof v))
    .slice(0, 4)
    .map(([k, v]) => `${k}: ${String(v).slice(0, 40)}`)
    .join(" · ");
}

export default async function AuditPage({ searchParams }: Props) {
  await requireDeskPageSession({ admin: true });
  const sp = await searchParams;

  const staff = await prisma.user.findMany({
    where: { role: { in: ["CONSULTANT", "ADMIN"] } },
    select: { id: true, name: true, email: true },
    orderBy: { name: "asc" },
  });

  const actorId = staff.some((s) => s.id === sp.pessoa) ? sp.pessoa : undefined;
  const action =
    sp.acao && sp.acao in STAFF_AUDIT_ACTION_LABELS ? sp.acao : undefined;
  const from = brtDay(sp.de, false);
  const to = brtDay(sp.ate, true);

  const { rows, nextCursor } = await listAuditLog({
    actorId,
    action,
    from,
    to,
    cursor: sp.cursor || undefined,
  });

  const baseParams = new URLSearchParams();
  if (actorId) baseParams.set("pessoa", actorId);
  if (action) baseParams.set("acao", action);
  if (from && sp.de) baseParams.set("de", sp.de);
  if (to && sp.ate) baseParams.set("ate", sp.ate);
  const nextHref = nextCursor
    ? `/admin/auditoria?${new URLSearchParams([...baseParams, ["cursor", nextCursor]]).toString()}`
    : null;
  const firstHref = `/admin/auditoria${baseParams.size ? `?${baseParams.toString()}` : ""}`;

  return (
    <main className="desk-main">
      <div className="desk-page" id="conteudo" tabIndex={-1}>
        <header className="desk-page__head">
          <div>
            <p className="dash-leituras__eyebrow">Administração</p>
            <h1 className="font-display desk-page__title">Auditoria</h1>
            <p className="desk-page__sub">
              Registro de acessos e ações da equipe. IPs ficam guardados só como
              hash.
            </p>
          </div>
        </header>

        <form className="desk-card desk-filters" action="/admin/auditoria">
          <label className="desk-auth__field">
            <span>Pessoa</span>
            <select name="pessoa" className="desk-auth__input" defaultValue={actorId ?? ""}>
              <option value="">Todas</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name?.trim() || s.email}
                </option>
              ))}
            </select>
          </label>
          <label className="desk-auth__field">
            <span>Ação</span>
            <select name="acao" className="desk-auth__input" defaultValue={action ?? ""}>
              <option value="">Todas</option>
              {(Object.entries(STAFF_AUDIT_ACTION_LABELS) as [StaffAuditAction, string][])
                .sort((a, b) => a[1].localeCompare(b[1], "pt-BR"))
                .map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
            </select>
          </label>
          <label className="desk-auth__field">
            <span>De</span>
            <input
              type="date"
              name="de"
              className="desk-auth__input"
              defaultValue={from ? sp.de : ""}
            />
          </label>
          <label className="desk-auth__field">
            <span>Até</span>
            <input
              type="date"
              name="ate"
              className="desk-auth__input"
              defaultValue={to ? sp.ate : ""}
            />
          </label>
          <div className="desk-filters__actions">
            <button type="submit" className="p2-btn p2-btn--primary">
              Filtrar
            </button>
            <Link href="/admin/auditoria" className="p2-btn p2-btn--ghost">
              Limpar
            </Link>
          </div>
        </form>

        <section className="desk-card">
          {rows.length === 0 ? (
            <p className="metrics-empty">Nenhum registro com esses filtros.</p>
          ) : (
            <div className="desk-table-wrap">
              <table className="desk-table">
                <thead>
                  <tr>
                    <th scope="col">Quando</th>
                    <th scope="col">Pessoa</th>
                    <th scope="col">Ação</th>
                    <th scope="col">Detalhes</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td className="desk-table__when">{formatWhen(r.createdAt)}</td>
                      <td>{r.actorName || "—"}</td>
                      <th scope="row">
                        {STAFF_AUDIT_ACTION_LABELS[r.action as StaffAuditAction] ||
                          r.action}
                      </th>
                      <td className="desk-table__sub-cell">
                        {summarizeMetadata(r.metadata) || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <nav className="desk-pager" aria-label="Paginação">
            {sp.cursor ? (
              <Link href={firstHref} className="p2-btn p2-btn--ghost p2-btn--sm">
                Mais recentes
              </Link>
            ) : (
              <span />
            )}
            {nextHref ? (
              <Link href={nextHref} className="p2-btn p2-btn--secondary p2-btn--sm">
                Mais antigos
              </Link>
            ) : null}
          </nav>
        </section>
      </div>
    </main>
  );
}
