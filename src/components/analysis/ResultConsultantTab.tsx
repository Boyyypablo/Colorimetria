"use client";

import { motion } from "motion/react";
import { ConsultantCareCard } from "./useAnalysisResultView";
import type { AnalysisResultVM } from "./useAnalysisResultView";

/** Capítulo "Consultora": atendimento humano. */
export function ResultConsultantTab({ vm }: { vm: AnalysisResultVM }) {
  const { activeTab, careSummary, direction, props, setCareSummary } = vm;

  return (
    <motion.div
      key="consultora"
      id="panel-consultora"
      role="tabpanel"
      aria-labelledby="tab-consultora"
      className="ar-window ar-body"
      initial={{ opacity: 0, x: direction * 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: direction * -24 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
    >
      <ConsultantCareCard
        analysisId={props.analysisId}
        active={activeTab === "consultora"}
        seasonName={props.seasonName}
        consultantName={props.consultantNote?.author}
        consultantNote={props.consultantNote}
        canRequestReview={props.canRequestReview}
        alreadyInReview={props.statusKey === "NEEDS_REVIEW"}
        reviewPriceLabel={props.reviewPriceLabel}
        paymentsEnabled={props.paymentsEnabled}
        initialSummary={careSummary}
        onSummaryChange={setCareSummary}
      />
    </motion.div>
  );
}
