import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
import type { Role } from "@prisma/client";

export const STAFF_ROLES: readonly Role[] = ["CONSULTANT", "ADMIN"];
export const ADMIN_ROLES: readonly Role[] = ["ADMIN"];

export function isStaffRole(role: Role | string | null | undefined): boolean {
  return role === "CONSULTANT" || role === "ADMIN";
}

export function isAdminRole(role: Role | string | null | undefined): boolean {
  return role === "ADMIN";
}

/**
 * Consulta o papel atual diretamente no banco de dados (Prisma),
 * eliminando qualquer janela de cache de JWT para controles de acesso.
 */
export async function getFreshUserRole(userId: string): Promise<Role | null> {
  if (!userId) return null;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true },
  });
  return user?.role ?? null;
}

export async function requireSession() {
  const session = await auth();
  if (!session?.user?.id) {
    throw new Error("UNAUTHORIZED");
  }
  return session;
}

/**
 * Valida sessão + papel atual consultado diretamente no banco (nunca confia só no JWT).
 */
export async function requireFreshRole(roles: readonly Role[]) {
  const session = await requireSession();
  const freshRole = await getFreshUserRole(session.user.id);
  if (!freshRole || !roles.includes(freshRole)) {
    throw new Error("FORBIDDEN");
  }
  return { session, role: freshRole };
}

export async function requireRole(roles: readonly Role[]) {
  const { session } = await requireFreshRole(roles);
  return session;
}

/** Bloqueia qualquer conta que não seja CONSULTANT ou ADMIN no banco. */
export async function requireStaffRole() {
  return requireFreshRole(STAFF_ROLES);
}

/** Bloqueia qualquer conta que não seja ADMIN no banco. */
export async function requireAdminRole() {
  return requireFreshRole(ADMIN_ROLES);
}

export async function getCurrentUser() {
  const session = await auth();
  if (!session?.user?.id) return null;
  return prisma.user.findUnique({ where: { id: session.user.id } });
}
