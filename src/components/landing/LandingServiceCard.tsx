import Image from "next/image";
import { LANDING_IMAGE_QUALITY } from "@/lib/landing-images";

type Props = {
  title: string;
  desc: string;
  img: string;
  alt?: string;
  sizes?: string;
};

/**
 * Artigo editorial de serviço da Landing V2 (sem caixa/borda de card):
 * foto com aspect-ratio controlado por CSS, linha divisória e legenda alinhada à esquerda.
 * Hover de escala interna (1,03 em 220ms) é controlado via CSS apenas em ponteiro fino.
 */
export function LandingServiceCard({
  title,
  desc,
  img,
  alt = "",
  sizes = "(max-width: 719px) 100vw, (max-width: 1023px) 50vw, 50vw",
}: Props) {
  return (
    <article className="lp-v2-service">
      <div className="lp-v2-service__media">
        <Image
          src={img}
          alt={alt}
          fill
          quality={LANDING_IMAGE_QUALITY}
          className="object-cover"
          sizes={sizes}
        />
      </div>
      <div className="lp-v2-service__body">
        <h3 className="lp-v2-service__title">{title}</h3>
        <p className="lp-v2-service__desc">{desc}</p>
      </div>
    </article>
  );
}
