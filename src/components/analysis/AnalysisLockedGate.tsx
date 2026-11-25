"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock, Sparkles } from "lucide-react";
import { PaymentCheckout } from "@/components/payments/PaymentCheckout";
import { ResilientPhoto } from "@/components/ui/ResilientPhoto";
import type { PaywallTeaser } from "@/lib/analysis/result-view-data";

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
  teaser?: PaywallTeaser | null;
};

export function AnalysisLockedGate({
  analysisId,
  photoUrl,
  mode,
  failedTips,
  priceLabel,
  teaser,
}: Props) {
  const router = useRouter();

  if (mode === "needs_retake") {
    return (
      <section className="shell pay-gate" aria-labelledby="retake-heading">
        <div className="pay-gate__card">
          <div className="pay-gate__media">
            <ResilientPhoto
              src={photoUrl}
              alt="Foto enviada para validação"
              className="pay-gate__photo"
              variant="portrait"
            />
          </div>
          <div className="pay-gate__body">
            <p className="pay-gate__eyebrow pay-gate__eyebrow--warn">
              Troca gratuita de foto
            </p>
            <h1 id="retake-heading" className="font-display pay-gate__title">
              Esta foto precisa de ajuste antes da cobrança
            </h1>
            <p className="pay-gate__lead">
              Não cobramos nada quando a foto não tem luz ou enquadramento
              suficientes para uma leitura fiel. Envie outra foto gratuitamente
              seguindo as dicas abaixo.
            </p>
            {failedTips.length > 0 ? (
              <ul className="pay-gate__list">
                {failedTips.map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ul>
            ) : (
              <ul className="pay-gate__list">
                <li>Prefira luz natural de frente (próximo a uma janela).</li>
                <li>Deixe o rosto centralizado, sem sombras fortes ou filtros.</li>
              </ul>
            )}
            <div className="pay-gate__actions">
              <Link href="/analyze" className="btn btn-primary">
                Enviar outra foto gratuitamente
              </Link>
              <Link href="/dashboard" className="btn btn-ghost">
                Voltar para minhas cartelas
              </Link>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const sampleColors = teaser?.sampleColors ?? [];
  const lockedCount = teaser?.lockedCount ?? 10;
  const hasSummaryMeta = Boolean(
    teaser?.undertoneSummary ||
      teaser?.confidenceBand ||
      teaser?.confidencePercent != null,
  );

  return (
    <section className="shell pay-gate" aria-labelledby="locked-heading">
      <div className="pay-gate__card">
        <div className="pay-gate__media">
          <ResilientPhoto
            src={photoUrl}
            alt="Foto validada para análise"
            className="pay-gate__photo"
            variant="portrait"
          />
          <span className="pay-gate__badge">Foto aprovada</span>
        </div>
        <div className="pay-gate__body">
          <p className="pay-gate__eyebrow">Leitura pronta</p>
          <h1 id="locked-heading" className="font-display pay-gate__title">
            Sua cartela foi gerada e está pronta para liberação
          </h1>
          <p className="pay-gate__lead">
            Validamos sua foto com sucesso. Desbloqueie o laudo completo por{" "}
            <strong>{priceLabel}</strong> (pagamento único):
          </p>

          <div className="pay-teaser" aria-label="Prévia visual da cartela gerada">
            <div className="pay-teaser__head">
              <span className="pay-teaser__title">
                <Sparkles size={14} aria-hidden />
                Prévia da sua paleta
              </span>
              <span className="pay-teaser__hidden-season">
                <Lock size={12} aria-hidden />
                Estação bloqueada
              </span>
            </div>

            {hasSummaryMeta ? (
              <div className="pay-teaser__meta">
                {teaser?.undertoneSummary ? (
                  <span className="pay-teaser__pill">
                    Subtom: <strong>{teaser.undertoneSummary}</strong>
                  </span>
                ) : null}
                {teaser?.confidencePercent != null || teaser?.confidenceBand ? (
                  <span className="pay-teaser__pill">
                    Certeza:{" "}
                    <strong>
                      {teaser?.confidencePercent != null
                        ? `${teaser.confidencePercent}%`
                        : ""}
                      {teaser?.confidencePercent != null && teaser?.confidenceBand
                        ? " · "
                        : ""}
                      {teaser?.confidenceBand || ""}
                    </strong>
                  </span>
                ) : null}
              </div>
            ) : null}

            <div className="pay-teaser__grid">
              {sampleColors.map((hex, idx) => (
                <div
                  key={`${hex}-${idx}`}
                  className="pay-teaser__swatch pay-teaser__swatch--open"
                >
                  <span
                    className="pay-teaser__swatch-fill"
                    style={{ background: hex }}
                    aria-hidden
                  />
                  <span className="pay-teaser__swatch-meta">
                    <span className="pay-teaser__swatch-tag">Amostra</span>
                    <span className="pay-teaser__swatch-hex">{hex}</span>
                  </span>
                </div>
              ))}

              {Array.from({ length: lockedCount }).map((_, idx) => (
                <div
                  key={`locked-${idx}`}
                  className="pay-teaser__swatch pay-teaser__swatch--locked"
                  aria-label="Cor bloqueada da cartela"
                >
                  <span
                    className="pay-teaser__swatch-blur"
                    style={{
                      background:
                        LOCKED_PLACEHOLDER_TONES[
                          idx % LOCKED_PLACEHOLDER_TONES.length
                        ],
                    }}
                    aria-hidden
                  />
                  <span className="pay-teaser__swatch-lock" aria-hidden>
                    <Lock size={14} />
                  </span>
                </div>
              ))}
            </div>

            <p className="pay-teaser__caption">
              {sampleColors.length > 0
                ? `${sampleColors.length} ${sampleColors.length === 1 ? "cor real liberada" : "cores reais liberadas"} como amostra · mais ${lockedCount} tons, sua estação pessoal e o plano completo esperando liberação.`
                : `${lockedCount} tons da sua paleta, sua estação pessoal e o plano completo esperando liberação.`}
            </p>
          </div>

          <ul className="pay-gate__list">
            <li>Sua estação pessoal entre as 12 cartelas de colorimetria</li>
            <li>Eixos detalhados: temperatura, valor, croma e contraste</li>
            <li>Paleta completa de cores para usar e cores para evitar</li>
            <li>Orientações práticas para maquiagem, cabelo, estilo e pele</li>
            <li>7 dias de chat particular com a consultora inclusos</li>
          </ul>

          <PaymentCheckout
            sku="ANALYSIS"
            analysisId={analysisId}
            title={`Liberar cartela completa — ${priceLabel}`}
            onPaid={() => router.refresh()}
          />

          <p className="pay-gate__retake-link">
            Quer tentar com outra foto antes de pagar?{" "}
            <Link href="/analyze">Enviar outra foto gratuitamente</Link>
          </p>
        </div>
      </div>
    </section>
  );
}
