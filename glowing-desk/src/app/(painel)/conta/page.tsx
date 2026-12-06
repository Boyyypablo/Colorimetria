import { AccountSecurity } from "@/components/account/AccountSecurity";
import { countUnusedBackupCodes, STAFF_PASSWORD_MIN } from "@/lib/desk/staff-admin";
import { requireDeskPageSession } from "@/lib/security/page-guard";
import { listActiveDeskSessions } from "@/lib/security/session";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const session = await requireDeskPageSession();
  const [sessions, backupLeft] = await Promise.all([
    listActiveDeskSessions(session.user.id),
    countUnusedBackupCodes(session.user.id),
  ]);

  return (
    <main className="desk-main">
      <div className="desk-page desk-page--narrow" id="conteudo" tabIndex={-1}>
        <header className="desk-page__head">
          <div>
            <p className="dash-leituras__eyebrow">{session.user.email}</p>
            <h1 className="font-display desk-page__title">Minha conta e segurança</h1>
          </div>
        </header>
        <AccountSecurity
          currentSessionId={session.id}
          passwordMin={STAFF_PASSWORD_MIN}
          initialBackupLeft={backupLeft}
          initialSessions={sessions.map((s) => ({
            id: s.id,
            userAgent: s.userAgent,
            createdAt: s.createdAt.toISOString(),
            lastSeenAt: s.lastSeenAt.toISOString(),
          }))}
        />
      </div>
    </main>
  );
}
