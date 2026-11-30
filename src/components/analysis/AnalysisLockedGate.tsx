"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock, Sparkles } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { PaymentCheckout } from "@/components/payments/PaymentCheckout";
import { ResilientPhoto } from "@/components/ui/ResilientPhoto";
import type { PaywallTeaser } from "@/lib/analysis/result-view-data";
import type { MarketPricingSummary } from "@/lib/payments/config";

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
  markets,
  teaser,
}: Props) {
  const router = useRouter();
  const { currency, isEn } = useI18n();
  const activePriceLabel = markets?.[currency]?.analysisPriceLabel ?? priceLabel;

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
                Your photo was cleared. The full reading, your palette, and 3
                days of chat with your specialist are{" "}
                <strong>{activePriceLabel}</strong>.
              </>
            ) : (
              <>
                A foto foi conferida. A avaliação completa, a cartela e 3 dias
                de chat com a sua consultora saem por{" "}
                <strong>{activePriceLabel}</strong>.
              </>
            )}
          </p>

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

            <div className="pay-teaser__swatches">
              {sampleColors.map((hex, idx) => (
                <div
                  key={`${hex}-${idx}`}
                  className="pay-teaser__swatch pay-teaser__swatch--open"
                  style={{ background: hex }}
                  title={hex}
                >
                  <span className="pay-teaser__swatch-tag">
                    {isEn ? "Sample" : "Amostra"}
                  </span>
                </div>
              ))}
              {Array.from({ length: Math.min(lockedCount, 9) }).map((_, i) => (
                <div
                  key={`locked-${i}`}
                  className="pay-teaser__swatch pay-teaser__swatch--locked"
                  style={{
                    background:
                      LOCKED_PLACEHOLDER_TONES[
                        i % LOCKED_PLACEHOLDER_TONES.length
                      ],
                  }}
                  aria-label={
                    isEn
                      ? "Palette tone still covered"
                      : "Tom da cartela ainda reservado"
                  }
                >
                  <Lock size={13} aria-hidden />
                </div>
              ))}
            </div>

            <p className="pay-teaser__caption">
              {isEn
                ? `${sampleColors.length || 3} tones in view. The rest of the palette, your season, and the full plan wait to be unlocked.`
                : `${sampleColors.length || 3} tons em amostra. O restante da cartela, a sua estação e o plano completo esperam a liberação.`}
            </p>
          </div>

          <ul className="pay-gate__list">
            <li>
              {isEn
                ? "Your season among the 12 palettes"
                : "Sua estação entre as 12 cartelas"}
            </li>
            <li>
              {isEn
                ? "Temperature, value, chroma, and contrast"
                : "Temperatura, valor, croma e contraste"}
            </li>
            <li>
              {isEn
                ? "The full palette, with tones for near the face and tones that sit better farther away"
                : "A cartela completa, com tons para perto do rosto e tons que ficam melhor mais longe"}
            </li>
            <li>
              {isEn
                ? "Direction for makeup, hair, clothes, and skin, with your specialist"
                : "Orientações de maquiagem, cabelo, roupa e pele, com a consultora"}
            </li>
            <li>
              {isEn
                ? "3 days (72 hours) of 1-on-1 chat with your specialist, counted from payment confirmation"
                : "3 dias (72 horas) de chat individual com a consultora, contados a partir da confirmação do pagamento"}
            </li>
          </ul>

          <PaymentCheckout
            sku="ANALYSIS"
            analysisId={analysisId}
            title={
              isEn
                ? `Unlock the reading and palette — ${activePriceLabel}`
                : `Liberar avaliação e cartela — ${activePriceLabel}`
            }
            onPaid={() => {
              router.refresh();
            }}
          />

          <p className="pay-gate__retake-hint">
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
