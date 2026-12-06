"use client";

import { motion } from "motion/react";
import { FeedbackPanel } from "./useAnalysisResultView";
import type { AnalysisResultVM } from "./useAnalysisResultView";

/** Capítulo "Feedback". */
export function ResultFeedbackTab({
  vm,
  feedback,
}: {
  vm: AnalysisResultVM;
  feedback: NonNullable<AnalysisResultVM["props"]["feedback"]>;
}) {
  const { direction, isEn, openTab, pocketCardData, props, setPocketOpen } = vm;

  return (
    <motion.div
      key="feedback"
      id="panel-feedback"
      role="tabpanel"
      aria-labelledby="tab-feedback"
      className="ar-window ar-body"
      initial={{ opacity: 0, x: direction * 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: direction * -24 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
    >
      <section
        id="feedback"
        className="ar-section"
        aria-labelledby="feedback-heading"
      >
        <div className="ar-section__head">
          <h2 id="feedback-heading" className="ar-section__title">
            {isEn ? "Your feedback" : "Sua opinião"}
          </h2>
          <span className="ar-section__label">
            Calibra as próximas leituras
          </span>
        </div>
        <FeedbackPanel
          analysisId={props.analysisId}
          seasonName={feedback.seasonName}
          clothing={feedback.clothing}
          lipstick={feedback.lipstick}
          eyeshadow={feedback.eyeshadow}
          base={feedback.base}
          corrections={feedback.corrections}
          aiChanges={feedback.aiChanges}
          initialVotes={feedback.initialVotes}
          onOpenPocketCard={
            pocketCardData ? () => setPocketOpen(true) : undefined
          }
          onOpenConsultant={
            props.isOwner ? () => openTab("consultora") : undefined
          }
        />
      </section>
    </motion.div>
  );
}
