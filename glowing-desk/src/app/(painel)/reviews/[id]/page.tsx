import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, CheckCircle2, XCircle } from "lucide-react";
import { ReviewEditor } from "@/components/ReviewEditor";
import { ResilientPhoto } from "@/components/ui/ResilientPhoto";
import { prisma } from "@/lib/db/prisma";
import { summarizePhotoQuality } from "@/lib/desk/client-dossier";
import { requireDeskPageSession } from "@/lib/security/page-guard";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

const STATUS_LABELS: Record<string, string> = {
  PENDING: "Em preparação",
  READY: "A validar",
  NEEDS_REVIEW: "Em validação",
  APPROVED: "Validada pela equipe",
};

const CONTEXT_LABELS: Record<string, string> = {
  casual: "Casual",
  trabalho: "Trabalho",
  noite: "Noite",
};

type EvaluationLike = {
  why?: string;
  axes?: Array<{ id: string; label: string; value: string; hint?: string; uncertain?: boolean }>;
  checks?: Array<{ id: string; label: string; pass: boolean; note: string }>;
  reviewReasons?: string[];
  needsReview?: boolean;
};

function readEvaluation(recommendations: unknown): EvaluationLike | null {
  if (!recommendations || typeof recommendations !== "object") return null;
  const ev = (recommendations as { evaluation?: unknown }).evaluation;
  if (!ev || typeof ev !== "object") return null;
  return ev as EvaluationLike;
}

export default async function ReviewDetailPage({ params }: Params) {
  await requireDeskPageSession();
  const { id } = await params;

  const [analysis, seasons] = await Promise.all([
    prisma.analysis.findUnique({
      where: { id },
      include: {
        season: true,
        overrideSeason: true,
        user: { select: { name: true, city: true, state: true, about: true } },
        reviews: {
          orderBy: { createdAt: "desc" },
          take: 5,
          include: {
            reviewer: { select: { name: true } },
            overrideSeason: { select: { namePt: true } },
          },
        },
      },
    }),
    prisma.seasonPalette.findMany({
      select: { id: true, namePt: true },
      orderBy: { namePt: "asc" },
    }),
  ]);

  if (!analysis) notFound();

  const effectiveSeason = analysis.overrideSeason || analysis.season;
  const useColors = Array.isArray(effectiveSeason?.useColors)
    ? (effectiveSeason.useColors as unknown[]).filter(
        (c): c is string => typeof c === "string",
      )
    : [];
  const clientName = analysis.user.name?.trim() || "Cliente";
  const evaluation = readEvaluation(analysis.recommendations);
  const photoNotes = summarizePhotoQuality(analysis.photoQuality);
  const seasonChanged =
    analysis.overrideSeasonId && analysis.overrideSeasonId !== analysis.seasonId;

  return (
    <main className="desk-main">
      <div className="review-page" id="conteudo" tabIndex={-1}>
        <div className="review-toolbar">
          <Link href="/" className="p2-btn p2-btn--secondary p2-btn--sm">
            <ArrowLeft size={14} aria-hidden />
            <span>Voltar para Atendimentos</span>
          </Link>
          <span
            className={`review-status${analysis.status === "APPROVED" ? " review-status--ok" : ""}`}
          >
            {STATUS_LABELS[analysis.status] || analysis.status}
          </span>
        </div>

        <div className="review-grid">
          <div className="review-card">
            <ResilientPhoto
              src={`/api/uploads/${analysis.imagePath}`}
              alt={`Foto enviada por ${clientName}`}
              className="review-photo"
              variant="portrait"
            />
            <div>
              <h1 className="font-display review-title">{clientName}</h1>
              <p className="review-sub">
                {[analysis.user.city, analysis.user.state]
                  .filter(Boolean)
                  .join(" / ") || "Perfil sem cidade informada"}
              </p>
            </div>
            {analysis.user.about?.trim() ? (
              <div>
                <p className="review-eyebrow">Sobre</p>
                <p className="review-text">{analysis.user.about.trim()}</p>
              </div>
            ) : null}
            {analysis.intention ? (
              <div>
                <p className="review-eyebrow">Intenção da análise</p>
                <p className="review-text">{analysis.intention}</p>
              </div>
            ) : null}
            <div>
              <p className="review-eyebrow">Contexto</p>
              <p className="review-text">
                {CONTEXT_LABELS[analysis.context] || analysis.context}
              </p>
            </div>
            {photoNotes.length > 0 ? (
              <div>
                <p className="review-eyebrow">Foto</p>
                <ul className="review-bullets">
                  {photoNotes.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>

          <div className="review-stack">
            <section className="review-card">
              <p className="review-eyebrow review-eyebrow--accent">Cartela atual</p>
              <h2 className="font-display review-season">
                {effectiveSeason?.namePt || "A definir"}
              </h2>
              {seasonChanged ? (
                <p className="review-sub">
                  Prevista pela análise: {analysis.season?.namePt || "—"} · ajustada
                  pela equipe
                </p>
              ) : null}
              {effectiveSeason?.description ? (
                <p className="review-text review-text--soft">
                  {effectiveSeason.description}
                </p>
              ) : null}
              {useColors.length > 0 ? (
                <div className="review-swatches" aria-label="Cores-chave da cartela">
                  {useColors.slice(0, 12).map((hex) => (
                    <span
                      key={hex}
                      className="review-swatch"
                      style={{ background: hex }}
                      title={hex}
                    />
                  ))}
                </div>
              ) : null}
            </section>

            {evaluation || analysis.confidence != null ? (
              <section className="review-card">
                <p className="review-eyebrow">Leitura automática</p>
                {analysis.confidence != null ? (
                  <p className="review-text">
                    Confiança: <strong>{Math.round(analysis.confidence * 100)}%</strong>
                    {analysis.undertoneLabel ? ` · subtom ${analysis.undertoneLabel}` : ""}
                  </p>
                ) : null}
                {evaluation?.needsReview && (evaluation.reviewReasons?.length ?? 0) > 0 ? (
                  <div className="review-alert" role="note">
                    <AlertTriangle size={15} aria-hidden />
                    <div>
                      <strong>Por que precisa de revisão</strong>
                      <ul className="review-bullets">
                        {evaluation.reviewReasons!.map((r) => (
                          <li key={r}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                ) : null}
                {evaluation?.why ? (
                  <p className="review-text review-text--soft">{evaluation.why}</p>
                ) : null}
                {evaluation?.axes && evaluation.axes.length > 0 ? (
                  <dl className="review-axes">
                    {evaluation.axes.map((axis) => (
                      <div key={axis.id}>
                        <dt>{axis.label}</dt>
                        <dd>
                          {axis.value}
                          {axis.uncertain ? (
                            <span className="review-uncertain"> · incerto</span>
                          ) : null}
                        </dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
                {evaluation?.checks && evaluation.checks.length > 0 ? (
                  <ul className="review-checks">
                    {evaluation.checks.map((c) => (
                      <li key={c.id}>
                        {c.pass ? (
                          <CheckCircle2 size={14} aria-label="ok" className="review-checks__ok" />
                        ) : (
                          <XCircle size={14} aria-label="falhou" className="review-checks__fail" />
                        )}
                        <span>
                          <strong>{c.label}</strong>
                          {c.note ? ` — ${c.note}` : ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </section>
            ) : null}

            <ReviewEditor
              analysisId={analysis.id}
              seasons={seasons}
              currentSeasonId={effectiveSeason?.id || seasons[0]?.id || ""}
              initialNotes={analysis.reviews[0]?.notes || ""}
            />

            {analysis.reviews.length > 0 ? (
              <section className="review-card">
                <h3 className="font-display review-subtitle">
                  Histórico de validações
                </h3>
                <ul className="review-history">
                  {analysis.reviews.map((rev) => (
                    <li key={rev.id} className="review-history__item">
                      <strong>
                        {rev.overrideSeason?.namePt || "Estação mantida"}
                      </strong>{" "}
                      · {rev.approved ? "aprovada" : "devolvida para revisão"} ·{" "}
                      {rev.reviewer.name || "Consultora"} ·{" "}
                      {rev.createdAt.toLocaleDateString("pt-BR")}
                      {rev.notes ? (
                        <p className="review-history__note">{rev.notes}</p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
        </div>
      </div>
    </main>
  );
}
