"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";

export type NavCapsuleItem = {
  href: string;
  label: string;
};

/**
 * Destaca o item de navegação conforme a seção visível.
 * (Sem cápsula interna — só estado ativo.)
 */
export function useNavCapsule(
  items: NavCapsuleItem[],
  _capsuleRef: RefObject<HTMLElement | null>,
) {
  const linkRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const [activeHref, setActiveHref] = useState(items[0]?.href ?? "");

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const ids = itemsRef.current
      .map((item) => item.href.replace(/^#/, ""))
      .filter(Boolean);
    const elements = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (elements.length === 0) return;

    const ratios = new Map<string, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          ratios.set(
            entry.target.id,
            entry.isIntersecting ? entry.intersectionRatio : 0,
          );
        }
        let bestId = "";
        let bestRatio = 0;
        for (const [id, ratio] of ratios) {
          if (ratio > bestRatio) {
            bestRatio = ratio;
            bestId = id;
          }
        }
        if (bestId && bestRatio > 0.12) {
          const next = `#${bestId}`;
          setActiveHref((prev) => (prev === next ? prev : next));
        }
      },
      {
        root: null,
        rootMargin: "-18% 0px -55% 0px",
        threshold: [0, 0.12, 0.25, 0.4, 0.55, 0.7],
      },
    );

    for (const el of elements) observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const setLinkRef = useCallback(
    (index: number, node: HTMLAnchorElement | null) => {
      linkRefs.current[index] = node;
    },
    [],
  );

  const selectHref = useCallback((href: string) => {
    setActiveHref(href);
  }, []);

  return {
    activeHref,
    setLinkRef,
    selectHref,
  };
}
