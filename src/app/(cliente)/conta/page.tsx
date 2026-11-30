import Link from "next/link";
import { redirect } from "next/navigation";
import { Lock, ShieldCheck } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
import { getServerMarket } from "@/lib/i18n/server";
import { paymentsEnabled } from "@/lib/payments/config";
import { listUserPaymentHistory } from "@/lib/payments/orders";
import { PaymentHistorySection } from "@/components/payments/PaymentHistorySection";
import { ContaForm } from "./ContaForm";

export default async function ContaPage() {
  const [session, market] = await Promise.all([auth(), getServerMarket()]);
  if (!session?.user?.id) redirect("/login");

  const isEn = market.locale === "en";
  const [orders, analysisCount] = await Promise.all([
    listUserPaymentHistory(session.user.id),
    prisma.analysis.count({ where: { userId: session.user.id } }),
  ]);

  const photoSummary = isEn
    ? analysisCount === 0
      ? "No analysis portrait photos stored on your account yet."
      : analysisCount === 1
        ? "1 private analysis portrait stored in restricted access."
        : `${analysisCount} private analysis portraits stored in restricted access.`
    : analysisCount === 0
      ? "Nenhuma foto de análise armazenada na sua conta ainda."
      : analysisCount === 1
        ? "1 foto privada de análise armazenada em área restrita."
        : `${analysisCount} fotos privadas de análise armazenadas em área restrita.`;

  return (
    <main className="v3-conta">
      <AppHeader />
      <section className="shell space-y-6 py-8">
        <div className="card mx-auto w-full max-w-lg space-y-5">
          <div>
            <p className="v3-eyebrow">
              {isEn ? "Your account" : "Sua conta"}
            </p>
            <h1 className="v3-h2" style={{ margin: 0 }}>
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

        <div className="card mx-auto w-full max-w-lg space-y-4">
          <div className="conta-privacy__head">
            <div>
              <p className="text-xs uppercase tracking-[0.12em] text-[var(--muted)]">
                {isEn ? "Privacy & photos (LGPD)" : "Privacidade & fotos (LGPD)"}
              </p>
              <h2 className="font-display text-2xl">
                {isEn ? "Your data stays private" : "Seus dados sob seu controle"}
              </h2>
            </div>
            <span className="conta-privacy__icon" aria-hidden>
              <ShieldCheck size={20} />
            </span>
          </div>

          <p className="conta-privacy__count">
            <Lock size={14} aria-hidden />
            <span>{photoSummary}</span>
          </p>

          <ul className="conta-privacy__list">
            <li>
              {isEn
                ? "Portrait photos stay in Glowing’s private storage — never published or shared publicly."
                : "Suas fotos ficam em área privada do Glowing — nunca são publicadas nem exibidas a terceiros."}
            </li>
            <li>
              {isEn
                ? "Restricted strictly to your account and the specialist team reviewing your palette."
                : "Acesso restrito apenas à sua conta e à equipe de consultoras autorizadas na validação."}
            </li>
            <li>
              {isEn
                ? "Under Brazil’s LGPD (Law 13.709/2018), you can request full deletion of your photos and personal data at any time."
                : "Conforme a LGPD (Lei nº 13.709/2018), você pode solicitar a exclusão das suas fotos e dados pessoais a qualquer momento."}
            </li>
          </ul>

          <div className="conta-privacy__actions">
            <Link href="/dashboard" className="btn btn-ghost">
              {isEn ? "View my palettes" : "Ver minhas cartelas"}
            </Link>
            <Link href="/duvidas" className="btn btn-ghost">
              {isEn ? "Privacy FAQ" : "Dúvidas sobre privacidade"}
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
