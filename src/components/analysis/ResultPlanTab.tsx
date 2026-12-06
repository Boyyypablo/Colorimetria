"use client";

import { motion } from "motion/react";
import { Check, X } from "lucide-react";
import {
  CHANGE_AREA_LABEL,
  PRIORITY_ACTION_LABEL,
} from "./useAnalysisResultView";
import type { AnalysisResultVM } from "./useAnalysisResultView";

/** Capítulo "Plano": plano da consultora. */
export function ResultPlanTab({
  vm,
  consultantPlan,
}: {
  vm: AnalysisResultVM;
  consultantPlan: NonNullable<AnalysisResultVM["props"]["consultantPlan"]>;
}) {
  const { direction, isEn } = vm;

  return (
    <motion.div
      key="plano"
      id="panel-plano"
      role="tabpanel"
      aria-labelledby="tab-plano"
      className="ar-window ar-body"
      initial={{ opacity: 0, x: direction * 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: direction * -24 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
    >
      <section id="plano" className="ar-section">
        <div className="ar-section__head">
          <h2 className="ar-section__title">
            {isEn ? "Personal plan" : "Plano personalizado"}
          </h2>
          <span className="ar-section__label">
            {isEn ? "Aligned with your intention" : "Alinhado à sua intenção"}
          </span>
        </div>

        <div className="ar-plan-hero">
          <p className="ar-plan-hero__eyebrow">Avaliação editorial</p>
          <p className="ar-plan-hero__assessment">
            {consultantPlan.assessment}
          </p>
          <div className="ar-plan-hero__alignment">
            <span className="ar-plan-hero__alignment-label">
              Alinhamento da estação
            </span>
            <p className="ar-plan-hero__alignment-text">
              {consultantPlan.seasonAlignment}
            </p>
          </div>
        </div>

        <div className="ar-plan-block">
          <h3 className="ar-subhead">Prioridades</h3>
          <div className="ar-plan-priorities">
            {consultantPlan.priorities.map((priority, idx) => (
              <article
                key={`${priority.trait}-${idx}`}
                className="ar-plan-priority"
              >
                <header className="ar-plan-priority__head">
                  <h4 className="ar-plan-priority__trait">{priority.trait}</h4>
                  <span
                    className={`ar-plan-action ar-plan-action--${priority.action}`}
                  >
                    {PRIORITY_ACTION_LABEL[priority.action]}
                  </span>
                </header>
                <p className="ar-plan-priority__why">{priority.why}</p>
                <p className="ar-plan-priority__conf">
                  Relevância estimada:{" "}
                  <strong>{Math.round(priority.confidence * 100)}%</strong>
                </p>
              </article>
            ))}
          </div>
        </div>

        <div className="ar-plan-block">
          <h3 className="ar-subhead">Mudanças práticas</h3>
          <div className="ar-plan-changes">
            {consultantPlan.changes.map((change) => (
              <article key={change.id} className="ar-plan-change">
                <header className="ar-plan-change__head">
                  <span className="ar-plan-change__area">
                    {CHANGE_AREA_LABEL[change.area] || change.area}
                  </span>
                  {change.colors.length > 0 && (
                    <div
                      className="ar-plan-change__colors"
                      aria-label="Cores sugeridas"
                    >
                      {change.colors.map((hex) => (
                        <span
                          key={`${change.id}-${hex}`}
                          className="ar-plan-color-pill"
                        >
                          <span
                            className="ar-plan-color-pill__dot"
                            style={{ background: hex }}
                          />
                          <span className="ar-plan-color-pill__hex">{hex}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </header>
                <p className="ar-plan-change__suggestion">
                  {change.suggestion}
                </p>
                <div className="ar-plan-change__rules">
                  <div className="ar-plan-rule ar-plan-rule--do">
                    <span className="ar-plan-rule__label">
                      <Check size={14} aria-hidden />O que fazer
                    </span>
                    <p className="ar-plan-rule__text">{change.do}</p>
                  </div>
                  <div className="ar-plan-rule ar-plan-rule--dont">
                    <span className="ar-plan-rule__label">
                      <X size={14} aria-hidden />O que evitar
                    </span>
                    <p className="ar-plan-rule__text">{change.dont}</p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </motion.div>
  );
}
