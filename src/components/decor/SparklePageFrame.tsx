"use client";

import { usePathname } from "next/navigation";
import { SparkleDecor } from "@/components/decor/SparkleDecor";

/** Sparkles legados nas rotas internas do produto (exclui rotas V3: `/`, `/login`, `/register`). */
export function SparklePageFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const hide =
    pathname === "/" || pathname === "/login" || pathname === "/register";

  if (hide) return <>{children}</>;

  return (
    <div className="sparkle-stage sparkle-stage--app">
      {children}
      {/* depois do conteúdo + fixed: fica visível sobre fundos opacos */}
      <SparkleDecor tone="cream" />
    </div>
  );
}
