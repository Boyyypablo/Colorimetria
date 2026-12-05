import { redirect } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
import { getServerMarket } from "@/lib/i18n/server";
import { paymentsEnabled } from "@/lib/payments/config";
import { listUserPaymentHistory } from "@/lib/payments/orders";
import { ageFromBirthDate } from "@/lib/user-profile";
import {
  ProfileShell,
  type AccountProfileData,
  type LatestSeasonSummary,
} from "./ProfileShell";

function extractSwatches(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((v): v is string => typeof v === "string" && v.startsWith("#"))
    .slice(0, 5);
}

export default async function ContaPage({
  searchParams,
}: {
  searchParams: Promise<{ secao?: string; tab?: string }>;
}) {
  const [session, market, sp] = await Promise.all([
    auth(),
    getServerMarket(),
    searchParams,
  ]);
  if (!session?.user?.id) redirect("/login");

  const [user, orders, analysisCount, latestAnalysis] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        email: true,
        name: true,
        avatarPath: true,
        birthDate: true,
        city: true,
        state: true,
        about: true,
      },
    }),
    listUserPaymentHistory(session.user.id),
    prisma.analysis.count({ where: { userId: session.user.id } }),
    prisma.analysis.findFirst({
      where: {
        userId: session.user.id,
        OR: [{ overrideSeasonId: { not: null } }, { seasonId: { not: null } }],
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        season: {
          select: { namePt: true, nameEn: true, useColors: true },
        },
        overrideSeason: {
          select: { namePt: true, nameEn: true, useColors: true },
        },
      },
    }),
  ]);

  if (!user) redirect("/login");

  const initialProfile: AccountProfileData = {
    email: user.email,
    name: user.name,
    avatarUrl: user.avatarPath ? `/api/uploads/${user.avatarPath}` : null,
    birthDate: user.birthDate
      ? user.birthDate.toISOString().slice(0, 10)
      : null,
    age: ageFromBirthDate(user.birthDate),
    city: user.city,
    state: user.state,
    about: user.about,
  };

  const effectiveSeason =
    latestAnalysis?.overrideSeason ?? latestAnalysis?.season ?? null;
  const latestSeason: LatestSeasonSummary | null =
    latestAnalysis && effectiveSeason
      ? {
          analysisId: latestAnalysis.id,
          namePt: effectiveSeason.namePt,
          nameEn: effectiveSeason.nameEn,
          swatches: extractSwatches(effectiveSeason.useColors),
        }
      : null;

  return (
    <main className="v3-conta">
      <AppHeader />
      <ProfileShell
        initialProfile={initialProfile}
        orders={orders}
        paymentsOn={paymentsEnabled()}
        analysisCount={analysisCount}
        latestSeason={latestSeason}
        locale={market.locale}
        initialSection={sp.secao ?? sp.tab ?? null}
      />
    </main>
  );
}
