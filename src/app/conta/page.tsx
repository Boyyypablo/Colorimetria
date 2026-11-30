import { redirect } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { auth } from "@/lib/auth";
import { getServerMarket } from "@/lib/i18n/server";
import { paymentsEnabled } from "@/lib/payments/config";
import { listUserPaymentHistory } from "@/lib/payments/orders";
import { PaymentHistorySection } from "@/components/payments/PaymentHistorySection";
import { ContaForm } from "./ContaForm";

export default async function ContaPage() {
  const [session, market] = await Promise.all([auth(), getServerMarket()]);
  if (!session?.user?.id) redirect("/login");

  const isEn = market.locale === "en";
  const orders = await listUserPaymentHistory(session.user.id);

  return (
    <main>
      <AppHeader />
      <section className="shell space-y-6 py-8">
        <div className="card mx-auto w-full max-w-lg space-y-5">
          <div>
            <p className="text-xs uppercase tracking-[0.12em] text-[var(--muted)]">
              {isEn ? "Your account" : "Sua conta"}
            </p>
            <h1 className="font-display text-3xl">
              {isEn ? "My profile" : "Meu perfil"}
            </h1>
            <p className="mt-1 text-sm text-[var(--muted)]">
              {isEn
                ? "Your specialist sees your name, age, city, and what you're looking for — never your password."
                : "A consultora vê nome, idade, cidade e o que você busca — nunca a senha."}
            </p>
          </div>
          <ContaForm />
        </div>

        <PaymentHistorySection
          orders={orders}
          paymentsOn={paymentsEnabled()}
          locale={market.locale}
        />
      </section>
    </main>
  );
}
