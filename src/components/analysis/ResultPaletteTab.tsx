"use client";

import { motion } from "motion/react";
import { Bookmark, Pipette } from "lucide-react";
import {
  PaletteStudio,
  preloadMatchChecker,
  preloadPocketCard,
} from "./useAnalysisResultView";
import type { AnalysisResultVM } from "./useAnalysisResultView";

/** Capítulo "Paleta": cores para usar e evitar. */
export function ResultPaletteTab({ vm }: { vm: AnalysisResultVM }) {
  const {
    direction,
    isEn,
    matcherTriggerRef,
    paletteUse,
    pocketCardData,
    pocketTriggerRef,
    props,
    setMatcherOpen,
    setPocketOpen,
  } = vm;

  return (
    <motion.div
      key="paleta"
      id="panel-paleta"
      role="tabpanel"
      aria-labelledby="tab-paleta"
      className="ar-window ar-body"
      initial={{ opacity: 0, x: direction * 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: direction * -24 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
    >
      <section id="paleta" className="ar-section">
        <div className="ar-section__head">
          <h2 className="ar-section__title">
            {isEn ? "Color palette" : "Paleta de cores"}
          </h2>
          <span className="ar-section__label">
            {isEn ? "Interactive studio" : "Estúdio interativo"}
          </span>
        </div>

        <div className="p2-palette-cards">
          <article className="p2-tool-card">
            <div className="p2-tool-card__body">
              <span className="p2-tool-card__icon" aria-hidden>
                <Bookmark size={18} />
              </span>
              <h3 className="p2-tool-card__title font-display">
                {isEn ? "Pocket palette" : "Cartela de bolso"}
              </h3>
              <p className="p2-tool-card__desc">
                {pocketCardData
                  ? isEn
                    ? "Take your favorite tones with you when shopping or getting dressed."
                    : "Leve suas cores favoritas para as compras e para o dia a dia."
                  : isEn
                    ? "Your pocket palette appears here once your colors are ready."
                    : "Sua cartela de bolso aparece aqui quando suas cores estiverem disponíveis."}
              </p>
            </div>
            {pocketCardData ? (
              <button
                ref={pocketTriggerRef}
                type="button"
                className="p2-btn p2-btn--primary"
                onClick={() => setPocketOpen(true)}
                onPointerEnter={preloadPocketCard}
                onFocus={preloadPocketCard}
              >
                {isEn ? "Open pocket palette" : "Abrir cartela de bolso"}
              </button>
            ) : null}
          </article>

          <article className="p2-tool-card">
            <div className="p2-tool-card__body">
              <span className="p2-tool-card__icon" aria-hidden>
                <Pipette size={18} />
              </span>
              <h3 className="p2-tool-card__title font-display">
                {isEn ? "Does it match?" : "Combina comigo?"}
              </h3>
              <p className="p2-tool-card__desc">
                {isEn
                  ? "Compare the tone of a garment or lipstick against your palette."
                  : "Compare a cor de uma roupa ou de um batom com a sua cartela."}
              </p>
            </div>
            <button
              ref={matcherTriggerRef}
              type="button"
              className="p2-btn p2-btn--secondary"
              onClick={() => setMatcherOpen(true)}
              onPointerEnter={preloadMatchChecker}
              onFocus={preloadMatchChecker}
            >
              {isEn ? "Test a tone" : "Testar uma cor"}
            </button>
          </article>
        </div>

        <PaletteStudio
          analysisId={props.analysisId}
          photoUrl={props.photoUrl}
          seasonName={props.seasonName}
          useColors={paletteUse}
          avoidColors={props.avoidColors}
        />
      </section>
    </motion.div>
  );
}
