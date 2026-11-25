import { describe, expect, it } from "vitest";
import { sanitizeCallbackUrl } from "@/lib/auth/callback-url";

describe("sanitizeCallbackUrl", () => {
  it("permite caminhos internos relativos seguros preservando query e hash", () => {
    expect(sanitizeCallbackUrl("/consultant")).toBe("/consultant");
    expect(sanitizeCallbackUrl("/consultant/reviews/abc123")).toBe(
      "/consultant/reviews/abc123",
    );
    expect(sanitizeCallbackUrl("/analyses/xyz?tab=1#consultora")).toBe(
      "/analyses/xyz?tab=1#consultora",
    );
    expect(sanitizeCallbackUrl("/conta")).toBe("/conta");
  });

  it("bloqueia tentativas de Open Redirect e valores inválidos", () => {
    expect(sanitizeCallbackUrl("https://evil.com/phish")).toBe("/dashboard");
    expect(sanitizeCallbackUrl("http://evil.com")).toBe("/dashboard");
    expect(sanitizeCallbackUrl("//evil.com/path")).toBe("/dashboard");
    expect(sanitizeCallbackUrl("/\\evil.com")).toBe("/dashboard");
    expect(sanitizeCallbackUrl("javascript:alert(1)")).toBe("/dashboard");
    expect(sanitizeCallbackUrl("/consultant\r\nLocation: https://evil.com")).toBe(
      "/dashboard",
    );
    expect(sanitizeCallbackUrl("")).toBe("/dashboard");
    expect(sanitizeCallbackUrl(null)).toBe("/dashboard");
    expect(sanitizeCallbackUrl(undefined)).toBe("/dashboard");
  });

  it("evita loop de redirecionamento para /login ou /register", () => {
    expect(sanitizeCallbackUrl("/login")).toBe("/dashboard");
    expect(sanitizeCallbackUrl("/login?callbackUrl=/consultant")).toBe("/dashboard");
    expect(sanitizeCallbackUrl("/register")).toBe("/dashboard");
  });
});
