"use client";

import Link from "next/link";
import { useRef, type MouseEvent, type ReactNode } from "react";

type Props = {
  href: string;
  className?: string;
  children: ReactNode;
};

function trackSpotlight(event: MouseEvent<HTMLElement>) {
  const el = event.currentTarget;
  const rect = el.getBoundingClientRect();
  el.style.setProperty("--mx", `${event.clientX - rect.left}px`);
  el.style.setProperty("--my", `${event.clientY - rect.top}px`);
}

/**
 * Spotlight Card (React Bits) — luz suave segue o ponteiro.
 * Adaptado à paleta Baga / Pérola via CSS `.v3-spotlight`.
 */
export function SpotlightCard({ href, className, children }: Props) {
  const ref = useRef<HTMLAnchorElement>(null);

  return (
    <Link
      ref={ref}
      href={href}
      className={["v3-spotlight", className].filter(Boolean).join(" ")}
      onMouseMove={trackSpotlight}
    >
      <span className="v3-spotlight__glow" aria-hidden="true" />
      {children}
    </Link>
  );
}

/** Mesma luz, em um bloco que pode ter link e botão lado a lado. */
export function SpotlightFrame({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={["v3-spotlight", className].filter(Boolean).join(" ")}
      onMouseMove={trackSpotlight}
    >
      <span className="v3-spotlight__glow" aria-hidden="true" />
      {children}
    </div>
  );
}
