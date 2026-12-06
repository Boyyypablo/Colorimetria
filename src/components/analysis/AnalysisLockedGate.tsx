"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Lock, ShieldCheck, Sparkles } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { AxisGlossary } from "@/components/analysis/AxisGlossary";
import { PaymentCheckout } from "@/components/payments/PaymentCheckout";
import { ResilientPhoto } from "@/components/ui/ResilientPhoto";
import type { PaywallTeaser } from "@/lib/analysis/result-view-data";
import { resolveColorName } from "@/lib/color/color-names";
import type { MarketPricingSummary } from "@/lib/payments/config";
import {
  CHAT_WINDOW_DAYS,
  CONSULTANT_RESPONSE_HOURS,
  PREMIUM_CHAT_DAYS,
  PREMIUM_VIDEO_CALL_MINUTES,
} from "@/lib/desk/chat-plans";

const LOCKED_PLACEHOLDER_TONES = [
  "#c99b84",
  "#8f7a68",
  "#b58a76",
  "#7c8d7f",
  "#d4b39a",
  "#9c6b58",
  "#6b5a4d",
  "#bfa18d",
  "#8e7266",
  "#a68b74",
];

type Props = {
  analysisId: string;
  photoUrl: string;
  mode: "needs_retake" | "payment_required";
  failedTips: string[];
  priceLabel: string;
  renewalPriceLabel?: string;
  goalLabels?: string[];
  markets?: {
    BRL: MarketPricingSummary;
    USD: MarketPricingSummary;
  };
  teaser?: PaywallTeaser | null;
};

export function AnalysisLockedGate({
  analysisId,
  photoUrl,
  mode,
  failedTips,
  priceLabel,
  renewalPriceLabel,
  goalLabels = [],
  markets,
  teaser,
}: Props) {
  const router = useRouter();
  const { currency, isEn } = useI18n();
  const activePriceLabel = markets?.[currency]?.analysisPriceLabel ?? priceLabel;
  const activeRenewalPriceLabel =
    markets?.[currency]?.chatExtensionPriceLabel ??
    renewalPriceLabel ??
    "";
  const activeListPriceLabel = markets?.[currency]?.analysisListPriceLabel ?? null;
  const activePremiumPriceLabel = markets?.[currency]?.premiumPriceLabel ?? "";
  const [plan, setPlan] = useState<"ANALYSIS" | "PREMIUM">("ANALYSIS");

  if (mode === "needs_retake") {
    return (
      <section className="shell pay-gate" aria-labelledby="retake-heading">
        <div className="pay-gate__card">
          <div className="pay-gate__media">
            <ResilientPhoto
              src={photoUrl}
              alt={
                isEn
                  ? "Photo submitted for review"
                  : "Foto enviada para conferência"
              }
              className="pay-gate__photo"
              variant="portrait"
            />
          </div>
          <div className="pay-gate__body">
            <p className="pay-gate__eyebrow pay-gate__eyebrow--warn">
              {isEn ? "A new photo, at no charge" : "Troca de foto sem cobrança"}
            </p>
            <h1 id="retake-heading" className="font-display pay-gate__title">
              {isEn
                ? "This photo needs different light before any charge"
                : "Esta foto precisa de outra luz antes da cobrança"}
            </h1>
            <p className="pay-gate__lead">
              {isEn
                ? "There is no charge when the light or the framing is not enough for a faithful reading. Send another photo, at no cost, using the notes below."
                : "Não há cobrança quando a luz ou o enquadramento não bastam para uma leitura fiel. Envie outra foto, sem pagar, com as dicas abaixo."}
            </p>
            {failedTips.length > 0 && !isEn ? (
              <ul className="pay-gate__list">
                {failedTips.map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ul>
            ) : (
              <ul className="pay-gate__list">
                <li>
                  {isEn
                    ? "Natural light from the front, near a window, works best."
                    : "Prefira luz natural de frente, perto de uma janela."}
                </li>
                <li>
                  {isEn
                    ? "Keep your face centered, without a hard shadow or a filter."
                    : "Deixe o rosto centralizado, sem sombra forte e sem filtro."}
                </li>
              </ul>
            )}
            <div className="pay-gate__actions">
              <Link href="/analyze" className="btn btn-primary">
                {isEn
                  ? "Send another photo, at no charge"
                  : "Enviar outra foto, sem cobrança"}
              </Link>
              <Link href="/dashboard" className="btn btn-ghost">
                {isEn ? "Back to my palettes" : "Voltar para minhas cartelas"}
              </Link>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const sampleColors = teaser?.sampleColors ?? [];
  const lockedCount = teaser?.lockedCount ?? 10;
  const visibleGoals = goalLabels.slice(0, 4);

  return (
    <section className="shell pay-gate" aria-labelledby="locked-heading">
      <div className="pay-gate__card">
        <div className="pay-gate__media">
          <ResilientPhoto
            src={photoUrl}
            alt={isEn ? "Cleared portrait photo" : "Foto conferida para análise"}
            className="pay-gate__photo"
            variant="portrait"
          />
          <span className="pay-gate__badge">
            {isEn ? "Photo cleared" : "Foto conferida"}
          </span>
        </div>
        <div className="pay-gate__body">
          <p className="pay-gate__eyebrow">
            {isEn ? "Reading ready" : "Leitura pronta"}
          </p>
          <h1 id="locked-heading" className="font-display pay-gate__title">
            {isEn
              ? "Your palette is ready to unlock"
              : "Sua cartela está pronta para liberar"}
          </h1>
          <p className="pay-gate__lead">
            {isEn ? (
              <>
                Your photo passed our lighting check. Unlock your full reading,
                12-season palette, shopping tools and {CHAT_WINDOW_DAYS} days of
                consultant chat for a one-time payment of{" "}
                <strong>{activePriceLabel}</strong>.
              </>
            ) : (
              <>
                Sua foto passou na conferência de luz. Libere a avaliação
                completa, sua cartela nas 12 estações, as ferramentas de compra e{" "}
                {CHAT_WINDOW_DAYS} dias de chat com consultora por um pagamento
                único de <strong>{activePriceLabel}</strong>.
              </>
            )}
          </p>

          <ul
            className="pay-gate__trust-strip"
            aria-label={isEn ? "Purchase guarantees" : "Garantias"}
          >
            <li>
              <ShieldCheck size={14} aria-hidden />
              <span>{isEn ? "One-time · No subscription" : "Pagamento único · Sem assinatura"}</span>
            </li>
            <li>
              <Check size={14} aria-hidden />
              <span>{isEn ? "Photo verified first" : "Foto conferida antes de pagar"}</span>
            </li>
            <li>
              <Check size={14} aria-hidden />
              <span>{isEn ? `${CHAT_WINDOW_DAYS} days of consultant chat` : `${CHAT_WINDOW_DAYS} dias de chat com consultora`}</span>
            </li>
          </ul>

          {visibleGoals.length > 0 ? (
            <div className="pay-gate__goals" aria-label={isEn ? "Prepared for your goals" : "Preparada para seus objetivos"}>
              <span className="pay-gate__goals-label">
                {isEn ? "Tailored for:" : "Preparada para:"}
              </span>
              {visibleGoals.map((goal) => (
                <span key={goal} className="pay-gate__goal-pill">
                  {goal}
                </span>
              ))}
            </div>
          ) : null}

          <div
            className="pay-teaser"
            aria-label={
              isEn
                ? "Visual preview of your palette"
                : "Prévia visual da cartela gerada"
            }
          >
            <div className="pay-teaser__head">
              <span className="pay-teaser__title">
                <Sparkles size={14} aria-hidden />
                {isEn ? "A glimpse of your palette" : "Prévia da sua paleta"}
              </span>
              <span className="pay-teaser__hidden-season">
                <Lock size={12} aria-hidden />
                {isEn ? "Season still covered" : "Estação reservada"}
              </span>
            </div>

            {teaser?.undertoneSummary ? (
              <div className="pay-teaser__meta">
                <span className="pay-teaser__pill">
                  {isEn ? "Undertone:" : "Subtom:"}{" "}
                  <strong>{teaser.undertoneSummary}</strong>
                </span>
              </div>
            ) : null}

            <div className="pay-teaser__grid">
              {sampleColors.map((hex, idx) => (
                <div
                  key={`${hex}-${idx}`}
                  className="pay-teaser__swatch pay-teaser__swatch--open"
                  title={hex}
                >
                  <span
                    className="pay-teaser__swatch-fill"
                    style={{ background: hex }}
                    aria-hidden
                  />
                  <span className="pay-teaser__swatch-meta">
                    <span className="pay-teaser__swatch-tag">
                      {isEn ? "Sample" : "Amostra"}
                    </span>
                    <span className="pay-teaser__swatch-hex">
                      {resolveColorName(hex)}
                    </span>
                  </span>
                </div>
              ))}
              {Array.from({ length: Math.min(lockedCount, 10) }).map((_, i) => (
                <div
                  key={`locked-${i}`}
                  className="pay-teaser__swatch pay-teaser__swatch--locked"
                  aria-label={
                    isEn
                      ? "Palette tone still covered"
                      : "Tom da cartela ainda reservado"
                  }
                >
                  <span
                    className="pay-teaser__swatch-blur"
                    style={{
                      background:
                        LOCKED_PLACEHOLDER_TONES[
                          i % LOCKED_PLACEHOLDER_TONES.length
                        ],
                    }}
                    aria-hidden
                  />
                  <span className="pay-teaser__swatch-lock" aria-hidden>
                    <Lock size={13} />
                  </span>
                </div>
              ))}
            </div>

            <p className="pay-teaser__caption">
              {isEn
                ? `${sampleColors.length || 2} real tones unlocked in preview. The remaining ${lockedCount} tones, your season, and shopping tools open right after confirmation.`
                : `${sampleColors.length || 2} tons reais em amostra. Os outros ${lockedCount} tons, sua estação e as ferramentas de compra abrem assim que o pagamento confirmar.`}
            </p>
          </div>

          <div
            className="pay-gate__tiers pay-gate__tiers--plans"
            role="radiogroup"
            aria-label={isEn ? "Choose your plan" : "Escolha seu plano"}
          >
            <button
              type="button"
              role="radio"
              aria-checked={plan === "ANALYSIS"}
              className={`pay-gate__tier pay-gate__tier--plan${plan === "ANALYSIS" ? " pay-gate__tier--now" : ""}`}
              onClick={() => setPlan("ANALYSIS")}
            >
              <div className="pay-gate__tier-head">
                <span className="pay-gate__tier-tag">
                  {isEn ? "Essential" : "Essencial"}
                </span>
                <span className="pay-gate__tier-prices">
                  {activeListPriceLabel ? (
                    <s className="pay-gate__tier-list">{activeListPriceLabel}</s>
                  ) : null}
                  <strong className="pay-gate__tier-price">
                    {activePriceLabel}
                  </strong>
                </span>
              </div>
              {activeListPriceLabel ? (
                <span className="pay-gate__tier-badge">
                  {isEn ? "Launch price" : "Preço de lançamento"}
                </span>
              ) : null}
              <ul className="pay-gate__list">
                <li>
                  {isEn
                    ? "Your season among the 12 palettes + undertone, depth, chroma & contrast"
                    : "Sua estação entre as 12 cartelas + temperatura, valor, croma e contraste"}
                </li>
                <li>
                  {isEn
                    ? "Interactive mirror, pocket palette, “Does it match?” checker and outfits"
                    : "Espelho interativo, cartela de bolso, “Combina comigo?” e looks montados"}
                </li>
                <li>
                  {isEn
                    ? `${CHAT_WINDOW_DAYS} days of chat with a human consultant · replies within ${CONSULTANT_RESPONSE_HOURS}h`
                    : `${CHAT_WINDOW_DAYS} dias de chat com consultora humana · resposta em até ${CONSULTANT_RESPONSE_HOURS}h`}
                </li>
              </ul>
            </button>

            {activePremiumPriceLabel ? (
              <button
                type="button"
                role="radio"
                aria-checked={plan === "PREMIUM"}
                className={`pay-gate__tier pay-gate__tier--plan${plan === "PREMIUM" ? " pay-gate__tier--now" : ""}`}
                onClick={() => setPlan("PREMIUM")}
              >
                <div className="pay-gate__tier-head">
                  <span className="pay-gate__tier-tag">Premium</span>
                  <strong className="pay-gate__tier-price">
                    {activePremiumPriceLabel}
                  </strong>
                </div>
                <ul className="pay-gate__list">
                  <li>{isEn ? "Everything in Essential" : "Tudo do Essencial"}</li>
                  <li>
                    {isEn
                      ? `${PREMIUM_VIDEO_CALL_MINUTES}-minute video call with your consultant`
                      : `Videochamada de ${PREMIUM_VIDEO_CALL_MINUTES} min com a consultora`}
                  </li>
                  <li>
                    {isEn
                      ? `${PREMIUM_CHAT_DAYS} days of chat + re-analysis guarantee`
                      : `${PREMIUM_CHAT_DAYS} dias de chat + garantia de reanálise`}
                  </li>
                </ul>
              </button>
            ) : null}
          </div>

          {activeRenewalPriceLabel ? (
            <p className="pay-gate__tier-desc pay-gate__tier-desc--note">
              {isEn
                ? `Need more time later? Add ${CHAT_WINDOW_DAYS} more days of chat for ${activeRenewalPriceLabel}, no subscription.`
                : `Precisa de mais tempo depois? Some mais ${CHAT_WINDOW_DAYS} dias de chat por ${activeRenewalPriceLabel}, sem assinatura.`}
            </p>
          ) : null}

          <AxisGlossary locale={isEn ? "en" : "pt"} variant="compact" />

          <PaymentCheckout
            key={plan}
            sku={plan}
            analysisId={analysisId}
            compact
            onPaid={() => {
              router.refresh();
            }}
          />

          <p className="pay-gate__retake-link">
            {isEn
              ? "Want another photo before you pay? "
              : "Quer outra foto antes de pagar? "}
            <Link href="/analyze">
              {isEn
                ? "Send another photo, at no charge"
                : "Enviar outra foto, sem cobrança"}
            </Link>
            .
          </p>
        </div>
      </div>
    </section>
  );
}
