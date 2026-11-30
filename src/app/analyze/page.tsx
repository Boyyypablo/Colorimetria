import { Suspense } from "react";
import { redirect } from "next/navigation";
import { StudioHeader } from "@/components/studio/StudioHeader";
import { AnalyzeForm } from "@/components/AnalyzeForm";
import { auth } from "@/lib/auth";
import { getServerMarket } from "@/lib/i18n/server";

export default async function AnalyzePage() {
  const [session, market] = await Promise.all([auth(), getServerMarket()]);
  if (!session?.user) redirect("/login");
  const isEn = market.locale === "en";

  return (
    <main className="studio">
      <StudioHeader
        backHref="/dashboard"
        backLabel={isEn ? "My palettes" : "Minhas cartelas"}
        title={isEn ? "New palette" : "Nova cartela"}
      />
      <Suspense
        fallback={
          <p className="af-submit__hint">
            {isEn ? "Loading form…" : "Carregando formulário…"}
          </p>
        }
      >
        <AnalyzeForm />
      </Suspense>
    </main>
  );
}
