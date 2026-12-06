"use client";

import Image from "next/image";
import { useI18n } from "@/components/i18n/I18nProvider";
import { RequestReviewButton } from "@/components/ReviewActions";
import { LANDING_IMAGES, LANDING_IMAGE_QUALITY } from "@/lib/landing-images";

type Props = {
  analysisId: string;
  seasonName?: string | null;
  canRequestReview: boolean;
  alreadyInReview: boolean;
  hasConsultantNote: boolean;
  reviewPriceLabel?: string;
  paymentsEnabled?: boolean;
};

export function ConsultantReviewBanner({
  analysisId,
  seasonName,
  canRequestReview,
  alreadyInReview,
  hasConsultantNote,
  reviewPriceLabel = "R$ 49",
  paymentsEnabled = true,
}: Props) {
  const { isEn } = useI18n();

  const photos = [
    {
      src: LANDING_IMAGES.consultPortrait,
      alt: isEn
        ? "Editorial portrait in natural light"
        : "Retrato editorial com luz natural",
      className: "ar-review-banner__shot ar-review-banner__shot--portrait",
    },
    {
      src: LANDING_IMAGES.consultMakeup,
      alt: isEn ? "Close-up makeup tones" : "Maquiagem e cores em close",
      className: "ar-review-banner__shot ar-review-banner__shot--makeup",
    },
    {
      src: LANDING_IMAGES.consultColor,
      alt: isEn ? "Personal color consultation" : "Consultoria de beleza",
      className: "ar-review-banner__shot ar-review-banner__shot--color",
    },
  ] as const;

  const seasonBit = seasonName
    ? isEn
      ? ` (${seasonName})`
      : ` de ${seasonName}`
    : "";
  const lead = hasConsultantNote
    ? isEn
      ? `Want to go further with your palette${seasonBit}? Talk with your color specialist about clothes, makeup, and everyday combinations.`
      : `Quer ir além das notas da sua paleta${seasonBit}? Fale com uma consultora especialista sobre roupas, maquiagem e o que usar no dia a dia.`
    : isEn
      ? `Have a question about your palette${seasonBit}? Chat 1-on-1 with a Glowing color specialist.`
      : `Quer perguntar sobre algo da sua paleta${seasonBit}? Converse individualmente com uma das nossas consultoras especialistas.`;

  return (
    <section
      id="consultora"
      className="ar-review-banner"
      aria-labelledby="review-banner-heading"
    >
      <div className="ar-review-banner__mosaic" aria-hidden={false}>
        {photos.map((photo) => (
          <div key={photo.alt} className={photo.className}>
            <Image
              src={photo.src}
              alt={photo.alt}
              fill
              quality={LANDING_IMAGE_QUALITY}
              className="object-cover"
              sizes="(max-width: 860px) 100vw, 280px"
            />
          </div>
        ))}
      </div>
      <div className="ar-review-banner__copy">
        <p className="ar-review-banner__eyebrow">
          {isEn ? "1-on-1 Color Consultation" : "Consultoria individual"}
        </p>
        <h2 id="review-banner-heading" className="ar-review-banner__title">
          {isEn ? "Talk with your specialist" : "Fale com uma consultora"}
        </h2>
        <p className="ar-review-banner__lead">{lead}</p>
        {!hasConsultantNote ? (
          <p className="ar-review-banner__price">
            {isEn
              ? `+7 days of specialist chat · ${reviewPriceLabel}${!paymentsEnabled ? " (free in beta)" : ""}`
              : `+7 dias de chat com consultora · ${reviewPriceLabel}${!paymentsEnabled ? " (gratuita no beta)" : ""}`}
          </p>
        ) : null}
        {alreadyInReview ? (
          <p className="ar-review-banner__status">
            {isEn
              ? "Your request is with our specialists."
              : "Seu pedido já está na fila."}
          </p>
        ) : null}
        {canRequestReview ? (
          <div className="ar-review-banner__cta">
            <RequestReviewButton analysisId={analysisId} />
          </div>
        ) : null}
      </div>
    </section>
  );
}
