"use client";

import { usePathname } from "next/navigation";
import { SparkleDecor } from "@/components/decor/SparkleDecor";

/** Sparkles legados — desligados nas rotas já no DS V3 (marketing + app cliente). */
export function SparklePageFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const hide =
    pathname === "/" ||
    pathname === "/login" ||
    pathname === "/register" ||
    pathname === "/duvidas" ||
    pathname === "/dashboard" ||
    pathname === "/analyze" ||
    pathname === "/conta" ||
    pathname.startsWith("/analyses/");

  if (hide) return <>{children}</>;

  return (
    <div className="sparkle-stage sparkle-stage--app">
      {children}
      <SparkleDecor tone="cream" />
    </div>
  );
}
