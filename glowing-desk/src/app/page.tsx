import { redirect } from "next/navigation";
import { DeskHeader } from "@/components/DeskHeader";
import { ConsultantWorkspace } from "@/components/consultant/ConsultantWorkspace";
import { prisma } from "@/lib/db/prisma";
import { listConsultantConversations } from "@/lib/desk/consultant-inbox";
import { getDeskSession } from "@/lib/security/session";

export const dynamic = "force-dynamic";

export default async function DeskHomePage() {
  const session = await getDeskSession({ requireVerified: false });
  if (!session) {
    redirect("/login");
  }
  if (!session.user.totpEnabledAt || session.stage === "PENDING_2FA_SETUP") {
    redirect("/2fa/setup");
  }
  if (session.stage !== "VERIFIED") {
    redirect("/2fa/verify");
  }

  const [inbox, validationQueue] = await Promise.all([
    listConsultantConversations(),
    prisma.analysis.findMany({
      where: { status: { in: ["NEEDS_REVIEW", "READY"] } },
      orderBy: [{ status: "asc" }, { createdAt: "asc" }],
      include: {
        user: { select: { name: true } },
        season: { select: { namePt: true } },
        overrideSeason: { select: { namePt: true } },
      },
      take: 50,
    }),
  ]);

  const initialValidations = validationQueue.map((item) => ({
    id: item.id,
    clientName: item.user.name?.trim() || "Cliente",
    seasonName: item.overrideSeason?.namePt || item.season?.namePt || null,
    status: item.status,
    confidence: item.confidence,
    createdAt: item.createdAt.toISOString(),
  }));

  return (
    <main className="studio p2-consultant-page">
      <DeskHeader
        consultantName={session.user.name?.trim() || "Consultora Glowing"}
      />
      <ConsultantWorkspace
        currentConsultantId={session.user.id}
        initialConversations={inbox.items}
        initialConsultants={inbox.consultants}
        initialValidations={initialValidations}
        initialServerNow={inbox.serverNow}
      />
    </main>
  );
}
