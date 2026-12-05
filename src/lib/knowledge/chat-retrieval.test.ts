import { describe, expect, it } from "vitest";
import { selectKnowledgeCardsForChat } from "@/lib/knowledge/chat-retrieval";

describe("selectKnowledgeCardsForChat", () => {
  it("recupera cards de colorimetria capilar quando a cliente pergunta sobre cabelo", () => {
    const cards = selectKnowledgeCardsForChat({
      message: "Posso pintar o cabelo de acobreado ou fazer mechas loiras?",
      seasonId: "bright_winter",
      goals: ["harmonia"],
      limit: 6,
    });

    const ids = cards.map((c) => c.id);
    expect(ids).toContain("hair-complements");
    expect(ids).toContain("hair-harmony-steps");
    expect(ids).toContain("bright-winter");
  });

  it("recupera cards de maquiagem e visagismo quando a dúvida é sobre batom/blush/contorno", () => {
    const cards = selectKnowledgeCardsForChat({
      message: "Qual blush e contorno combinam mais com meu rosto?",
      seasonId: "soft_autumn",
      goals: ["maquiagem"],
      limit: 6,
    });

    const ids = cards.map((c) => c.id);
    expect(ids).toContain("makeup-blush-map");
    expect(ids).toContain("face-shapes-contour");
    expect(ids).toContain("soft-seasons");
  });

  it("não vaza cards exclusivos de outras estações nem cards internos de engenharia", () => {
    const cards = selectKnowledgeCardsForChat({
      message: "Quero entender minha cartela e minhas cores",
      seasonId: "bright_spring",
      limit: 12,
    });

    const ids = cards.map((c) => c.id);
    expect(ids).toContain("bright-spring");
    expect(ids).not.toContain("bright-winter");
    expect(ids).not.toContain("soft-seasons");
    expect(ids).not.toContain("consultant-gold");
    expect(ids).not.toContain("llm-does-not-classify");
  });

  it("usa o contexto recente da conversa para perguntas curtas de continuação", () => {
    const cards = selectKnowledgeCardsForChat({
      message: "E se eu usar na calça?",
      recentMessages: [
        "Eu amo usar preto e cores fora da paleta, preciso jogar tudo fora?",
      ],
      seasonId: "light_spring",
      limit: 6,
    });

    const ids = cards.map((c) => c.id);
    expect(ids).toContain("off-palette");
  });

  it("funciona também quando a cliente pergunta em inglês", () => {
    const cards = selectKnowledgeCardsForChat({
      message: "Should I wear gold or silver jewelry and glasses?",
      seasonId: "bright_winter",
      limit: 6,
    });

    const ids = cards.map((c) => c.id);
    expect(ids).toContain("metals-glasses");
  });
});
