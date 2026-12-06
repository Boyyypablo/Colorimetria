"use client";

import { motion } from "motion/react";
import { Sparkles } from "lucide-react";
import { TAB_META } from "./useAnalysisResultView";
import type { AnalysisResultVM } from "./useAnalysisResultView";

/** Barra de capítulos (abas) com progresso. */
export function ResultTabsDock({ vm }: { vm: AnalysisResultVM }) {
  const {
    activeTab,
    isEn,
    openTab,
    previewSwatches,
    progressPercent,
    showConsultoraUnreadBadge,
    tabButtonRefs,
    tabs,
  } = vm;

  return (
    <nav className="ar-dock-bar" aria-label="Capítulos da sua análise">
      <div className="ar-dock-wrap">
        <div className="ar-dock" role="tablist">
          {tabs.map((tab, idx) => {
            const isActive = activeTab === tab.id;
            const meta = TAB_META[tab.id];
            return (
              <motion.button
                key={tab.id}
                ref={(node) => {
                  tabButtonRefs.current[tab.id] = node;
                }}
                id={`tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={`panel-${tab.id}`}
                whileTap={{ scale: 0.97 }}
                className={`ar-dock__tab${isActive ? " ar-dock__tab--active" : ""}`}
                onClick={() => openTab(tab.id)}
              >
                {isActive && (
                  <motion.span
                    layoutId="ar-dock-pill"
                    className="ar-dock__pill"
                    transition={{
                      type: "spring",
                      stiffness: 420,
                      damping: 32,
                    }}
                    aria-hidden
                  />
                )}
                <span className="ar-dock__content">
                  <span className="ar-dock__icon">
                    {meta ? meta.icon(isActive) : <Sparkles size={16} />}
                  </span>
                  <span className="ar-dock__labels">
                    <span className="ar-dock__title">
                      {tab.label}
                      {tab.id === "consultora" && showConsultoraUnreadBadge ? (
                        <span className="ar-dock__unread-pill">
                          {isEn ? "New message" : "Nova mensagem"}
                        </span>
                      ) : null}
                      {tab.id === "paleta" && previewSwatches.length > 0 ? (
                        <span className="ar-dock__dots" aria-hidden>
                          {previewSwatches.map((hex) => (
                            <span
                              key={hex}
                              className="ar-dock__dot"
                              style={{ background: hex }}
                            />
                          ))}
                        </span>
                      ) : null}
                    </span>
                    <span className="ar-dock__sub">
                      {meta
                        ? isEn
                          ? meta.subtitleEn
                          : meta.subtitlePt
                        : `${isEn ? "Step" : "Passo"} 0${idx + 1}`}
                    </span>
                  </span>
                </span>
              </motion.button>
            );
          })}
        </div>

        <div className="ar-dock-progress" aria-hidden>
          <motion.div
            className="ar-dock-progress__bar"
            animate={{ width: `${progressPercent}%` }}
            transition={{ type: "spring", stiffness: 280, damping: 28 }}
          />
        </div>
      </div>
    </nav>
  );
}
