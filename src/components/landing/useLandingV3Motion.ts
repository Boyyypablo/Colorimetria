"use client";

import { useEffect, type RefObject } from "react";
import { V3_SPLIT_WINDOW_CALIBRATION } from "@/lib/landing-images";

type SplitFocusRefs = {
  triggerRef: RefObject<HTMLDivElement | null>;
  hairlineRef: RefObject<HTMLDivElement | null>;
  sharpLayerRef: RefObject<HTMLDivElement | null>;
  veilRef: RefObject<HTMLDivElement | null>;
  numberRef: RefObject<HTMLParagraphElement | null>;
  captionRef: RefObject<HTMLSpanElement | null>;
  titleRef: RefObject<HTMLHeadingElement | null>;
};

type ExperienceRefs = {
  triggerRef: RefObject<HTMLDivElement | null>;
  threadRef: RefObject<HTMLDivElement | null>;
  photoLayerRef: RefObject<HTMLDivElement | null>;
  stepRefs: RefObject<Array<HTMLLIElement | null>>;
  badgeRefs: RefObject<Array<HTMLSpanElement | null>>;
};

function clearAnimatedInlineStyles(elements: Array<HTMLElement | null>) {
  for (const el of elements) {
    if (!el) continue;
    el.style.removeProperty("transform");
    el.style.removeProperty("opacity");
    el.style.removeProperty("clip-path");
    el.style.removeProperty("will-change");
  }
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return true;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Coreografia 1 (#servicos · Capítulo 01 — Abertura da janela de foco dividido)
 * - Anime.js v4 createTimeline({ autoplay: false, loop: false })
 * - Calibrada ao pixel exato do fio #CDC6E0 em split-focus-editorial-1.png
 *   (x1=172..638, y1=40..920 em 864×1152 -> inset(3.47% 80.09% 20.05% 19.91%) -> inset(3.47% 26.04% 20.05% 19.91%))
 * - Nunca esconde elementos antes do JS; reverte e limpa estilos no unmount, reduced-motion ou troca de breakpoint.
 */
export function useSplitFocusChoreography(refs: SplitFocusRefs) {
  useEffect(() => {
    const triggerEl = refs.triggerRef.current;
    if (!triggerEl) return;
    if (prefersReducedMotion()) return;
    if (typeof IntersectionObserver === "undefined") return;

    let mounted = true;
    let triggered = false;
    let timeline: { revert: () => void; play: () => void } | null = null;

    const motionMq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const desktopMq = window.matchMedia("(min-width: 768px)");
    let startedDesktop = desktopMq.matches;

    const getTargets = () => [
      refs.hairlineRef.current,
      refs.sharpLayerRef.current,
      refs.veilRef.current,
      refs.numberRef.current,
      refs.captionRef.current,
      refs.titleRef.current,
    ];

    const settleStatic = () => {
      if (timeline) {
        try {
          timeline.revert();
        } catch {
          // ignore revert errors on torn-down nodes
        }
        timeline = null;
      }
      clearAnimatedInlineStyles(getTargets());
    };

    const onReducedChange = (ev: MediaQueryListEvent) => {
      if (ev.matches) {
        triggered = true;
        observer.disconnect();
        settleStatic();
      }
    };

    const onBreakpointChange = (ev: MediaQueryListEvent) => {
      if (timeline && ev.matches !== startedDesktop) {
        settleStatic();
      }
    };

    motionMq.addEventListener("change", onReducedChange);
    desktopMq.addEventListener("change", onBreakpointChange);

    const runAnimation = async () => {
      if (!mounted || prefersReducedMotion()) return;

      const hairline = refs.hairlineRef.current;
      const sharpLayer = refs.sharpLayerRef.current;
      const veil = refs.veilRef.current;
      const numberEl = refs.numberRef.current;
      const captionEl = refs.captionRef.current;
      const titleEl = refs.titleRef.current;

      if (!hairline || !veil) return;

      try {
        const { createTimeline } = await import("animejs");
        if (!mounted || prefersReducedMotion()) return;

        // Confirma se a seção ainda está elegível após import dinâmico
        const rect = triggerEl.getBoundingClientRect();
        if (rect.bottom < -120 || rect.top > window.innerHeight + 120) {
          return;
        }

        const isDesktop = desktopMq.matches;
        startedDesktop = isDesktop;
        const supportsClipPath =
          typeof CSS !== "undefined" &&
          typeof CSS.supports === "function" &&
          CSS.supports("clip-path", "inset(0%)");

        hairline.style.willChange = "transform";
        veil.style.willChange = "opacity";
        if (sharpLayer && supportsClipPath) {
          sharpLayer.style.willChange = "clip-path";
        }

        const tl = createTimeline({
          autoplay: false,
          loop: false,
          onComplete: () => {
            clearAnimatedInlineStyles(getTargets());
            timeline = null;
          },
        });

        if (isDesktop) {
          tl.add(
            hairline,
            { scaleY: [0, 1], duration: 560, ease: "outCubic" },
            0,
          );
          if (sharpLayer && supportsClipPath) {
            tl.add(
              sharpLayer,
              {
                clipPath: [
                  V3_SPLIT_WINDOW_CALIBRATION.insetStart,
                  V3_SPLIT_WINDOW_CALIBRATION.insetEnd,
                ],
                duration: 760,
                ease: "inOutCubic",
              },
              70,
            );
          }
          tl.add(
            veil,
            { opacity: [0.16, 0], duration: 660, ease: "outCubic" },
            110,
          );
          if (numberEl) {
            tl.add(
              numberEl,
              {
                translateY: [10, 0],
                opacity: [0.35, 1],
                duration: 440,
                ease: "outCubic",
              },
              150,
            );
          }
          if (captionEl) {
            tl.add(
              captionEl,
              { translateY: [8, 0], duration: 420, ease: "outCubic" },
              240,
            );
          }
          if (titleEl) {
            tl.add(
              titleEl,
              { translateY: [10, 0], duration: 480, ease: "outCubic" },
              330,
            );
          }
        } else {
          // Mobile (< 768px): linha 0–320ms, janela 30–480ms, véu 0–420ms; título e legenda fixos
          tl.add(
            hairline,
            { scaleY: [0, 1], duration: 320, ease: "outCubic" },
            0,
          );
          if (sharpLayer && supportsClipPath) {
            tl.add(
              sharpLayer,
              {
                clipPath: [
                  V3_SPLIT_WINDOW_CALIBRATION.insetStart,
                  V3_SPLIT_WINDOW_CALIBRATION.insetEnd,
                ],
                duration: 450,
                ease: "inOutCubic",
              },
              30,
            );
          }
          tl.add(
            veil,
            { opacity: [0.16, 0], duration: 420, ease: "outCubic" },
            0,
          );
        }

        timeline = tl;
        tl.play();
      } catch {
        settleStatic();
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (triggered) return;
        const visible = entries.some((entry) => entry.isIntersecting);
        if (!visible) return;
        triggered = true;
        observer.disconnect();
        void runAnimation();
      },
      {
        rootMargin: "0px 0px -10% 0px",
        threshold: 0.35,
      },
    );

    observer.observe(triggerEl);

    return () => {
      mounted = false;
      observer.disconnect();
      motionMq.removeEventListener("change", onReducedChange);
      desktopMq.removeEventListener("change", onBreakpointChange);
      settleStatic();
    };
    // Dependência intencionalmente vazia: refs são estáveis e troca de idioma não recria timeline
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/**
 * Coreografia 2 (#como-funciona — Linha rosé que costura os quatro passos)
 * - Anime.js v4 createTimeline({ autoplay: false, loop: false })
 * - Desktop (>= 1024px): fio scaleX 0–920ms, foto 80–860ms, 4 passos em 190/375/560/745ms (360ms cada)
 * - Mobile/Tablet (< 1024px): fio scaleY 0–680ms, foto 70–580ms, 4 passos em 80/190/300/410ms (260ms cada)
 */
export function useExperienceChoreography(refs: ExperienceRefs) {
  useEffect(() => {
    const triggerEl = refs.triggerRef.current;
    if (!triggerEl) return;
    if (prefersReducedMotion()) return;
    if (typeof IntersectionObserver === "undefined") return;

    let mounted = true;
    let triggered = false;
    let timeline: { revert: () => void; play: () => void } | null = null;

    const motionMq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const desktopMq = window.matchMedia("(min-width: 1024px)");
    let startedDesktop = desktopMq.matches;

    const getTargets = (): Array<HTMLElement | null> => [
      refs.threadRef.current,
      refs.photoLayerRef.current,
      ...(refs.stepRefs.current ?? []),
      ...(refs.badgeRefs.current ?? []),
    ];

    const settleStatic = () => {
      if (timeline) {
        try {
          timeline.revert();
        } catch {
          // ignore
        }
        timeline = null;
      }
      clearAnimatedInlineStyles(getTargets());
    };

    const onReducedChange = (ev: MediaQueryListEvent) => {
      if (ev.matches) {
        triggered = true;
        observer.disconnect();
        settleStatic();
      }
    };

    const onBreakpointChange = (ev: MediaQueryListEvent) => {
      if (timeline && ev.matches !== startedDesktop) {
        settleStatic();
      }
    };

    motionMq.addEventListener("change", onReducedChange);
    desktopMq.addEventListener("change", onBreakpointChange);

    const runAnimation = async () => {
      if (!mounted || prefersReducedMotion()) return;

      const threadEl = refs.threadRef.current;
      const photoEl = refs.photoLayerRef.current;
      const steps = (refs.stepRefs.current ?? []).filter(
        (el): el is HTMLLIElement => Boolean(el),
      );
      const badges = (refs.badgeRefs.current ?? []).filter(
        (el): el is HTMLSpanElement => Boolean(el),
      );

      if (!threadEl) return;

      try {
        const { createTimeline } = await import("animejs");
        if (!mounted || prefersReducedMotion()) return;

        const rect = triggerEl.getBoundingClientRect();
        if (rect.bottom < -120 || rect.top > window.innerHeight + 120) {
          return;
        }

        const isDesktop = desktopMq.matches;
        startedDesktop = isDesktop;

        threadEl.style.willChange = "transform";
        if (photoEl) {
          photoEl.style.willChange = "transform, opacity";
        }

        const tl = createTimeline({
          autoplay: false,
          loop: false,
          onComplete: () => {
            clearAnimatedInlineStyles(getTargets());
            timeline = null;
          },
        });

        if (isDesktop) {
          tl.add(
            threadEl,
            { scaleX: [0, 1], duration: 920, ease: "inOutCubic" },
            0,
          );
          if (photoEl) {
            tl.add(
              photoEl,
              {
                translateY: [12, 0],
                scale: [1.025, 1],
                opacity: [0.68, 1],
                duration: 780,
                ease: "outCubic",
              },
              80,
            );
          }
          const desktopStarts = [190, 375, 560, 745];
          steps.forEach((stepEl, idx) => {
            const at = desktopStarts[idx] ?? 190 + idx * 185;
            tl.add(
              stepEl,
              { translateY: [8, 0], duration: 360, ease: "outCubic" },
              at,
            );
            const badgeEl = badges[idx];
            if (badgeEl) {
              tl.add(
                badgeEl,
                { opacity: [0.4, 1], duration: 360, ease: "outCubic" },
                at,
              );
            }
          });
        } else {
          tl.add(
            threadEl,
            { scaleY: [0, 1], duration: 680, ease: "inOutCubic" },
            0,
          );
          if (photoEl && window.innerWidth >= 360) {
            tl.add(
              photoEl,
              {
                translateY: [4, 0],
                opacity: [0.75, 1],
                duration: 510,
                ease: "outCubic",
              },
              70,
            );
          }
          const mobileStarts = [80, 190, 300, 410];
          steps.forEach((stepEl, idx) => {
            const at = mobileStarts[idx] ?? 80 + idx * 110;
            tl.add(
              stepEl,
              { translateY: [4, 0], duration: 260, ease: "outCubic" },
              at,
            );
            const badgeEl = badges[idx];
            if (badgeEl) {
              tl.add(
                badgeEl,
                { opacity: [0.4, 1], duration: 260, ease: "outCubic" },
                at,
              );
            }
          });
        }

        timeline = tl;
        tl.play();
      } catch {
        settleStatic();
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (triggered) return;
        const visible = entries.some((entry) => entry.isIntersecting);
        if (!visible) return;
        triggered = true;
        observer.disconnect();
        void runAnimation();
      },
      {
        rootMargin: "0px 0px -8% 0px",
        threshold: 0.3,
      },
    );

    observer.observe(triggerEl);

    return () => {
      mounted = false;
      observer.disconnect();
      motionMq.removeEventListener("change", onReducedChange);
      desktopMq.removeEventListener("change", onBreakpointChange);
      settleStatic();
    };
    // Dependência intencionalmente vazia: refs são estáveis e troca de idioma não recria timeline
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
