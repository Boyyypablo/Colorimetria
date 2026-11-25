import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { DeskHeader } from "@/components/DeskHeader";
import { ReviewEditor } from "@/components/ReviewEditor";
import { ResilientPhoto } from "@/components/ui/ResilientPhoto";
import { prisma } from "@/lib/db/prisma";
import { getDeskSession } from "@/lib/security/session";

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

export default async function ReviewDetailPage({ params }: Params) {
  const session = await getDeskSession({ requireVerified: false });
  if (!session) redirect("/login");
  if (!session.user.totpEnabledAt || session.stage === "PENDING_2FA_SETUP") {
    redirect("/2fa/setup");
  }
  if (session.stage !== "VERIFIED") redirect("/2fa/verify");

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

  return (
    <main className="studio">
      <DeskHeader
        consultantName={session.user.name?.trim() || "Consultora Glowing"}
      />
      <div className="review-page">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "0.75rem",
          }}
        >
          <Link href="/" className="p2-btn p2-btn--secondary p2-btn--sm">
            <ArrowLeft size={14} aria-hidden />
            <span>Voltar para Atendimentos</span>
          </Link>
          <span
            style={{
              fontSize: "0.82rem",
              padding: "0.28rem 0.7rem",
              borderRadius: "999px",
              background: "#eff4f1",
              color: "var(--lp-sage)",
            }}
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
              <h1
                className="font-display"
                style={{ margin: 0, fontSize: "1.45rem" }}
              >
                {clientName}
              </h1>
              <p
                style={{
                  margin: "0.25rem 0 0",
                  fontSize: "0.86rem",
                  color: "var(--muted)",
                }}
              >
                {[analysis.user.city, analysis.user.state]
                  .filter(Boolean)
                  .join(" / ") || "Perfil sem cidade informada"}
              </p>
            </div>
            {analysis.intention ? (
              <div>
                <p
                  style={{
                    margin: 0,
                    fontSize: "0.75rem",
                    textTransform: "uppercase",
                    letterSpacing: "0.08em",
                    color: "var(--muted)",
                  }}
                >
                  Intenção da análise
                </p>
                <p style={{ margin: "0.25rem 0 0", fontSize: "0.88rem" }}>
                  {analysis.intention}
                </p>
              </div>
            ) : null}
            <div>
              <p
                style={{
                  margin: 0,
                  fontSize: "0.75rem",
                  textTransform: "uppercase",
                  letterSpacing: "0.08em",
                  color: "var(--muted)",
                }}
              >
                Contexto
              </p>
              <p style={{ margin: "0.25rem 0 0", fontSize: "0.88rem" }}>
                {CONTEXT_LABELS[analysis.context] || analysis.context}
              </p>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
            <section className="review-card">
              <p
                style={{
                  margin: 0,
                  fontSize: "0.75rem",
                  textTransform: "uppercase",
                  letterSpacing: "0.08em",
                  color: "var(--accent)",
                }}
              >
                Cartela atual
              </p>
              <h2
                className="font-display"
                style={{ margin: 0, fontSize: "1.55rem" }}
              >
                {effectiveSeason?.namePt || "A definir"}
              </h2>
              {effectiveSeason?.description ? (
                <p style={{ margin: 0, fontSize: "0.9rem", color: "#4a3c2f" }}>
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

            <ReviewEditor
              analysisId={analysis.id}
              seasons={seasons}
              currentSeasonId={effectiveSeason?.id || seasons[0]?.id || ""}
              initialNotes={analysis.reviews[0]?.notes || ""}
            />

            {analysis.reviews.length > 0 ? (
              <section className="review-card">
                <h3
                  className="font-display"
                  style={{ margin: 0, fontSize: "1.15rem" }}
                >
                  Histórico de validações
                </h3>
                <ul
                  style={{
                    margin: 0,
                    padding: 0,
                    listStyle: "none",
                    display: "flex",
                    flexDirection: "column",
                    gap: "0.65rem",
                  }}
                >
                  {analysis.reviews.map((rev) => (
                    <li
                      key={rev.id}
                      style={{
                        padding: "0.65rem 0.85rem",
                        borderRadius: "6px",
                        background: "#faf5ec",
                        border: "1px solid var(--line)",
                        fontSize: "0.86rem",
                      }}
                    >
                      <strong>
                        {rev.overrideSeason?.namePt || "Estação mantida"}
                      </strong>{" "}
                      · {rev.reviewer.name || "Consultora"} ·{" "}
                      {rev.createdAt.toLocaleDateString("pt-BR")}
                      {rev.notes ? (
                        <p style={{ margin: "0.35rem 0 0", color: "#4a3c2f" }}>
                          {rev.notes}
                        </p>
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
