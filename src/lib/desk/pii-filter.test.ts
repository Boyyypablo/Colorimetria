import { describe, expect, it } from "vitest";
import {
  PII_BLOCK_MESSAGE,
  checkPersonalContact,
  extractPublicLinks,
  sanitizePublicHttpUrl,
  splitTextWithPublicLinks,
} from "@/lib/desk/pii-filter";

describe("DESK-PRO-1 — anti-PII e links públicos (pii-filter)", () => {
  it("bloqueia telefone, e-mail, WhatsApp, Telegram e convites diretos com mensagem da spec", () => {
    const blockedSamples = [
      "Meu telefone é (11) 98765-4321",
      "Fala comigo em cliente@exemplo.com.br",
      "Chama no https://wa.me/5511999998888",
      "Link do grupo https://t.me/meucanal",
      "Me chama no zap depois",
      "Manda whats quando puder",
    ];

    for (const sample of blockedSamples) {
      const res = checkPersonalContact(sample);
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.message).toBe(PII_BLOCK_MESSAGE);
      }
    }
  });

  it("permite textos comuns e links públicos http/https, extraindo domínios com segurança", () => {
    const text =
      "Veja essa referência de blusa terracota em https://loja.exemplo.com.br/blusa-terracota e também http://referencia.org/paleta.";
    const res = checkPersonalContact(text);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.externalLinks).toEqual([
        "https://loja.exemplo.com.br/blusa-terracota",
        "http://referencia.org/paleta",
      ]);
    }

    const segments = splitTextWithPublicLinks(text);
    const links = segments.filter((s) => s.kind === "link");
    expect(links).toHaveLength(2);
    expect(links[0]).toMatchObject({
      kind: "link",
      hostname: "loja.exemplo.com.br",
    });
    expect(links[1]).toMatchObject({
      kind: "link",
      hostname: "referencia.org",
    });
  });

  it("rejeita protocolos perigosos e hosts de mensageria direta na sanitização de URL", () => {
    expect(sanitizePublicHttpUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizePublicHttpUrl("data:text/html,<h1>x</h1>")).toBeNull();
    expect(sanitizePublicHttpUrl("https://wa.me/5511999999999")).toBeNull();
    expect(sanitizePublicHttpUrl("https://t.me/usuario")).toBeNull();
    expect(
      extractPublicLinks("Confira https://wa.me/123 e https://site.com/look"),
    ).toEqual(["https://site.com/look"]);
  });
});
