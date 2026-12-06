"use client";

import { motion } from "motion/react";
import { ResilientPhoto } from "@/components/ui/ResilientPhoto";
import {
  BadgeCheck,
  Bookmark,
  CheckCircle2,
  Clock,
  Compass,
  Layers,
  MessageCircleHeart,
  Palette,
  Pipette,
  Quote,
  Sparkles,
  Sun,
  Wand2,
} from "lucide-react";
import { AxisGlossary } from "@/components/analysis/AxisGlossary";
import {
  axisIcon,
  axisMeterPercent,
  contextIcon,
  goalChipIcon,
  preloadMatchChecker,
  preloadPocketCard,
  undertoneIcon,
} from "./useAnalysisResultView";
import type { AnalysisResultVM } from "./useAnalysisResultView";

/** Capítulo "Leitura": estação, eixos, subtom e atalhos. */
export function ResultReadingTab({ vm }: { vm: AnalysisResultVM }) {
  const {
    careSummary,
    careWindow,
    direction,
    isEn,
    locale,
    openTab,
    paletteUse,
    pocketCardData,
    props,
    setMatcherOpen,
    setPocketOpen,
    showClientPhotoTips,
    showLeituraCareStrip,
  } = vm;

  return (
    <motion.div
      key="leitura"
      id="panel-leitura"
      role="tabpanel"
      aria-labelledby="tab-leitura"
      className="ar-window"
      initial={{ opacity: 0, x: direction * 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: direction * -24 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
    >
      <section className="ar-hero">
        <div className="ar-hero__layout">
          <motion.aside
            className="ar-hero__media"
            initial={{ opacity: 0, y: 12, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="ar-hero__photo-wrap">
              <ResilientPhoto
                src={props.photoUrl}
                alt="Foto enviada para a leitura"
                className="ar-hero__photo"
                variant="portrait"
              />
            </div>
            {props.undertoneLabel && (
              <div className="ar-hero__media-meta">
                {props.undertoneLabel ? (
                  <p className="ar-hero__media-meta-row">
                    <span className="ar-hero__media-label">
                      <span className="ar-inline-icon">
                        {undertoneIcon(props.undertoneLabel)}
                      </span>
                      {isEn ? "Undertone" : "Subtom"}
                    </span>
                    <strong>{props.undertoneLabel}</strong>
                  </p>
                ) : null}
              </div>
            )}

            {paletteUse.length > 0 ? (
              <motion.button
                type="button"
                className="ar-hero__palette-strip"
                onClick={() => openTab("paleta")}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.985 }}
              >
                <span className="ar-hero__palette-strip-head">
                  <Palette size={13} aria-hidden />
                  <span>{isEn ? "Your key tones" : "Tons da sua cartela"}</span>
                </span>
                <span className="ar-hero__palette-dots" aria-hidden>
                  {paletteUse.slice(0, 6).map((swatch, idx) => (
                    <motion.i
                      key={swatch.hex}
                      style={{ backgroundColor: swatch.hex }}
                      initial={{ scale: 0.5, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{
                        delay: 0.14 + idx * 0.045,
                        type: "spring",
                        stiffness: 360,
                        damping: 22,
                      }}
                    />
                  ))}
                </span>
              </motion.button>
            ) : null}
          </motion.aside>

          <div className="ar-hero__copy">
            <motion.div
              className="ar-hero__intro"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.34,
                delay: 0.05,
                ease: [0.22, 1, 0.36, 1],
              }}
            >
              <p className="ar-hero__eyebrow ar-eyebrow-icon">
                <Sparkles size={13} aria-hidden />
                <span>{isEn ? "Your color season" : "Sua estação de cor"}</span>
              </p>
              <h1 className="ar-hero__season">
                {props.seasonName ||
                  (isEn ? "In progress" : "Em processamento")}
              </h1>
            </motion.div>

            {props.statusKey === "NEEDS_REVIEW" && (
              <motion.div
                className="ar-hero__provisional ar-hero__provisional--iconic"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: 0.08 }}
              >
                <span className="ar-hero__provisional-icon" aria-hidden>
                  <Sun size={17} />
                </span>
                <p>
                  {isEn
                    ? "Reading in progress — we may ask for a photo in clearer light or confirmation from your specialist to finalize your palette."
                    : "Leitura em andamento — pedimos uma foto com melhor luz ou a validação da nossa consultora para finalizar sua cartela."}
                </p>
              </motion.div>
            )}

            {showLeituraCareStrip ? (
              <div className="p2-care-strip" role="status">
                <span className="p2-care-strip__text">
                  {careSummary?.hasUnreadFromConsultant
                    ? isEn
                      ? "New message from your specialist"
                      : "Nova mensagem da consultora"
                    : `${careWindow.remainingLabel} · ${careWindow.deadlineLabel || (isEn ? "There’s still time to chat with your consultant." : "Ainda dá tempo de conversar com sua consultora.")}`}
                </span>
                <button
                  type="button"
                  className="p2-care-strip__cta"
                  onClick={() => openTab("consultora")}
                >
                  {isEn ? "Open chat" : "Ver atendimento"}
                </button>
              </div>
            ) : null}

            <div
              className={`ar-hero__status-pill ar-hero__status-pill--${props.statusKey.toLowerCase()}`}
            >
              {props.statusKey === "APPROVED" ? (
                <BadgeCheck size={15} aria-hidden />
              ) : props.statusKey === "READY" ? (
                <CheckCircle2 size={15} aria-hidden />
              ) : (
                <Clock size={15} aria-hidden />
              )}
              <span>
                {props.statusKey === "APPROVED"
                  ? isEn
                    ? "Confirmed by your specialist"
                    : "Validada pela sua consultora"
                  : props.statusKey === "READY"
                    ? isEn
                      ? "Palette prepared by the Glowing team"
                      : "Cartela preparada pela equipe Glowing"
                    : isEn
                      ? "Under review by the Glowing team"
                      : "Em análise pela equipe Glowing"}
              </span>
            </div>

            {props.seasonDescription && (
              <p className="ar-hero__desc">{props.seasonDescription}</p>
            )}
            {props.undertoneHint && (
              <p className="ar-hero__desc">{props.undertoneHint}</p>
            )}
            {props.sisterNote && (
              <p className="ar-hero__desc">{props.sisterNote}</p>
            )}

            {(paletteUse.length > 0 || props.isOwner) && (
              <motion.div
                className="ar-quick-tools"
                aria-label={
                  isEn ? "Use your palette now" : "Usar minha cartela agora"
                }
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.32, delay: 0.1 }}
              >
                <p className="ar-quick-tools__label ar-eyebrow-icon">
                  <Wand2 size={13} aria-hidden />
                  <span>
                    {isEn
                      ? "Use your palette right away"
                      : "Usar sua cartela agora"}
                  </span>
                </p>
                <div className="ar-quick-tools__grid">
                  {paletteUse.length > 0 ? (
                    <motion.button
                      type="button"
                      className="ar-quick-tools__btn ar-quick-tools__btn--accent"
                      onClick={() => openTab("paleta")}
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.98 }}
                    >
                      <Palette size={15} aria-hidden />
                      <span>{isEn ? "Color mirror" : "Provar no espelho"}</span>
                    </motion.button>
                  ) : null}
                  {pocketCardData ? (
                    <motion.button
                      type="button"
                      className="ar-quick-tools__btn"
                      onClick={() => setPocketOpen(true)}
                      onPointerEnter={preloadPocketCard}
                      onFocus={preloadPocketCard}
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.98 }}
                    >
                      <Bookmark size={15} aria-hidden />
                      <span>
                        {isEn ? "Pocket card 9:16" : "Cartela de bolso"}
                      </span>
                    </motion.button>
                  ) : null}
                  {paletteUse.length > 0 ? (
                    <motion.button
                      type="button"
                      className="ar-quick-tools__btn"
                      onClick={() => setMatcherOpen(true)}
                      onPointerEnter={preloadMatchChecker}
                      onFocus={preloadMatchChecker}
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.98 }}
                    >
                      <Pipette size={15} aria-hidden />
                      <span>{isEn ? "Check a shade" : "Combina comigo?"}</span>
                    </motion.button>
                  ) : null}
                  {props.isOwner ? (
                    <motion.button
                      type="button"
                      className="ar-quick-tools__btn"
                      onClick={() => openTab("consultora")}
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.98 }}
                    >
                      <MessageCircleHeart size={15} aria-hidden />
                      <span>
                        {isEn ? "Specialist chat" : "Falar com consultora"}
                      </span>
                    </motion.button>
                  ) : null}
                </div>
              </motion.div>
            )}

            {props.evaluation && (
              <motion.div
                id="leitura"
                className="ar-why"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.36, delay: 0.14 }}
              >
                <p className="ar-why__label ar-eyebrow-icon">
                  <Compass size={14} aria-hidden />
                  <span>
                    {isEn ? "Why this palette" : "Por que esta cartela"}
                  </span>
                </p>
                <p className="ar-why__text">{props.evaluation.why}</p>
                <ul className="ar-why__axes">
                  {props.evaluation.axes.map((axis, idx) => {
                    const pct = axisMeterPercent(axis.id, axis.value);
                    return (
                      <motion.li
                        key={axis.id}
                        className={`ar-why__axis${axis.uncertain ? " ar-why__axis--uncertain" : ""}`}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.28,
                          delay: 0.16 + idx * 0.055,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        whileHover={{ y: -2 }}
                      >
                        <div className="ar-why__axis-head">
                          <span className="ar-why__axis-icon" aria-hidden>
                            {axisIcon(axis.id)}
                          </span>
                          <span className="ar-why__axis-label">
                            {axis.label}
                          </span>
                        </div>
                        <span className="ar-why__axis-value">{axis.value}</span>
                        <span className="ar-why__axis-meter" aria-hidden>
                          <motion.i
                            initial={{ scaleX: 0 }}
                            animate={{ scaleX: pct / 100 }}
                            transition={{
                              duration: 0.55,
                              delay: 0.22 + idx * 0.06,
                              ease: [0.22, 1, 0.36, 1],
                            }}
                          />
                        </span>
                        {axis.hint ? (
                          <span className="ar-why__axis-hint">{axis.hint}</span>
                        ) : null}
                      </motion.li>
                    );
                  })}
                </ul>
                <AxisGlossary
                  locale={locale === "en" ? "en" : "pt"}
                  results={{
                    ...(props.seasonName ? { season: props.seasonName } : {}),
                    ...Object.fromEntries(
                      props.evaluation.axes.map((a) => [a.id, a.value]),
                    ),
                  }}
                />
              </motion.div>
            )}

            {props.lowConfidenceWarning && (
              <p className="ar-hero__desc ar-hero__desc--warn">
                Leitura sob luz delicada — uma consultora pode confirmar sua
                estação.
              </p>
            )}

            {(props.intention || props.contextLabel) && (
              <dl className="ar-hero__facts">
                {props.intention && (
                  <motion.div
                    className="ar-hero__fact"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3, delay: 0.2 }}
                    whileHover={{ y: -2 }}
                  >
                    <dt className="ar-hero__fact-head">
                      <span className="ar-hero__fact-icon" aria-hidden>
                        <Quote size={14} />
                      </span>
                      <span>{isEn ? "Intention" : "Intenção"}</span>
                    </dt>
                    <dd>&ldquo;{props.intention}&rdquo;</dd>
                  </motion.div>
                )}
                {props.contextLabel && (
                  <motion.div
                    className="ar-hero__fact"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3, delay: 0.25 }}
                    whileHover={{ y: -2 }}
                  >
                    <dt className="ar-hero__fact-head">
                      <span className="ar-hero__fact-icon" aria-hidden>
                        {contextIcon(props.contextLabel)}
                      </span>
                      <span>{isEn ? "Context" : "Contexto"}</span>
                    </dt>
                    <dd>{props.contextLabel}</dd>
                  </motion.div>
                )}
              </dl>
            )}

            {props.goalLabels.length > 0 && (
              <motion.div
                className="ar-hero__areas"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: 0.28 }}
              >
                <p className="ar-hero__areas-label ar-eyebrow-icon">
                  <Layers size={13} aria-hidden />
                  <span>{isEn ? "Analyzed areas" : "Áreas analisadas"}</span>
                </p>
                <div className="ar-hero__areas-list">
                  {props.goalLabels.map((g, idx) => (
                    <motion.span
                      key={g}
                      className="ar-hero__area-chip"
                      initial={{ opacity: 0, scale: 0.92 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{
                        delay: 0.3 + idx * 0.045,
                        type: "spring",
                        stiffness: 380,
                        damping: 26,
                      }}
                      whileHover={{ y: -1 }}
                    >
                      <span className="ar-hero__area-chip-icon" aria-hidden>
                        {goalChipIcon(g)}
                      </span>
                      <span>{g}</span>
                    </motion.span>
                  ))}
                </div>
              </motion.div>
            )}
          </div>
        </div>
      </section>

      {(showClientPhotoTips || props.consultantNote) && (
        <div className="ar-body">
          {showClientPhotoTips && (
            <div className="ar-quality">
              <div className="ar-quality__tips">
                <p className="ar-quality__tips-title">Para a próxima foto</p>
                <ul>
                  {props.qualityFailedTips.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {props.consultantNote && (
            <div className="ar-note">
              <div className="ar-note__head">
                <p className="ar-note__author">
                  Nota da consultora
                  {props.consultantNote.author
                    ? ` · ${props.consultantNote.author}`
                    : ""}
                </p>
                <p className="ar-note__date">{props.consultantNote.date}</p>
              </div>
              <p className="ar-note__text">
                &ldquo;{props.consultantNote.text}&rdquo;
              </p>
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
}
