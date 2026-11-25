import Link from "next/link";
import { redirect } from "next/navigation";
import { Lock, Sparkles } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { ResilientPhoto } from "@/components/ui/ResilientPhoto";
import { auth } from "@/lib/auth";
import { extractDashboardSwatches } from "@/lib/analysis/result-view-data";
import { prisma } from "@/lib/db/prisma";
import {
  getUserUnlockedAnalysisIds,
  photoNeedsRetake,
} from "@/lib/payments/access";
import { publicPaymentsConfig } from "@/lib/payments/config";

const statusLabel: Record<string, string> = {
  PENDING: "Em preparação",
  READY: "Pronta",
  NEEDS_REVIEW: "Em análise",
  APPROVED: "Validada pela sua consultora",
};

const contextLabel: Record<string, string> = {
  casual: "Casual",
  trabalho: "Trabalho",
  noite: "Noite",
};

export default async function DashboardPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const paymentsCfg = publicPaymentsConfig();
  const paymentsOn = paymentsCfg.enabled;

  const [analyses, orphanPayments, unlockedIds] = await Promise.all([
    prisma.analysis.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
      include: { season: true, overrideSeason: true },
    }),
    prisma.paymentOrder.findMany({
      where: {
        userId: session.user.id,
        sku: "ANALYSIS",
        status: "PAID",
        analysisId: null,
      },
      orderBy: { paidAt: "desc" },
      take: 5,
    }),
    paymentsOn
      ? getUserUnlockedAnalysisIds(session.user.id)
      : Promise.resolve(new Set<string>()),
  ]);

  return (
    <main className="dash-leituras">
      <AppHeader />
      <section className="shell dash-leituras__shell">
        <div className="dash-leituras__head">
          <div>
            <p className="dash-leituras__eyebrow">Espaço pessoal</p>
            <h1 className="font-display dash-leituras__title">Minhas cartelas</h1>
            <p className="dash-leituras__hello">
              Olá, {session.user.name || session.user.email}
            </p>
          </div>
          {analyses.length > 0 ? (
            <Link href="/analyze" className="btn btn-primary dash-leituras__cta">
              Nova cartela
            </Link>
          ) : null}
        </div>

        {!paymentsOn ? (
          <p className="pay-beta-note">
            Acesso beta gratuito · durante os testes, a liberação da cartela e
            da consultoria individual está aberta sem cobrança.
          </p>
        ) : null}

        {orphanPayments.length > 0 ? (
          <div className="dash-leituras__orphan" role="status">
            <p className="dash-leituras__orphan-title">
              Você tem{" "}
              {orphanPayments.length === 1
                ? "1 análise paga"
                : `${orphanPayments.length} análises pagas`}{" "}
              aguardando foto
            </p>
            <p className="dash-leituras__orphan-text">
              O pagamento já foi confirmado. Envie a foto para consumir o
              crédito — não é preciso pagar de novo.
            </p>
            <ul className="dash-leituras__orphan-list">
              {orphanPayments.map((o) => (
                <li key={o.id}>
                  <Link
                    href={`/analyze?orderId=${o.id}`}
                    className="btn btn-primary"
                  >
                    Continuar análise
                    {o.paidAt
                      ? ` · paga em ${new Date(o.paidAt).toLocaleDateString("pt-BR")}`
                      : ""}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {analyses.length === 0 ? (
          <div className="dash-leituras__empty">
            <p className="dash-leituras__empty-kicker">Primeira cartela</p>
            <h2 className="dash-leituras__empty-title">
              Ainda não há cartelas por aqui.
            </h2>
            <p className="dash-leituras__empty-text">
              Envie uma foto com boa luz natural gratuitamente para validarmos a
              qualidade e preparar sua cartela de cores.
            </p>
            <Link href="/analyze" className="btn btn-primary dash-leituras__cta">
              Enviar minha foto
            </Link>
          </div>
        ) : (
          <ul className="dash-leituras__list">
            {analyses.map((a) => {
              const unlocked = !paymentsOn || unlockedIds.has(a.id);
              const needsRetake = !unlocked && photoNeedsRetake(a.photoQuality);
              const season = unlocked ? a.overrideSeason || a.season : null;
              const swatches = unlocked
                ? extractDashboardSwatches(a.recommendations, season?.useColors, 5)
                : [];
              const title = unlocked
                ? season?.namePt || "Em preparação"
                : needsRetake
                  ? "Foto precisa de ajuste"
                  : "Leitura pronta · destravar cartela";

              const badgeText = unlocked
                ? contextLabel[a.context] || a.context
                : needsRetake
                  ? "Trocar foto grátis"
                  : `Liberar · ${paymentsCfg.analysisPriceLabel}`;

              return (
                <li key={a.id}>
                  <Link
                    href={`/analyses/${a.id}`}
                    className={`dash-leituras__card${!unlocked && !needsRetake ? " dash-leituras__card--locked" : ""}`}
                  >
                    <div className="dash-leituras__card-main">
                      <div className="dash-leituras__thumb">
                        <ResilientPhoto
                          src={`/api/uploads/${a.imagePath}`}
                          alt={`Foto da análise ${unlocked && season?.namePt ? season.namePt : ""}`.trim()}
                          className="dash-leituras__thumb-img"
                          variant="thumb"
                        />
                        {!unlocked && !needsRetake ? (
                          <span className="dash-leituras__thumb-lock" aria-hidden>
                            <Lock size={12} />
                          </span>
                        ) : null}
                      </div>

                      <div className="dash-leituras__card-body">
                        <p className="dash-leituras__card-title font-display">
                          {title}
                        </p>
                        <p className="dash-leituras__card-meta">
                          {new Date(a.createdAt).toLocaleDateString("pt-BR", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })}
                          {unlocked ? (
                            <>
                              {" · "}
                              {statusLabel[a.status] || a.status}
                              {a.consultantApproved && a.status !== "APPROVED"
                                ? " · Validada pela sua consultora"
                                : ""}
                              {a.status === "PENDING"
                                ? " · em geral leva poucos minutos"
                                : ""}
                            </>
                          ) : needsRetake ? (
                            " · Envie outra foto sem custo antes de pagar"
                          ) : (
                            " · Foto validada — abra para ver a prévia e liberar"
                          )}
                        </p>

                        {unlocked && swatches.length > 0 ? (
                          <div
                            className="dash-leituras__swatches"
                            aria-label="Amostra das cores da cartela"
                          >
                            {swatches.map((hex) => (
                              <span
                                key={`${a.id}-${hex}`}
                                className="dash-leituras__swatch"
                                style={{ background: hex }}
                                title={hex}
                              />
                            ))}
                          </div>
                        ) : null}

                        {!unlocked && !needsRetake ? (
                          <span className="dash-leituras__locked-pill">
                            <Sparkles size={12} aria-hidden />
                            Cartela pronta aguardando liberação
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <span
                      className={`dash-leituras__badge${!unlocked && !needsRetake ? " dash-leituras__badge--cta" : ""}`}
                    >
                      {badgeText}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}
