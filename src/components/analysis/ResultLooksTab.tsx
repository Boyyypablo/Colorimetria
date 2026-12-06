"use client";

import { motion } from "motion/react";
import { Briefcase, Coffee, Heart, MoonStar } from "lucide-react";
import { OCCASION_LABEL, OutfitCard } from "@/components/analysis/OutfitCard";
import { normalizeFavoriteId } from "@/lib/analysis/favorites";
import { OCCASIONS, type Occasion } from "@/lib/wardrobe/outfits";
import type { AnalysisResultVM } from "./useAnalysisResultView";

const OCCASION_ICON: Record<Occasion, typeof Briefcase> = {
  trabalho: Briefcase,
  casual: Coffee,
  noite: MoonStar,
};

/** Capítulo "Looks": looks montados pela leitura (contraste, croma, cartela). */
export function ResultLooksTab({ vm }: { vm: AnalysisResultVM }) {
  const {
    direction,
    favoriteLookSet,
    isEn,
    looksFilter,
    outfits,
    setLooksFilter,
    toggleLookFavorite,
  } = vm;
  const lang = isEn ? "en" : "pt";

  const isFav = (id: string) => favoriteLookSet.has(normalizeFavoriteId(id));
  const planLooks = outfits.looks.filter((l) => l.source === "plan");
  const autoLooks = outfits.looks.filter((l) => l.source === "auto");
  const favCount = outfits.looks.filter((l) => isFav(l.id)).length;

  const visible =
    looksFilter === "favorites"
      ? outfits.looks.filter((l) => isFav(l.id))
      : [...planLooks, ...autoLooks.filter((l) => l.occasion === looksFilter)];

  const contrastWord = {
    high: isEn ? "high" : "alto",
    medium: isEn ? "medium" : "médio",
    low: isEn ? "low" : "baixo",
  }[outfits.contrast];
  const rule = isEn
    ? `Your contrast is ${contrastWord} and your coloring is ${
        outfits.chroma === "bright" ? "vivid" : "soft"
      }: every look follows those two rules — a palette color near your face, a neutral base at the right lightness and one ${
        outfits.chroma === "bright" ? "vivid" : "soft"
      } accent.`
    : `Seu contraste é ${contrastWord} e sua coloração é ${
        outfits.chroma === "bright" ? "viva" : "suave"
      }: cada look segue essas duas regras — uma cor da cartela perto do rosto, um neutro de base na luz certa e um detalhe ${
        outfits.chroma === "bright" ? "vivo" : "suave"
      }.`;

  const kitItems = [
    ...outfits.kit.base.map((c) => ({
      ...c,
      label: isEn ? "Foundation" : "Base",
    })),
    ...(outfits.kit.blush ? [{ ...outfits.kit.blush, label: "Blush" }] : []),
    ...outfits.kit.metals.map((c) => ({ ...c, label: "Metal" })),
  ];

  return (
    <motion.div
      key="looks"
      id="panel-looks"
      role="tabpanel"
      aria-labelledby="tab-looks"
      className="ar-window ar-body"
      initial={{ opacity: 0, x: direction * 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: direction * -24 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
    >
      <section id="looks" className="ar-section">
        <div className="ar-section__head">
          <h2 className="ar-section__title">
            {isEn ? "Styled looks" : "Looks montados"}
          </h2>
          <span className="ar-section__label">
            {isEn ? "Built from your reading" : "Combinados pela sua leitura"}
          </span>
        </div>

        <p className="ar-outfits__rule">{rule}</p>

        <div
          className="ar-topic-filters"
          role="group"
          aria-label={
            isEn ? "Filter looks by occasion" : "Filtrar looks por ocasião"
          }
        >
          {OCCASIONS.map((occasion) => {
            const Icon = OCCASION_ICON[occasion];
            return (
              <button
                key={occasion}
                type="button"
                className={`ar-topic-filter${looksFilter === occasion ? " ar-topic-filter--on" : ""}`}
                aria-pressed={looksFilter === occasion}
                onClick={() => setLooksFilter(occasion)}
              >
                <Icon size={13} aria-hidden />
                <span>{OCCASION_LABEL[occasion][lang]}</span>
              </button>
            );
          })}
          <button
            type="button"
            className={`ar-topic-filter ar-topic-filter--fav${looksFilter === "favorites" ? " ar-topic-filter--on" : ""}`}
            aria-pressed={looksFilter === "favorites"}
            onClick={() => setLooksFilter("favorites")}
          >
            <Heart size={13} aria-hidden />
            <span>
              {isEn ? "Saved" : "Favoritos"} ({favCount})
            </span>
          </button>
        </div>

        {visible.length === 0 ? (
          <p className="ar-palette-empty">
            {isEn
              ? "Tap the heart on a look to keep it here. "
              : "Toque no coração de um look para guardá-lo aqui. "}
            <button
              type="button"
              className="ar-palette-empty__reset"
              onClick={() => setLooksFilter(outfits.defaultOccasion)}
            >
              {isEn ? "See looks" : "Ver looks"}
            </button>
          </p>
        ) : (
          <div className="ar-outfits">
            {visible.map((look, index) => (
              <OutfitCard
                key={look.id}
                look={look}
                isEn={isEn}
                index={index}
                isFav={isFav(look.id)}
                onToggleFav={() => toggleLookFavorite(look.id)}
              />
            ))}
          </div>
        )}

        {kitItems.length > 0 ? (
          <aside
            className="ar-outfits__kit"
            aria-label={isEn ? "Your everyday kit" : "Seu kit fixo"}
          >
            <h3 className="ar-outfits__kit-title">
              {isEn ? "Your everyday kit" : "Seu kit fixo"}
            </h3>
            <p className="ar-outfits__kit-hint">
              {isEn
                ? "Goes with every look above."
                : "Combina com todos os looks acima."}
            </p>
            <ul className="ar-outfits__kit-list">
              {kitItems.map((item) => (
                <li
                  key={`${item.label}-${item.hex}`}
                  className="ar-outfits__kit-item"
                >
                  <span
                    className={`ar-outfit__finish-dot${item.label === "Metal" ? " ar-outfit__finish-dot--metal" : ""}`}
                    style={{ background: item.hex }}
                    aria-hidden
                  />
                  <span className="ar-outfit__finish-copy">
                    <span className="ar-outfit__finish-label">
                      {item.label}
                    </span>
                    <span className="ar-outfit__finish-name">{item.name}</span>
                  </span>
                </li>
              ))}
            </ul>
          </aside>
        ) : null}
      </section>
    </motion.div>
  );
}
