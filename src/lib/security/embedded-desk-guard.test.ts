import { describe, expect, it } from "vitest";
import {
  isEmbeddedConsultantApiPath,
  isEmbeddedConsultantDeskPath,
  shouldBlockEmbeddedConsultantDesk,
} from "@/lib/security/embedded-desk-guard";

describe("embedded consultant desk isolation guard", () => {
  it("bloqueia /consultant e /api/consultant/* com 404 quando ENABLE_EMBEDDED_CONSULTANT_DESK não é 'true'", () => {
    expect(shouldBlockEmbeddedConsultantDesk("/consultant", {})).toBe(true);
    expect(
      shouldBlockEmbeddedConsultantDesk("/consultant/reviews/abc", {
        ENABLE_EMBEDDED_CONSULTANT_DESK: "false",
      }),
    ).toBe(true);
    expect(shouldBlockEmbeddedConsultantDesk("/api/consultant", {})).toBe(true);
    expect(
      shouldBlockEmbeddedConsultantDesk("/api/consultant/conversations", {}),
    ).toBe(true);
    expect(
      shouldBlockEmbeddedConsultantDesk("/api/consultant/reviews", {}),
    ).toBe(true);
    expect(isEmbeddedConsultantApiPath("/api/consultant/conversations")).toBe(
      true,
    );
    expect(isEmbeddedConsultantApiPath("/consultant")).toBe(false);
  });

  it("permite apenas quando ENABLE_EMBEDDED_CONSULTANT_DESK === 'true'", () => {
    expect(
      shouldBlockEmbeddedConsultantDesk("/consultant", {
        ENABLE_EMBEDDED_CONSULTANT_DESK: "true",
      }),
    ).toBe(false);
    expect(
      shouldBlockEmbeddedConsultantDesk("/api/consultant/conversations", {
        ENABLE_EMBEDDED_CONSULTANT_DESK: "true",
      }),
    ).toBe(false);
  });

  it("nunca bloqueia rotas das clientes", () => {
    expect(isEmbeddedConsultantDeskPath("/dashboard")).toBe(false);
    expect(isEmbeddedConsultantDeskPath("/analyses/123")).toBe(false);
    expect(isEmbeddedConsultantDeskPath("/api/analyses/123/chat")).toBe(false);
    expect(
      isEmbeddedConsultantDeskPath("/api/desk/attachments/msg1/att1"),
    ).toBe(false);
    expect(shouldBlockEmbeddedConsultantDesk("/dashboard", {})).toBe(false);
  });
});
