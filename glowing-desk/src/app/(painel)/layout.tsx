import { DeskHeader } from "@/components/DeskHeader";
import { requireDeskPageSession } from "@/lib/security/page-guard";
import { isAdminRole } from "@/lib/security/session";

/**
 * Moldura das telas da equipe: o menu fica montado entre as navegações e só o
 * conteúdo troca (com o loading.tsx aparecendo na hora).
 * A checagem de acesso continua em cada página — layouts não re-renderizam ao navegar.
 */
export default async function PainelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireDeskPageSession();
  return (
    <div className="studio">
      <DeskHeader
        consultantName={session.user.name?.trim() || "Consultora Glowing"}
        isAdmin={isAdminRole(session.user.role)}
      />
      {children}
    </div>
  );
}
