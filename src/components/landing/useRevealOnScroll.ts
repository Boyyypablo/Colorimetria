"use client";

import { useEffect } from "react";

/**
 * Marca `[data-v3-reveal]` como visível ao entrar no viewport.
 * Respeita prefers-reduced-motion (marca tudo como visível de imediato).
 */
export function useRevealOnScroll(rootSelector = "[data-glowing-v3]") {
  useEffect(() => {
    const root = document.querySelector(rootSelector);
    if (!root) return;
    const nodes = Array.from(
      root.querySelectorAll<HTMLElement>("[data-v3-reveal]"),
    );
    if (nodes.length === 0) return;

    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (reduced || typeof IntersectionObserver === "undefined") {
      for (const node of nodes) node.dataset.v3Reveal = "in";
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const el = entry.target as HTMLElement;
          el.dataset.v3Reveal = "in";
          observer.unobserve(el);
        }
      },
      { root: null, rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );

    for (const node of nodes) {
      if (node.dataset.v3Reveal === "in") continue;
      observer.observe(node);
    }

    return () => observer.disconnect();
  }, [rootSelector]);
}
