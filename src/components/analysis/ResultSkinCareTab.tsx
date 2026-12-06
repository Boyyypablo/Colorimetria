"use client";

import { motion } from "motion/react";
import { ROLE_LABEL } from "./useAnalysisResultView";
import type { AnalysisResultVM } from "./useAnalysisResultView";

/** Capítulo "Cuidados": correção de pele. */
export function ResultSkinCareTab({
  vm,
  skinCorrection,
}: {
  vm: AnalysisResultVM;
  skinCorrection: NonNullable<AnalysisResultVM["props"]["skinCorrection"]>;
}) {
  const { direction, props } = vm;

  return (
    <motion.div
      key="cuidados"
      id="panel-cuidados"
      role="tabpanel"
      aria-labelledby="tab-cuidados"
      className="ar-window ar-body"
      initial={{ opacity: 0, x: direction * 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: direction * -24 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
    >
      <section id="cuidados" className="ar-section">
        <div className="ar-section__head">
          <h2 className="ar-section__title">Cuidados com a pele</h2>
          <span className="ar-section__label">Recomendações</span>
        </div>
        <p className="ar-care-intro">{skinCorrection.intro}</p>
        <div className="ar-care-list">
          {skinCorrection.items.map((item, i) => (
            <motion.div
              key={`${item.hex}-${i}`}
              className="ar-care-item"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.28,
                delay: i * 0.055,
                ease: [0.22, 1, 0.36, 1],
              }}
              whileHover={{ y: -2 }}
            >
              <div
                className="ar-care-item__dot"
                style={{ background: item.hex }}
              />
              <div className="ar-care-item__copy">
                <div className="ar-care-item__head">
                  <p className="ar-care-item__name">{item.label}</p>
                  <span className="ar-care-item__hex">{item.hex}</span>
                  <span className="ar-care-item__role">
                    {ROLE_LABEL[item.role] || item.role}
                  </span>
                </div>
                <p className="ar-care-item__why">{item.why}</p>
              </div>
            </motion.div>
          ))}
        </div>
        {props.ethicalNote && (
          <p className="ar-care-note">{props.ethicalNote}</p>
        )}
      </section>
    </motion.div>
  );
}
