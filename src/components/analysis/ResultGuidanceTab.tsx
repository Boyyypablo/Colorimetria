"use client";

import { motion } from "motion/react";
import { guidanceIcon, guidanceTone } from "./useAnalysisResultView";
import type { AnalysisResultVM } from "./useAnalysisResultView";

/** Capítulo "Orientações". */
export function ResultGuidanceTab({ vm }: { vm: AnalysisResultVM }) {
  const {
    direction,
    props,
    setTopicFilter,
    topicFilter,
    visibleCoachingBlocks,
  } = vm;

  return (
    <motion.div
      key="orientacoes"
      id="panel-orientacoes"
      role="tabpanel"
      aria-labelledby="tab-orientacoes"
      className="ar-window ar-body"
      initial={{ opacity: 0, x: direction * 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: direction * -24 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
    >
      <section id="orientacoes" className="ar-section">
        <div className="ar-section__head">
          <h2 className="ar-section__title">Orientações</h2>
          <span className="ar-section__label">Guia prático</span>
        </div>

        {props.coachingBlocks.length > 1 && (
          <div
            className="ar-topic-filters"
            role="group"
            aria-label="Filtrar tema das orientações"
          >
            <button
              type="button"
              className={`ar-topic-filter${topicFilter === "all" ? " ar-topic-filter--on" : ""}`}
              onClick={() => setTopicFilter("all")}
            >
              Todas ({props.coachingBlocks.length})
            </button>
            {props.coachingBlocks.map((block) => (
              <button
                key={block.title}
                type="button"
                className={`ar-topic-filter${topicFilter === block.title ? " ar-topic-filter--on" : ""}`}
                onClick={() => setTopicFilter(block.title)}
              >
                {guidanceIcon(block.title)}
                <span>{block.title}</span>
              </button>
            ))}
          </div>
        )}

        <div className="ar-topics-grid">
          {visibleCoachingBlocks.map((block, bIdx) => {
            const tone = guidanceTone(block.title);
            return (
              <motion.article
                key={block.title}
                className={`ar-topic ar-topic--card ar-topic--${tone}`}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.28,
                  delay: bIdx * 0.055,
                  ease: [0.22, 1, 0.36, 1],
                }}
                whileHover={{ y: -2 }}
              >
                <header className="ar-topic__head">
                  <div className="ar-topic__title-wrap">
                    <span className="ar-topic__icon">
                      {guidanceIcon(block.title)}
                    </span>
                    <h3 className="ar-topic__title">{block.title}</h3>
                  </div>
                  <span className="ar-topic__count">
                    {block.tips.length}{" "}
                    {block.tips.length === 1 ? "dica" : "dicas"}
                  </span>
                </header>
                <ol className="ar-topic__list">
                  {block.tips.map((tip, idx) => (
                    <li key={tip} className="ar-topic__item">
                      <span className="ar-topic__n" aria-hidden>
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <p className="ar-topic__text">{tip}</p>
                    </li>
                  ))}
                </ol>
              </motion.article>
            );
          })}
        </div>
      </section>
    </motion.div>
  );
}
