import { ConsultantWorkspace } from "@/components/consultant/ConsultantWorkspace";
import { listKnownTags } from "@/lib/desk/client-dossier";
import { listConsultantConversations } from "@/lib/desk/consultant-inbox";
import { listQuickRepliesFor } from "@/lib/desk/quick-replies-store";
import { listValidationQueue } from "@/lib/desk/validations";
import { requireDeskPageSession } from "@/lib/security/page-guard";
import { isAdminRole } from "@/lib/security/session";

export const dynamic = "force-dynamic";

export default async function DeskHomePage() {
  const session = await requireDeskPageSession();

  const [inbox, validations, quickReplies, knownTags] = await Promise.all([
    listConsultantConversations({
      filter: "pending",
      consultantId: session.user.id,
    }),
    listValidationQueue({ filter: "pending" }),
    listQuickRepliesFor(session.user.id),
    listKnownTags(),
  ]);

  return (
    <main className="desk-main p2-consultant-page">
      <ConsultantWorkspace
        currentConsultantId={session.user.id}
        isAdmin={isAdminRole(session.user.role)}
        initialInbox={inbox}
        initialValidations={validations.items}
        initialValidationPendingCount={validations.pendingCount}
        initialQuickReplies={quickReplies}
        initialKnownTags={knownTags}
      />
    </main>
  );
}
