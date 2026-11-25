import { redirect } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { ConsultantWorkspace } from "@/components/consultant/ConsultantWorkspace";
import { auth } from "@/lib/auth";
import { getFreshUserRole, isStaffRole } from "@/lib/auth-helpers";
import { prisma } from "@/lib/db/prisma";
import { listConsultantConversations } from "@/lib/desk/consultant-inbox";

export default async function ConsultantPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  const freshRole = await getFreshUserRole(session.user.id);
  if (!isStaffRole(freshRole)) {
    redirect("/dashboard");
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
      <AppHeader variant="staff" />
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
