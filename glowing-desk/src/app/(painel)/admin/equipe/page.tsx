import { StaffManager } from "@/components/admin/StaffManager";
import { listStaff } from "@/lib/desk/staff-admin";
import { requireDeskPageSession } from "@/lib/security/page-guard";

export const dynamic = "force-dynamic";

export default async function TeamPage() {
  const session = await requireDeskPageSession({ admin: true });
  const staff = await listStaff();

  return (
    <main className="desk-main">
      <div className="desk-page" id="conteudo" tabIndex={-1}>
        <header className="desk-page__head">
          <div>
            <p className="dash-leituras__eyebrow">Administração</p>
            <h1 className="font-display desk-page__title">Equipe</h1>
            <p className="desk-page__sub">
              Crie contas de consultora, desative acessos e resete o 2FA de quem
              perdeu o celular. Toda ação fica na auditoria.
            </p>
          </div>
        </header>
        <StaffManager initialStaff={staff} currentUserId={session.user.id} />
      </div>
    </main>
  );
}
