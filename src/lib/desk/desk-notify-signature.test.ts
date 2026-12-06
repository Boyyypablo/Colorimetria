import { describe, expect, it } from "vitest";
import {
  DESK_NOTIFY_MAX_SKEW_SECONDS,
  deskNotifySecret,
  signDeskNotify,
  verifyDeskNotify,
} from "./desk-notify-signature";

const SECRET = "s".repeat(40);
const BODY = JSON.stringify({ threadId: "t1", messageId: "m1" });
const NOW = 1_800_000_000;

describe("assinatura do aviso painel → app da cliente", () => {
  it("aceita a assinatura feita com o mesmo segredo e corpo", () => {
    const header = signDeskNotify(SECRET, BODY, NOW);
    expect(verifyDeskNotify(SECRET, header, BODY, NOW + 5)).toBe(true);
  });

  it("recusa segredo diferente, corpo alterado e cabeçalho ausente ou malformado", () => {
    const header = signDeskNotify(SECRET, BODY, NOW);
    expect(verifyDeskNotify("x".repeat(40), header, BODY, NOW)).toBe(false);
    expect(verifyDeskNotify(SECRET, header, BODY.replace("m1", "m2"), NOW)).toBe(false);
    expect(verifyDeskNotify(SECRET, null, BODY, NOW)).toBe(false);
    expect(verifyDeskNotify(SECRET, "t=abc,v1=00", BODY, NOW)).toBe(false);
    expect(verifyDeskNotify(SECRET, header.replace(/.$/, "g"), BODY, NOW)).toBe(false);
  });

  it("recusa carimbo de tempo fora da janela (replay antigo ou relógio adiantado)", () => {
    const header = signDeskNotify(SECRET, BODY, NOW);
    expect(verifyDeskNotify(SECRET, header, BODY, NOW + DESK_NOTIFY_MAX_SKEW_SECONDS)).toBe(true);
    expect(verifyDeskNotify(SECRET, header, BODY, NOW + DESK_NOTIFY_MAX_SKEW_SECONDS + 1)).toBe(false);
    expect(verifyDeskNotify(SECRET, header, BODY, NOW - DESK_NOTIFY_MAX_SKEW_SECONDS - 1)).toBe(false);
  });

  it("só liga com segredo de 32+ caracteres", () => {
    expect(deskNotifySecret({})).toBeNull();
    expect(deskNotifySecret({ DESK_NOTIFY_SECRET: "curto" })).toBeNull();
    expect(deskNotifySecret({ DESK_NOTIFY_SECRET: `  ${SECRET}  ` })).toBe(SECRET);
  });
});
