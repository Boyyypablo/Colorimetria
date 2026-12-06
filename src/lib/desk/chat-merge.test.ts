import { describe, expect, it } from "vitest";
import { chatCursor, mergeChatMessages } from "./chat-merge";

type Msg = { id: string; createdAt: string; body: string };

const m = (id: string, minute: number, body = id): Msg => ({
  id,
  createdAt: new Date(Date.UTC(2026, 11, 6, 10, minute)).toISOString(),
  body,
});

describe("mergeChatMessages", () => {
  it("acrescenta mensagens novas no fim", () => {
    const current = [m("a", 1), m("b", 2)];
    const out = mergeChatMessages(current, [m("c", 3)]);
    expect(out.map((x) => x.id)).toEqual(["a", "b", "c"]);
  });

  it("sem novidade devolve a mesma referência", () => {
    const current = [m("a", 1)];
    expect(mergeChatMessages(current, [])).toBe(current);
    expect(mergeChatMessages(current, [current[0]!])).toBe(current);
  });

  it("deduplica por id e a versão nova vence", () => {
    const current = [m("a", 1), m("b", 2, "antigo")];
    const out = mergeChatMessages(current, [m("b", 2, "novo"), m("c", 3)]);
    expect(out.map((x) => x.id)).toEqual(["a", "b", "c"]);
    expect(out.find((x) => x.id === "b")!.body).toBe("novo");
  });

  it("mantém a ordem por data mesmo com chegada fora de ordem", () => {
    const current = [m("a", 1), m("d", 4)];
    const out = mergeChatMessages(current, [m("c", 3), m("b", 2)]);
    expect(out.map((x) => x.id)).toEqual(["a", "b", "c", "d"]);
  });

  it("no empate de horário ordena por id, como o servidor", () => {
    const out = mergeChatMessages([m("b", 5)], [m("a", 5), m("c", 5)]);
    expect(out.map((x) => x.id)).toEqual(["a", "b", "c"]);
  });

  it("junta numa lista vazia (primeira carga)", () => {
    const out = mergeChatMessages([], [m("b", 2), m("a", 1)]);
    expect(out.map((x) => x.id)).toEqual(["a", "b"]);
  });

  it("não altera os arrays recebidos", () => {
    const current = [m("a", 1)];
    const incoming = [m("b", 2)];
    mergeChatMessages(current, incoming);
    expect(current.map((x) => x.id)).toEqual(["a"]);
    expect(incoming.map((x) => x.id)).toEqual(["b"]);
  });
});

describe("chatCursor", () => {
  it("é o id da última mensagem confirmada", () => {
    expect(chatCursor([m("a", 1), m("b", 2)])).toBe("b");
  });
  it("é null sem mensagens", () => {
    expect(chatCursor([])).toBeNull();
  });
});
