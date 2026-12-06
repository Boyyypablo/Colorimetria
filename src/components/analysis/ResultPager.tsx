"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import type { AnalysisResultVM } from "./useAnalysisResultView";

/** Navegação anterior/próximo entre capítulos. */
export function ResultPager({ vm }: { vm: AnalysisResultVM }) {
  const { activeTab, isEn, nextTab, openTab, prevTab, tabs } = vm;

  return (
    <div
      className="ar-pager"
      aria-label={isEn ? "Section navigation" : "Navegação entre seções"}
    >
      <div>
        {prevTab ? (
          <button
            type="button"
            className="ar-pager__btn ar-pager__btn--ghost"
            onClick={() => openTab(prevTab.id)}
          >
            <ArrowLeft size={16} aria-hidden />
            <span>{prevTab.label}</span>
          </button>
        ) : null}
      </div>

      <div className="ar-pager__dots" aria-hidden>
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            tabIndex={-1}
            onClick={() => openTab(t.id)}
            className={`ar-pager__dot${t.id === activeTab ? " ar-pager__dot--on" : ""}`}
            title={t.label}
          />
        ))}
      </div>

      <div>
        {nextTab ? (
          <button
            type="button"
            className="ar-pager__btn ar-pager__btn--next"
            onClick={() => openTab(nextTab.id)}
          >
            <span>{nextTab.label}</span>
            <ArrowRight size={16} aria-hidden />
          </button>
        ) : null}
      </div>
    </div>
  );
}
