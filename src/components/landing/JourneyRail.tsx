"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

export type JourneyStep = {
  n: string;
  title: string;
  desc: string;
};

type Props = {
  steps: JourneyStep[];
  imageSrc: string;
  imageAlt: string;
  isEn: boolean;
};

const STEP_MS = 4200;

/**
 * Trilha dos quatro passos.
 * O indicador que desliza vem do Stepper do React Bits;
 * o feixe na linha vem do Border Beam (libraries.dev), em CSS, sem pacote extra.
 */
export function JourneyRail({ steps, imageSrc, imageAlt, isEn }: Props) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [motionOk, setMotionOk] = useState(false);
  const total = steps.length;
  const active = steps[index] ?? steps[0];
  const progress = total > 1 ? index / (total - 1) : 0;

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setMotionOk(!mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!motionOk || paused || total < 2) return;
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % total);
    }, STEP_MS);
    return () => window.clearInterval(timer);
  }, [motionOk, paused, total]);

  if (!active) return null;

  return (
    <div
      className="v3-rail"
      style={{ ["--p" as string]: String(progress) }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setPaused(false);
        }
      }}
    >
      <div className="v3-rail__stage">
        <div className="v3-rail__photo">
          <Image
            src={imageSrc}
            alt={imageAlt}
            fill
            unoptimized
            loading="eager"
            className="object-cover object-center"
            sizes="(max-width: 899px) 100vw, 42vw"
          />
          <span className="v3-rail__photo-index" aria-hidden="true">
            {active.n}
          </span>
        </div>

        <div className="v3-rail__story" aria-live="polite">
          <p className="v3-rail__kicker">
            {isEn
              ? `Step ${active.n} of ${total}`
              : `Passo ${active.n} de ${total}`}
          </p>
          <h3 key={active.n} className="v3-rail__title">
            {active.title}
          </h3>
          <p key={`${active.n}-d`} className="v3-rail__desc">
            {active.desc}
          </p>
        </div>
      </div>

      <div className="v3-rail__track">
        <span className="v3-rail__fill" aria-hidden="true" />
        <span className="v3-rail__orb" aria-hidden="true" />
        <ol className="v3-rail__steps">
          {steps.map((step, stepIndex) => {
            const selected = stepIndex === index;
            return (
              <li key={step.n}>
                <button
                  type="button"
                  className="v3-rail__step"
                  aria-current={selected ? "step" : undefined}
                  onClick={() => setIndex(stepIndex)}
                >
                  <span className="v3-rail__node" aria-hidden="true">
                    {step.n}
                  </span>
                  <span className="v3-rail__label">{step.title}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
