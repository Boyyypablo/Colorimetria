import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/lib/auth.config";

/** Middleware Edge: só authConfig (sem Prisma/bcrypt). */
const { auth } = NextAuth(authConfig);

export default auth((req) => {
  const { pathname } = req.nextUrl;
  const isLoggedIn = !!req.auth;

  const protectedPaths = [
    "/dashboard",
    "/analyze",
    "/analyses",
    "/consultant",
    "/admin",
  ];
  const needsAuth = protectedPaths.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );

  if (needsAuth && !isLoggedIn) {
    const url = new URL("/login", req.nextUrl.origin);
    url.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(url);
  }

  const role = req.auth?.user?.role;
  const isStaff = role === "CONSULTANT" || role === "ADMIN";
  const isAdmin = role === "ADMIN";

  const isConsultantApi =
    pathname === "/api/consultant" || pathname.startsWith("/api/consultant/");
  if (isConsultantApi) {
    if (!isLoggedIn) {
      return NextResponse.json(
        { error: "Faça login para continuar." },
        { status: 401 },
      );
    }
    if (!isStaff) {
      return NextResponse.json({ error: "Acesso negado." }, { status: 403 });
    }
  }

  const isAdminApi =
    pathname === "/api/admin" || pathname.startsWith("/api/admin/");
  if (isAdminApi) {
    if (!isLoggedIn) {
      return NextResponse.json(
        { error: "Faça login para continuar." },
        { status: 401 },
      );
    }
    if (!isAdmin) {
      return NextResponse.json({ error: "Acesso negado." }, { status: 403 });
    }
  }

  if (
    (pathname === "/consultant" || pathname.startsWith("/consultant/")) &&
    !isStaff
  ) {
    return NextResponse.redirect(new URL("/dashboard", req.nextUrl.origin));
  }

  if ((pathname === "/admin" || pathname.startsWith("/admin/")) && !isAdmin) {
    return NextResponse.redirect(new URL("/dashboard", req.nextUrl.origin));
  }

  const res = NextResponse.next();
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("X-DNS-Prefetch-Control", "off");
  res.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  res.headers.set("Cross-Origin-Resource-Policy", "same-origin");
  res.headers.set(
    "Permissions-Policy",
    "camera=(self), microphone=(), geolocation=(), payment=(), usb=()",
  );
  return res;
});

export const config = {
  // Headers de segurança em todas as páginas; auth só nas rotas protegidas acima.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
