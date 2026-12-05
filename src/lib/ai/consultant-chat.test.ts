import { afterEach, describe, expect, it } from "vitest";
import {
  buildConsultantChatSystemPrompt,
  sanitizeAiReply,
  trimConversationHistory,
} from "@/lib/ai/consultant-chat";
import {
  isConsultantChatAiConfigured,
  resolveChatAiConfig,
  shouldRespectAssignedConsultant,
} from "@/lib/ai/consultant-chat-provider";
import { selectKnowledgeCardsForChat } from "@/lib/knowledge/chat-retrieval";

const ENV_KEYS = [
  "CONSULTANT_CHAT_AI",
  "CONSULTANT_CHAT_AI_MODEL",
  "CONSULTANT_CHAT_AI_API_KEY",
  "CONSULTANT_CHAT_AI_BASE_URL",
  "CONSULTANT_CHAT_AI_NAME",
  "CONSULTANT_CHAT_AI_EXTRA_INSTRUCTIONS",
  "CONSULTANT_CHAT_AI_RESPECT_ASSIGNEE",
  "CONSULTANT_AI_MODEL",
  "GEMINI_API_KEY",
  "GOOGLE_GENERATIVE_AI_API_KEY",
  "GOOGLE_API_KEY",
  "AI_GATEWAY_API_KEY",
  "OPENAI_API_KEY",
  "OPENAI_BASE_URL",
  "OPENAI_MODEL",
  "ANTHROPIC_API_KEY",
  "ANTHROPIC_MODEL",
  "VERCEL",
] as const;

const snapshot = Object.fromEntries(
  ENV_KEYS.map((k) => [k, process.env[k]]),
) as Record<string, string | undefined>;

function clearAiEnv() {
  for (const k of ENV_KEYS) {
    delete process.env[k];
  }
}

afterEach(() => {
  for (const k of ENV_KEYS) {
    const v = snapshot[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

describe("resolveChatAiConfig", () => {
  it("retorna null sem nenhuma chave configurada", () => {
    clearAiEnv();
    expect(resolveChatAiConfig()).toBeNull();
    expect(isConsultantChatAiConfigured()).toBe(false);
  });

  it("respeita CONSULTANT_CHAT_AI=off mesmo com chave presente", () => {
    clearAiEnv();
    process.env.CONSULTANT_CHAT_AI = "off";
    process.env.GEMINI_API_KEY = "AIzaSyFakeKeyForTesting12345";
    expect(resolveChatAiConfig()).toBeNull();
  });

  it("ativa Gemini automaticamente quando GEMINI_API_KEY está configurada", () => {
    clearAiEnv();
    process.env.GEMINI_API_KEY = "AIzaSyFakeKeyForTesting12345";
    const cfg = resolveChatAiConfig();
    expect(cfg?.provider).toBe("gemini");
    expect(cfg?.model).toBe("gemini-2.5-flash");
  });

  it("ativa OpenAI-compatível automaticamente quando OPENAI_API_KEY está configurada", () => {
    clearAiEnv();
    process.env.OPENAI_API_KEY = "sk-test-1234567890";
    process.env.OPENAI_BASE_URL = "https://openrouter.ai/api/v1/";
    process.env.CONSULTANT_CHAT_AI_MODEL = "openai/gpt-4o-mini";
    const cfg = resolveChatAiConfig();
    expect(cfg).toMatchObject({
      provider: "openai",
      model: "openai/gpt-4o-mini",
      baseUrl: "https://openrouter.ai/api/v1",
    });
  });

  it("ativa Anthropic quando ANTHROPIC_API_KEY está configurada", () => {
    clearAiEnv();
    process.env.ANTHROPIC_API_KEY = "sk-ant-test-12345";
    const cfg = resolveChatAiConfig();
    expect(cfg?.provider).toBe("anthropic");
    expect(cfg?.model).toBe("claude-3-5-haiku-latest");
  });

  it("respeita consultora humana atribuída por padrão e permite sobrescrever", () => {
    clearAiEnv();
    expect(shouldRespectAssignedConsultant()).toBe(true);
    process.env.CONSULTANT_CHAT_AI_RESPECT_ASSIGNEE = "false";
    expect(shouldRespectAssignedConsultant()).toBe(false);
  });
});

describe("buildConsultantChatSystemPrompt", () => {
  it("injeta persona, estação oficial, coaching, cards relevantes e instruções extras", () => {
    clearAiEnv();
    process.env.CONSULTANT_CHAT_AI_EXTRA_INSTRUCTIONS =
      "Assine sempre com carinho sem exagerar nos emojis.";

    const cards = selectKnowledgeCardsForChat({
      message: "Posso fazer mechas acobreadas no cabelo?",
      seasonId: "bright_winter",
      goals: ["cabelo"],
      limit: 5,
    });

    const prompt = buildConsultantChatSystemPrompt({
      clientName: "Mariana",
      cityState: "São Paulo - SP",
      about: "Gosta de looks modernos para trabalho",
      context: "trabalho",
      goals: ["harmonia", "cabelo"],
      intention: "Quero iluminar o cabelo sem apagar meu rosto",
      status: "READY",
      consultantApproved: false,
      confidence: 0.78,
      undertoneLabel: "frio",
      season: {
        id: "bright_winter",
        namePt: "Inverno Brilhante",
        nameEn: "Bright Winter",
        temperature: "cool",
        value: "deep",
        chroma: "bright",
        description: "Cores frias, puras e de alto brilho.",
        useColors: ["#0047AB", "#E0115F"],
        avoidColors: ["#BA9263"],
        clothing: [{ label: "Azul Cobalto", hex: "#0047AB" }],
        lipstick: [{ label: "Framboesa Vivo", hex: "#E0115F" }],
        eyeshadow: [],
        base: [],
      },
      features: {
        featureSchemaVersion: 1,
        lab: { L: 65, a: 4, b: -3 },
        labUndertone: { L: 65, a: 4, b: -3 },
        labHair: { L: 20, a: 1, b: -1 },
        labEyes: null,
        temperatureScore: -7,
        valueScore: 52,
        chromaScore: 22,
        contrastScore: 36,
        contrastSource: "skin_hair",
        skinPixelRatio: 0.14,
        sampleCount: 120,
        detectorProvider: "blazeface",
        faceBox: null,
        roiLabs: [],
      },
      photoQuality: {
        width: 800,
        height: 1000,
        faceLikeDetected: true,
        faceDetected: true,
        detectorProvider: "blazeface",
        usedFaceFallback: false,
        lightingWarning: false,
        roiConsistencyWarning: false,
        qualityBand: "boa",
        warnings: [],
        failedTips: [],
      },
      consultantPlanSummary: "Valorizar contraste alto com tons frios e brilhantes.",
      humanReviewNotes: [],
      cards,
      personaName: "Clara",
    });

    expect(prompt).toContain("Mariana");
    expect(prompt).toContain("Inverno Brilhante");
    expect(prompt).toContain("Primavera Brilhante");
    expect(prompt).toContain("Contraste facial: alto");
    expect(prompt).toContain("Cabelo: quente, frio e complementares");
    expect(prompt).toContain("Nunca troque nem contradiga a estação");
    expect(prompt).toContain("Assine sempre com carinho");
    expect(prompt).toContain("Seu nome de atendimento neste chat é Clara.");
    expect(prompt).not.toContain("#0047AB");
    expect(prompt).not.toContain("bright_winter");
    expect(prompt).not.toContain("###");
  });
});

describe("trimConversationHistory & sanitizeAiReply", () => {
  it("garante alternância estrita começando em user e mescla turnos seguidos", () => {
    const trimmed = trimConversationHistory([
      { role: "assistant", content: "Oi!" },
      { role: "user", content: "  Tenho dúvida sobre batom  " },
      { role: "assistant", content: "   " },
      { role: "user", content: "Qual cor usar?" },
    ]);
    expect(trimmed).toEqual([
      { role: "user", content: "Tenho dúvida sobre batom\n\nQual cor usar?" },
    ]);
  });

  it("limpa prefixos robóticos, markdown, tópicos e códigos hex", () => {
    expect(sanitizeAiReply('"Consultora: Oi Ana! Para a sua cartela..."')).toBe(
      "Oi Ana! Para a sua cartela...",
    );
    expect(
      sanitizeAiReply(
        "**Como usar:**\n* **Peça:** Combine com terracota (#E76F51) ou verde-água (#2A9D8F).",
      ),
    ).toBe("Como usar:\nPeça: Combine com terracota ou verde-água.");
  });
});
