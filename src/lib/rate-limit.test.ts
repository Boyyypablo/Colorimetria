import { describe, expect, it } from "vitest";
import { clientIp } from "@/lib/rate-limit";

describe("clientIp", () => {
  it("ignora X-Forwarded-For inventado pelo cliente", () => {
    const request = new Request("http://localhost/api/analyses", {
      headers: { "x-forwarded-for": "1.1.1.1, 2.2.2.2" },
    });
    expect(clientIp(request)).toBe("unknown");
  });

  it("usa o IP que a borda sobrescreve", () => {
    const request = new Request("http://localhost/api/analyses", {
      headers: {
        "x-forwarded-for": "9.9.9.9",
        "x-real-ip": "203.0.113.10",
      },
    });
    expect(clientIp(request)).toBe("203.0.113.10");
  });
});
