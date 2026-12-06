import { describe, expect, it } from "vitest";
import {
  buildQuickReplies,
  canEditQuickReply,
  extractFirstName,
  renderQuickReply,
} from "./quick-replies";

describe("renderQuickReply", () => {
  it("preenche saudação, nome e cartela", () => {
    expect(
      renderQuickReply("{saudacao} Vamos olhar a {cartela}.", {
        clientName: "Ana Souza",
        seasonName: "Inverno Frio",
      }),
    ).toBe("Olá, Ana! Vamos olhar a cartela Inverno Frio.");
  });

  it("usa formas neutras sem nome nem estação", () => {
    expect(
      renderQuickReply("{saudacao} Podemos começar pela {cartela} ({estacao}).", {
        clientName: "cliente@email.com",
        seasonName: null,
      }),
    ).toBe("Olá! Podemos começar pela sua cartela (sua estação).");
  });

  it("não deixa espaço sobrando quando {nome} fica vazio", () => {
    expect(renderQuickReply("Oi {nome}, tudo bem?", { clientName: "" })).toBe(
      "Oi, tudo bem?",
    );
  });

  it("nunca usa e-mail como nome", () => {
    expect(extractFirstName("ana@x.com")).toBeNull();
    expect(extractFirstName("Cliente")).toBeNull();
    expect(extractFirstName("Bia Lima")).toBe("Bia");
  });
});

describe("buildQuickReplies", () => {
  it("coloca as da consultora antes das da equipe", () => {
    const list = buildQuickReplies(
      [
        { id: "t1", title: "Equipe", body: "{saudacao}", ownerId: null, sortOrder: 10 },
        { id: "m1", title: "Minha", body: "Oi {nome}", ownerId: "u1", sortOrder: 50 },
      ],
      { clientName: "Ana" },
    );
    expect(list.map((r) => r.id)).toEqual(["m1", "t1"]);
    expect(list[0]!.body).toBe("Oi Ana");
    expect(list[1]!.shared).toBe(true);
  });
});

describe("canEditQuickReply", () => {
  it("só a dona edita as próprias; só ADMIN edita as da equipe", () => {
    const consultant = { id: "u1", role: "CONSULTANT" };
    const admin = { id: "a1", role: "ADMIN" };
    expect(canEditQuickReply({ ownerId: "u1" }, consultant)).toBe(true);
    expect(canEditQuickReply({ ownerId: "u2" }, consultant)).toBe(false);
    expect(canEditQuickReply({ ownerId: null }, consultant)).toBe(false);
    expect(canEditQuickReply({ ownerId: null }, admin)).toBe(true);
  });
});
