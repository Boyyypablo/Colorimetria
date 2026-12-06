import { notFound, redirect } from "next/navigation";
import { StudioHeader } from "@/components/studio/StudioHeader";
import { AnalysisResultView } from "@/components/analysis/AnalysisResultView";
import { AnalysisLockedGate } from "@/components/analysis/AnalysisLockedGate";
import { auth } from "@/lib/auth";
import {
  buildAnalysisResultViewProps,
  buildPaywallTeaser,
} from "@/lib/analysis/result-view-data";
import { ANALYSIS_GOAL_OPTIONS, parseAnalysisGoals } from "@/lib/color/goals";
import { prisma } from "@/lib/db/prisma";
import { resolveChatAccess } from "@/lib/desk/chat-access";
import { getClientChatState } from "@/lib/desk/client-chat";
import { getServerMarket } from "@/lib/i18n/server";
import { resolveAnalysisAccess } from "@/lib/payments/access";
import { resolvePublicPaymentsConfig } from "@/lib/payments/config";

type Params = { params: Promise<{ id: string }> };

const STATUS_STYLE: Record<string, { color: string; bg: string }> = {
  PENDING: { color: "#b8a040", bg: "#fdf8e8" },
  READY: { color: "var(--lp-sage)", bg: "#eff4f1" },
  NEEDS_REVIEW: { color: "var(--lp-terracotta)", bg: "#fdf0eb" },
  APPROVED: { color: "var(--lp-sage)", bg: "#eff4f1" },
  LOCKED: { color: "var(--lp-terracotta)", bg: "#fdf0eb" },
};

export default async function AnalysisPage({ params }: Params) {
  const { id } = await params;
  // Sessão, mercado e análise em paralelo; nada é exibido antes de checar a dona.
  const [session, market, analysis] = await Promise.all([
    auth(),
    getServerMarket(),
    prisma.analysis.findUnique({
      where: { id },
      include: {
        season: true,
        overrideSeason: true,
        reviews: {
          orderBy: { createdAt: "desc" },
          take: 1,
          include: { reviewer: { select: { name: true } } },
        },
        feedbackEvents: {
          orderBy: { createdAt: "asc" },
          select: { target: true, kind: true },
        },
      },
    }),
  ]);
  if (!session?.user?.id) redirect("/login");
  const isEn = market.locale === "en";

  const statusLabelUser: Record<string, string> = isEn
    ? {
        PENDING: "Preparing",
        READY: "Ready",
        NEEDS_REVIEW: "In review",
        APPROVED: "Confirmed",
      }
    : {
        PENDING: "Em preparação",
        READY: "Pronta",
        NEEDS_REVIEW: "Em análise",
        APPROVED: "Validada",
      };

  if (!analysis) notFound();

  // Só a dona vê a cartela aqui; a equipe atende pelo app glowing-desk/.
  const isOwner = analysis.userId === session.user.id;
  if (!isOwner) redirect("/dashboard");

  // Preço, liberação e chat dependem só da análise: uma etapa em vez de três.
  // (O chat só é usado na cartela liberada; ler junto custa menos que esperar.)
  const [paymentsCfg, access, chatState, chatAccess] = await Promise.all([
    resolvePublicPaymentsConfig({
      locale: market.locale,
      currency: market.currency,
      country: market.country,
    }),
    resolveAnalysisAccess({
      analysisId: analysis.id,
      userId: analysis.userId,
      photoQuality: analysis.photoQuality,
    }),
    getClientChatState(analysis.id),
    resolveChatAccess(analysis.userId, analysis.id),
  ]);

  if (access.state !== "unlocked") {
    const quality = analysis.photoQuality as {
      failedTips?: string[];
    } | null;
    const lockedLabel =
      access.state === "needs_retake"
        ? isEn
          ? "Adjust photo"
          : "Ajustar foto"
        : isEn
          ? "Ready to unlock"
          : "Aguardando liberação";

    const teaser =
      access.state === "payment_required"
        ? buildPaywallTeaser({
            recommendations: analysis.recommendations,
            confidence: analysis.confidence,
            undertoneLabel: analysis.undertoneLabel,
          })
        : null;

    const parsedGoals = parseAnalysisGoals(analysis.goals);
    const goalLabels = ANALYSIS_GOAL_OPTIONS.filter((o) =>
      parsedGoals.includes(o.id),
    ).map((o) => o.label);

    return (
      <main className="studio">
        <StudioHeader
          backHref="/dashboard"
          backLabel={isEn ? "My palettes" : "Minhas cartelas"}
          title={isEn ? "Your reading" : "Sua leitura"}
          rightSlot={
            <div
              className="studio-header__status"
              style={{ background: STATUS_STYLE.LOCKED.bg }}
            >
              <span
                className="studio-header__status-dot"
                style={{ background: STATUS_STYLE.LOCKED.color }}
              />
              <span
                className="studio-header__status-label"
                style={{ color: STATUS_STYLE.LOCKED.color }}
              >
                {lockedLabel}
              </span>
            </div>
          }
        />
        <AnalysisLockedGate
          analysisId={analysis.id}
          photoUrl={`/api/uploads/${analysis.imagePath}`}
          mode={access.state}
          failedTips={quality?.failedTips || []}
          priceLabel={paymentsCfg.analysisPriceLabel}
          renewalPriceLabel={paymentsCfg.chatExtensionPriceLabel}
          goalLabels={goalLabels}
          markets={paymentsCfg.markets}
          teaser={teaser}
        />
      </main>
    );
  }

  const viewProps = buildAnalysisResultViewProps({
    analysis,
    isOwner: true,
    locale: market.locale,
    currency: market.currency,
    reviewPriceLabelOverride: paymentsCfg.chatExtensionPriceLabel,
    initialCare: {
      hasUnreadFromConsultant: chatState.hasUnreadFromConsultant,
      awaitingReply: chatState.awaitingReply,
      access: chatAccess,
      serverNow: chatState.serverNow,
    },
  });

  const statusStyle = STATUS_STYLE[analysis.status] ?? STATUS_STYLE.PENDING;

  return (
    <main className="studio">
      <StudioHeader
        backHref="/dashboard"
        backLabel={isEn ? "My palettes" : "Minhas cartelas"}
        title={isEn ? "Your palette" : "Sua cartela"}
        rightSlot={
          <div
            className="studio-header__status"
            style={{ background: statusStyle.bg }}
          >
            <span
              className="studio-header__status-dot"
              style={{ background: statusStyle.color }}
            />
            <span
              className="studio-header__status-label"
              style={{ color: statusStyle.color }}
            >
              {statusLabelUser[analysis.status] || analysis.status}
            </span>
          </div>
        }
      />
      <AnalysisResultView {...viewProps} />
    </main>
  );
}
