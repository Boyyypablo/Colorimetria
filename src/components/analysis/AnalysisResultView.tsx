"use client";

import { AnimatePresence } from "motion/react";
import dynamic from "next/dynamic";
import {
  type AnalysisResultViewProps,
  useAnalysisResultView,
} from "./useAnalysisResultView";
import { ResultConsultantTab } from "./ResultConsultantTab";
import { ResultPager } from "./ResultPager";
import { ResultFeedbackTab } from "./ResultFeedbackTab";
import { ResultSkinCareTab } from "./ResultSkinCareTab";
import { ResultTabsDock } from "./ResultTabsDock";
import { ResultGuidanceTab } from "./ResultGuidanceTab";
import { ResultPaletteTab } from "./ResultPaletteTab";
import { ResultPlanTab } from "./ResultPlanTab";
import { ResultLooksTab } from "./ResultLooksTab";
import { ResultReadingTab } from "./ResultReadingTab";

export type { AnalysisResultViewProps, RecItem } from "./useAnalysisResultView";

/* Modais: carregados sob demanda e montados só a partir da primeira abertura. */
const PocketCardModal = dynamic(
  () =>
    import("@/components/analysis/PocketCardModal").then(
      (m) => m.PocketCardModal,
    ),
  { ssr: false },
);
const MatchCheckerModal = dynamic(
  () =>
    import("@/components/analysis/MatchCheckerModal").then(
      (m) => m.MatchCheckerModal,
    ),
  { ssr: false },
);

/**
 * Tela da cartela. O estado e os dados derivados ficam em useAnalysisResultView;
 * cada capítulo (aba) é um componente de apresentação. A condição e a `key` de
 * cada aba ficam aqui, como filhos diretos do AnimatePresence (animação de saída).
 */
export function AnalysisResultView(props: AnalysisResultViewProps) {
  const vm = useAnalysisResultView(props);
  const {
    activeTab,
    currentIndex,
    hasLooks,
    matcherMounted,
    matcherOpen,
    matcherTriggerRef,
    matcherUseColors,
    openTab,
    paletteUse,
    pocketCardData,
    pocketMounted,
    pocketOpen,
    pocketTriggerRef,
    setMatcherOpen,
    setPocketOpen,
    tabs,
  } = vm;

  return (
    <div className="ar-stage">
      <div className="ar-stage__wash" aria-hidden />

      {tabs.length > 0 && <ResultTabsDock vm={vm} />}

      <div className="ar-shell">
        <div className="ar-shell__rail ar-shell__rail--left" aria-hidden />
        <div className="ar-shell__inner">
          <div className="ar-window-meta">
            <span className="ar-window-meta__step">
              {String(currentIndex + 1).padStart(2, "0")} /{" "}
              {String(tabs.length || 1).padStart(2, "0")}
            </span>
            <span className="ar-window-meta__name">
              {tabs[currentIndex]?.label || "Leitura"}
              {props.seasonName ? ` · ${props.seasonName}` : ""}
            </span>
          </div>

          <AnimatePresence mode="wait" initial={false}>
            {activeTab === "leitura" && (
              <ResultReadingTab key="leitura" vm={vm} />
            )}

            {activeTab === "paleta" && paletteUse.length > 0 && (
              <ResultPaletteTab key="paleta" vm={vm} />
            )}

            {activeTab === "plano" && props.consultantPlan && (
              <ResultPlanTab
                key="plano"
                vm={vm}
                consultantPlan={props.consultantPlan}
              />
            )}

            {activeTab === "looks" && hasLooks && (
              <ResultLooksTab key="looks" vm={vm} />
            )}

            {activeTab === "orientacoes" && props.coachingBlocks.length > 0 && (
              <ResultGuidanceTab key="orientacoes" vm={vm} />
            )}

            {activeTab === "cuidados" && props.skinCorrection && (
              <ResultSkinCareTab
                key="cuidados"
                vm={vm}
                skinCorrection={props.skinCorrection}
              />
            )}

            {activeTab === "feedback" && props.isOwner && props.feedback && (
              <ResultFeedbackTab
                key="feedback"
                vm={vm}
                feedback={props.feedback}
              />
            )}

            {activeTab === "consultora" && props.isOwner && (
              <ResultConsultantTab key="consultora" vm={vm} />
            )}
          </AnimatePresence>

          {tabs.length > 1 && <ResultPager vm={vm} />}
        </div>
        <div className="ar-shell__rail ar-shell__rail--right" aria-hidden />
      </div>

      {pocketCardData && pocketMounted ? (
        <PocketCardModal
          open={pocketOpen}
          onClose={() => {
            setPocketOpen(false);
            window.requestAnimationFrame(() =>
              pocketTriggerRef.current?.focus(),
            );
          }}
          data={pocketCardData}
        />
      ) : null}

      {matcherMounted ? (
        <MatchCheckerModal
          open={matcherOpen}
          onClose={() => {
            setMatcherOpen(false);
            window.requestAnimationFrame(() =>
              matcherTriggerRef.current?.focus(),
            );
          }}
          useColors={matcherUseColors}
          lipstickColors={props.looks.lipstick}
          avoidColors={props.avoidColors}
          onAskConsultant={
            props.isOwner ? () => openTab("consultora") : undefined
          }
        />
      ) : null}
    </div>
  );
}
