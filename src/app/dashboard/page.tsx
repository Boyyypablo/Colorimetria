import Link from "next/link";
import { redirect } from "next/navigation";
import { Lock, Sparkles } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { ResilientPhoto } from "@/components/ui/ResilientPhoto";
import { auth } from "@/lib/auth";
import { extractDashboardSwatches } from "@/lib/analysis/result-view-data";
import { prisma } from "@/lib/db/prisma";
import { getServerMarket } from "@/lib/i18n/server";
import {
  getUserUnlockedAnalysisIds,
  photoNeedsRetake,
} from "@/lib/payments/access";
import { resolvePublicPaymentsConfig } from "@/lib/payments/config";

export default async function DashboardPage() {
  const [session, market] = await Promise.all([auth(), getServerMarket()]);
  if (!session?.user?.id) redirect("/login");

  const isEn = market.locale === "en";
  const dateLocale = isEn ? "en-US" : "pt-BR";

  const statusLabel: Record<string, string> = isEn
    ? {
        PENDING: "Preparing",
        READY: "Ready",
        NEEDS_REVIEW: "In review",
        APPROVED: "Confirmed by your specialist",
      }
    : {
        PENDING: "Em preparação",
        READY: "Pronta",
        NEEDS_REVIEW: "Em análise",
        APPROVED: "Validada pela sua consultora",
      };

  const contextLabel: Record<string, string> = isEn
    ? {
        casual: "Casual",
        trabalho: "Work",
        noite: "Evening",
      }
    : {
        casual: "Casual",
        trabalho: "Trabalho",
        noite: "Noite",
      };

  const paymentsCfg = await resolvePublicPaymentsConfig({
    locale: market.locale,
    currency: market.currency,
    country: market.country,
  });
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
            <p className="dash-leituras__eyebrow">
              {isEn ? "Personal space" : "Espaço pessoal"}
            </p>
            <h1 className="font-display dash-leituras__title">
              {isEn ? "My palettes" : "Minhas cartelas"}
            </h1>
            <p className="dash-leituras__hello">
              {isEn ? "Hello, " : "Olá, "}
              {session.user.name || session.user.email}
            </p>
          </div>
          {analyses.length > 0 ? (
            <Link href="/analyze" className="btn btn-primary dash-leituras__cta">
              {isEn ? "New palette" : "Nova cartela"}
            </Link>
          ) : null}
        </div>

        {!paymentsOn ? (
          <p className="pay-beta-note">
            {isEn
              ? "Beta access, with no charge. In this phase, the reading and the chat open without payment."
              : "Acesso beta sem cobrança. Nesta fase, a avaliação e o chat abrem sem pagamento."}
          </p>
        ) : null}

        {orphanPayments.length > 0 ? (
          <div className="dash-leituras__orphan" role="status">
            <p className="dash-leituras__orphan-title">
              {isEn
                ? `You have ${orphanPayments.length === 1 ? "1 paid reading" : `${orphanPayments.length} paid readings`} waiting for a photo`
                : `Você tem ${orphanPayments.length === 1 ? "1 análise paga" : `${orphanPayments.length} análises pagas`} aguardando foto`}
            </p>
            <p className="dash-leituras__orphan-text">
              {isEn
                ? "Your payment is already confirmed. Send your photo to use your credit — no need to pay again."
                : "O pagamento já foi confirmado. Envie a foto para consumir o crédito — não é preciso pagar de novo."}
            </p>
            <ul className="dash-leituras__orphan-list">
              {orphanPayments.map((o) => (
                <li key={o.id}>
                  <Link
                    href={`/analyze?orderId=${o.id}`}
                    className="btn btn-primary"
                  >
                    {isEn ? "Continue reading" : "Continuar análise"}
                    {o.paidAt
                      ? isEn
                        ? ` · paid on ${new Date(o.paidAt).toLocaleDateString(dateLocale)}`
                        : ` · paga em ${new Date(o.paidAt).toLocaleDateString(dateLocale)}`
                      : ""}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {analyses.length === 0 ? (
          <div className="dash-leituras__empty">
            <p className="dash-leituras__empty-kicker">
              {isEn ? "First palette" : "Primeira cartela"}
            </p>
            <h2 className="dash-leituras__empty-title">
              {isEn
                ? "No palettes here yet."
                : "Ainda não há cartelas por aqui."}
            </h2>
            <p className="dash-leituras__empty-text">
              {isEn
                ? "Send a photo in natural light at no charge so we can check its quality and prepare your color palette."
                : "Envie uma foto com boa luz natural gratuitamente para conferirmos a qualidade e preparar sua cartela de cores."}
            </p>
            <Link href="/analyze" className="btn btn-primary dash-leituras__cta">
              {isEn ? "Send my photo" : "Enviar minha foto"}
            </Link>
          </div>
        ) : (
          <ul className="dash-leituras__list">
            {analyses.map((a) => {
              const unlocked = !paymentsOn || unlockedIds.has(a.id);
              const needsRetake = !unlocked && photoNeedsRetake(a.photoQuality);
              const season = a.overrideSeason ?? a.season;
              const seasonTitle = season
                ? isEn
                  ? season.nameEn
                  : season.namePt
                : null;
              const title = unlocked
                ? seasonTitle || (isEn ? "Reading in progress" : "Leitura em andamento")
                : needsRetake
                  ? isEn
                    ? "Photo needs different light"
                    : "Foto precisa de ajuste"
                  : isEn
                    ? "Palette ready to unlock"
                    : "Cartela pronta para liberar";
              const ctx = a.context ? contextLabel[a.context] || a.context : null;
              const swatches = unlocked
                ? extractDashboardSwatches(a.recommendations, season?.useColors)
                : [];
              const badgeText = unlocked
                ? isEn
                  ? "Open →"
                  : "Abrir →"
                : needsRetake
                  ? isEn
                    ? "Replace photo →"
                    : "Trocar foto →"
                  : isEn
                    ? `Unlock · ${paymentsCfg.analysisPriceLabel}`
                    : `Liberar · ${paymentsCfg.analysisPriceLabel}`;

              return (
                <li key={a.id} className="dash-leituras__item">
                  <Link href={`/analyses/${a.id}`} className="dash-leituras__card">
                    <div className="dash-leituras__card-main">
                      <div className="dash-leituras__thumb">
                        <ResilientPhoto
                          src={`/api/uploads/${a.imagePath}`}
                          alt=""
                          className="dash-leituras__thumb-img"
                          variant="thumb"
                        />
                        {!unlocked ? (
                          <span className="dash-leituras__thumb-lock" aria-hidden>
                            <Lock size={13} />
                          </span>
                        ) : null}
                      </div>

                      <div className="dash-leituras__card-body">
                        {ctx ? (
                          <span className="dash-leituras__card-ctx">{ctx}</span>
                        ) : null}
                        <p className="dash-leituras__card-title font-display">
                          {title}
                        </p>
                        <p className="dash-leituras__card-meta">
                          {new Date(a.createdAt).toLocaleDateString(dateLocale, {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })}
                          {unlocked ? (
                            <>
                              {" · "}
                              {statusLabel[a.status] || a.status}
                              {a.consultantApproved && a.status !== "APPROVED"
                                ? isEn
                                  ? " · Confirmed by your specialist"
                                  : " · Validada pela sua consultora"
                                : ""}
                              {a.status === "PENDING"
                                ? isEn
                                  ? " · usually takes a few minutes"
                                  : " · em geral leva poucos minutos"
                                : ""}
                            </>
                          ) : needsRetake ? (
                            isEn
                              ? " · Send another photo at no charge"
                              : " · Envie outra foto sem custo antes de pagar"
                          ) : isEn ? (
                            " · Photo cleared — open to preview and unlock"
                          ) : (
                            " · Foto conferida — abra para ver a prévia e liberar"
                          )}
                        </p>

                        {unlocked && swatches.length > 0 ? (
                          <div
                            className="dash-leituras__swatches"
                            aria-label={
                              isEn
                                ? "Palette sample tones"
                                : "Amostra das cores da cartela"
                            }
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
                            {isEn
                              ? "Palette ready to unlock"
                              : "Cartela pronta aguardando liberação"}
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
