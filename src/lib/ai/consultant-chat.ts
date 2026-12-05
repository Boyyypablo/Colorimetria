import { generateText } from "ai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import {
  CONSULTANT_CHAT_PERSONA,
  getConsultantChatDisplayName,
  getConsultantChatExtraInstructions,
} from "../../../data/knowledge/consultant-persona";
import { prisma } from "@/lib/db/prisma";
import { resolveColorName } from "@/lib/color/color-names";
import { getSeasonById } from "@/lib/color/recommendations";
import {
  buildSeasonCoaching,
  contrastBandFromScore,
  contrastBandLabel,
} from "@/lib/color/season-knowledge";
import type { ColorFeatures, PhotoQuality } from "@/lib/color/types";
import { parseConsultantPlan } from "@/lib/ai/consultant";
import {
  resolveChatAiConfig,
  resolveChatAiTimeoutMs,
  type ChatAiConfig,
  type ChatAiProvider,
} from "@/lib/ai/consultant-chat-provider";
import { ollamaChatText } from "@/lib/ai/ollama";
import { checkPersonalContact } from "@/lib/desk/pii-filter";
import { selectKnowledgeCardsForChat } from "@/lib/knowledge/chat-retrieval";
import { evaluateWithRubric } from "@/lib/knowledge/evaluate";
import type { KnowledgeCard } from "@/lib/knowledge/types";

export type ChatTurn = {
  role: "user" | "assistant";
  content: string;
};

export type ConsultantChatContextInput = {
  clientName: string;
  cityState: string | null;
  about: string | null;
  context: string;
  goals: string[];
  intention: string | null;
  status: string;
  consultantApproved: boolean;
  confidence: number | null;
  undertoneLabel: string | null;
  season: {
    id: string;
    namePt: string;
    nameEn: string;
    temperature: string;
    value: string;
    chroma: string;
    description: string;
    useColors: string[];
    avoidColors: string[];
    clothing: unknown;
    lipstick: unknown;
    eyeshadow: unknown;
    base: unknown;
  } | null;
  features: ColorFeatures | null;
  photoQuality: PhotoQuality | null;
  consultantPlanSummary: string | null;
  humanReviewNotes: string[];
  cards: KnowledgeCard[];
  personaName?: string | null;
};

export type GenerateConsultantChatReplyResult =
  | {
      ok: true;
      reply: string;
      provider: ChatAiProvider;
      model: string;
      cardIds: string[];
    }
  | {
      ok: false;
      reason: "disabled" | "not_found" | "empty" | "pii_blocked" | "error";
      error?: string;
    };

const MAX_HISTORY_MESSAGES = 16;
const MAX_HISTORY_CHARS = 9000;
const MAX_REPLY_CHARS = 1900;

function asColorFeatures(raw: unknown): ColorFeatures | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.temperatureScore !== "number" ||
    typeof obj.valueScore !== "number" ||
    typeof obj.chromaScore !== "number" ||
    typeof obj.contrastScore !== "number"
  ) {
    return null;
  }
  return raw as ColorFeatures;
}

function asPhotoQuality(raw: unknown): PhotoQuality | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.faceDetected !== "boolean") return null;
  return raw as PhotoQuality;
}

function parseStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is string => typeof item === "string");
}

function formatHexList(hexes: string[], limit: number): string {
  if (hexes.length === 0) return "não informado";
  const names = hexes.slice(0, limit).map((hex) => resolveColorName(hex));
  return [...new Set(names)].join(", ");
}

function formatSwatchList(raw: unknown, limit: number): string {
  if (!Array.isArray(raw) || raw.length === 0) return "";
  const items: string[] = [];
  for (const entry of raw.slice(0, limit)) {
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    const rawLabel =
      typeof obj.label === "string"
        ? obj.label.trim()
        : typeof obj.name === "string"
          ? obj.name.trim()
          : "";
    const hex = typeof obj.hex === "string" ? obj.hex.trim() : "";
    const rawNote =
      typeof obj.why === "string"
        ? obj.why.trim()
        : typeof obj.note === "string"
          ? obj.note.trim()
          : "";
    if (!rawLabel && !hex) continue;
    const label = rawLabel || (hex ? resolveColorName(hex) : "");
    items.push(rawNote ? `${label} (${rawNote})` : label);
  }
  return items.join("; ");
}

function formatPhotoCaveats(
  status: string,
  confidence: number | null,
  photoQuality: PhotoQuality | null,
): string | null {
  const caveats: string[] = [];
  if (status === "NEEDS_REVIEW") {
    caveats.push("análise marcada para revisão complementar");
  }
  if (confidence != null && confidence < 0.55) {
    caveats.push("confiança moderada/baixa na leitura automática");
  }
  if (photoQuality?.qualityBand === "ruim") {
    caveats.push("iluminação ou nitidez abaixo do ideal na foto");
  }
  if (photoQuality?.lightingWarning) {
    caveats.push("alerta de iluminação na foto");
  }
  if (photoQuality?.intake?.makeupOnPhoto) {
    caveats.push("cliente informou uso de maquiagem na foto");
  }
  if (photoQuality?.intake?.artificialLight) {
    caveats.push("cliente informou luz artificial na foto");
  }
  if (photoQuality?.intake?.dyedHair) {
    caveats.push("cliente informou cabelo tingido na foto");
  }
  return caveats.length > 0 ? caveats.join("; ") : null;
}

function formatCardsAsPlainNotes(cards: KnowledgeCard[]): string {
  if (cards.length === 0) return "";
  return cards
    .slice(0, 6)
    .map((c) => {
      const doTip = c.do[0] ? ` ${c.do[0]}` : "";
      const dontTip = c.dont[0] ? ` ${c.dont[0]}` : "";
      return `${c.title}: ${c.body}${doTip}${dontTip}`;
    })
    .join("\n");
}

/**
 * Monta o system prompt completo combinando persona, regras de segurança,
 * dossiê individual da cliente, orientações da estação e conhecimento do projeto
 * em prosa limpa (sem markdown, sem IDs técnicos e sem códigos hex).
 */
export function buildConsultantChatSystemPrompt(
  ctx: ConsultantChatContextInput,
): string {
  const sections: string[] = [];

  const personaName = ctx.personaName?.trim();
  const intro = personaName
    ? `${CONSULTANT_CHAT_PERSONA.rolePrompt}\n\nSeu nome de atendimento neste chat é ${personaName}.`
    : CONSULTANT_CHAT_PERSONA.rolePrompt;
  sections.push(intro);

  sections.push(
    `Cuidados importantes: ${CONSULTANT_CHAT_PERSONA.guardrails.join(" ")}`,
  );

  const extra = getConsultantChatExtraInstructions();
  if (extra) {
    sections.push(`Instruções adicionais do atendimento: ${extra}`);
  }

  // Dossiê da cliente (sem IDs técnicos como true_spring nem códigos #HEX)
  const dossierLines: string[] = [];
  dossierLines.push(`Cliente: ${ctx.clientName}`);
  if (ctx.cityState) dossierLines.push(`Região: ${ctx.cityState}`);
  if (ctx.about) dossierLines.push(`Sobre a cliente: ${ctx.about}`);
  if (ctx.intention) dossierLines.push(`O que ela busca: ${ctx.intention}`);
  if (ctx.goals.length > 0) {
    dossierLines.push(`Interesses marcados: ${ctx.goals.join(", ")}`);
  }
  dossierLines.push(`Contexto principal: ${ctx.context}`);

  if (ctx.season) {
    dossierLines.push(
      `Estação oficial (não alterar): ${ctx.season.namePt}`,
    );
    if (ctx.undertoneLabel) {
      dossierLines.push(`Subtom: ${ctx.undertoneLabel}`);
    }
    if (ctx.features) {
      const band = contrastBandFromScore(ctx.features.contrastScore);
      dossierLines.push(`Contraste facial: ${contrastBandLabel(band)}`);
    }
    if (ctx.consultantApproved) {
      dossierLines.push("Status: cartela validada pela consultora.");
    }
    dossierLines.push(`Resumo da estação: ${ctx.season.description}`);
    dossierLines.push(
      `Cores que valorizam: ${formatHexList(ctx.season.useColors, 8)}`,
    );
    dossierLines.push(
      `Cores para afastar do rosto: ${formatHexList(ctx.season.avoidColors, 6)}`,
    );

    const clothing = formatSwatchList(ctx.season.clothing, 5);
    const lipstick = formatSwatchList(ctx.season.lipstick, 4);
    const eyeshadow = formatSwatchList(ctx.season.eyeshadow, 4);
    const base = formatSwatchList(ctx.season.base, 3);
    if (clothing) dossierLines.push(`Sugestões de roupas: ${clothing}`);
    if (lipstick) dossierLines.push(`Batons: ${lipstick}`);
    if (eyeshadow) dossierLines.push(`Sombras: ${eyeshadow}`);
    if (base) dossierLines.push(`Bases: ${base}`);
  } else {
    dossierLines.push(
      "Estação oficial: ainda não definida — oriente de forma geral sem inventar estação.",
    );
  }

  const caveats = formatPhotoCaveats(
    ctx.status,
    ctx.confidence,
    ctx.photoQuality,
  );
  if (caveats) {
    dossierLines.push(`Ressalvas da foto: ${caveats}`);
  }

  if (ctx.consultantPlanSummary) {
    dossierLines.push(`Resumo da análise: ${ctx.consultantPlanSummary}`);
  }
  if (ctx.humanReviewNotes.length > 0) {
    dossierLines.push(
      `Observações da consultoria: ${ctx.humanReviewNotes.join(" | ")}`,
    );
  }

  sections.push(`Dossiê da cliente:\n${dossierLines.join("\n")}`);

  // Orientações específicas da estação (conhecimento curado do projeto)
  if (ctx.season) {
    const seasonDef = getSeasonById(ctx.season.id);
    if (seasonDef) {
      const coaching = buildSeasonCoaching(seasonDef, {
        contrastScore: ctx.features?.contrastScore,
        getSeasonName: (id) => getSeasonById(id)?.namePt,
      });

      const coachingLines: string[] = [];
      if (coaching.sisterNote) coachingLines.push(coaching.sisterNote);
      if (coaching.contrastTip) coachingLines.push(coaching.contrastTip);
      if (coaching.styleTips.length > 0) {
        coachingLines.push(`Estilo e metais: ${coaching.styleTips.slice(0, 4).join(" ")}`);
      }
      if (coaching.makeupTips.length > 0) {
        coachingLines.push(`Maquiagem: ${coaching.makeupTips.slice(0, 3).join(" ")}`);
      }
      if (coaching.hairTips.length > 0) {
        coachingLines.push(`Cabelo: ${coaching.hairTips.slice(0, 3).join(" ")}`);
      }
      if (coaching.avoidNotes.length > 0) {
        coachingLines.push(`Evitar perto do rosto: ${coaching.avoidNotes.join(" ")}`);
      }
      if (coaching.offPaletteTips.length > 0) {
        coachingLines.push(
          `Fora da paleta: ${coaching.offPaletteTips.slice(0, 2).join(" ")}`,
        );
      }
      if (coachingLines.length > 0) {
        sections.push(
          `Notas práticas de ${ctx.season.namePt}:\n${coachingLines.join("\n")}`,
        );
      }
    }
  }

  const plainNotes = formatCardsAsPlainNotes(ctx.cards);
  if (plainNotes) {
    sections.push(`Base de apoio para esta dúvida:\n${plainNotes}`);
  }

  return sections.join("\n\n");
}

/**
 * Mantém a janela recente do histórico (turnos mais novos dentro do limite),
 * garantindo que sempre termine com uma mensagem da cliente (`user`).
 */
export function trimConversationHistory(turns: ChatTurn[]): ChatTurn[] {
  const cleaned = turns
    .map((t) => ({
      role: t.role,
      // Limpa markdown/hex de turnos antigos do assistant para não contaminar novas respostas
      content:
        t.role === "assistant" ? sanitizeAiReply(t.content) : t.content.trim(),
    }))
    .filter((t) => t.content.length > 0);

  if (cleaned.length === 0) return [];

  const sliced = cleaned.slice(-MAX_HISTORY_MESSAGES);
  const kept: ChatTurn[] = [];
  let totalChars = 0;

  for (let i = sliced.length - 1; i >= 0; i -= 1) {
    const turn = sliced[i]!;
    if (kept.length > 0 && totalChars + turn.content.length > MAX_HISTORY_CHARS) {
      break;
    }
    kept.unshift(turn);
    totalChars += turn.content.length;
  }

  // Garante que o histórico comece em turno de user para compatibilidade com Anthropic/Gemini
  while (kept.length > 1 && kept[0]?.role !== "user") {
    kept.shift();
  }

  // Mescla turnos consecutivos do mesmo papel para garantir alternância estrita (Anthropic/Gemini)
  const merged: ChatTurn[] = [];
  for (const turn of kept) {
    const prev = merged[merged.length - 1];
    if (prev && prev.role === turn.role) {
      prev.content = `${prev.content}\n\n${turn.content}`;
    } else {
      merged.push({ ...turn });
    }
  }

  return merged;
}

export function sanitizeAiReply(raw: string): string {
  let text = raw.trim();
  // Remove aspas envolvendo a resposta inteira caso algum modelo devolva citado
  if (
    (text.startsWith('"') && text.endsWith('"')) ||
    (text.startsWith("“") && text.endsWith("”"))
  ) {
    text = text.slice(1, -1).trim();
  }
  // Remove prefixo acidental "Consultora:" / "Resposta:"
  text = text.replace(
    /^(?:sua\s+consultora|consultora|assistente|resposta)\s*:\s*/i,
    "",
  );
  // Remove marcações markdown (**negrito**, *itálico*, ### títulos, __sublinhado__)
  text = text.replace(/^#{1,6}\s+/gm, "");
  text = text.replace(/\*\*([^*]+)\*\*/g, "$1");
  text = text.replace(/__([^_]+)__/g, "$1");
  text = text.replace(/(^|\s)\*([^*\n]+)\*(?=\s|[.,!?;:]|$)/g, "$1$2");
  // Remove códigos hexadecimais (#E76F51) que não soam naturais na conversa
  text = text.replace(/\s*\(\s*#[0-9A-Fa-f]{6}\s*\)/g, "");
  text = text.replace(/\s+#[0-9A-Fa-f]{6}\b/g, "");
  text = text.replace(/#[0-9A-Fa-f]{6}\b/g, "");
  // Converte tópicos em texto corrido natural
  text = text
    .split(/\r?\n/)
    .map((line) =>
      line
        .replace(/^\s*[-*•]\s+/, "")
        .replace(/^\s*\d+[.)]\s+/, "")
        .trim(),
    )
    .join("\n");
  text = text.replace(/[ \t]{2,}/g, " ");
  text = text.replace(/\s+([.,!?;:])/g, "$1");
  text = text.replace(/\n{3,}/g, "\n\n").trim();

  if (text.length > MAX_REPLY_CHARS) {
    const cut = text.slice(0, MAX_REPLY_CHARS);
    const lastPeriod = Math.max(
      cut.lastIndexOf("."),
      cut.lastIndexOf("!"),
      cut.lastIndexOf("?"),
    );
    text = lastPeriod > 400 ? cut.slice(0, lastPeriod + 1).trim() : `${cut.trim()}…`;
  }
  return text;
}

async function callGemini(
  config: ChatAiConfig,
  system: string,
  messages: ChatTurn[],
  signal: AbortSignal,
): Promise<string> {
  const model = config.useVercelGateway
    ? config.model
    : createGoogleGenerativeAI({ apiKey: config.apiKey! })(config.model);

  const { text } = await generateText({
    model,
    system,
    messages,
    temperature: 0.7,
    maxOutputTokens: 260,
    abortSignal: signal,
  });
  return text;
}

async function callOpenAiCompatible(
  config: ChatAiConfig,
  system: string,
  messages: ChatTurn[],
  signal: AbortSignal,
): Promise<string> {
  const res = await fetch(`${config.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      temperature: 0.7,
      max_tokens: 260,
      messages: [{ role: "system", content: system }, ...messages],
    }),
    signal,
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`OpenAI-compatible API ${res.status}: ${detail.slice(0, 180)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string | null } }>;
  };
  return data.choices?.[0]?.message?.content ?? "";
}

async function callAnthropic(
  config: ChatAiConfig,
  system: string,
  messages: ChatTurn[],
  signal: AbortSignal,
): Promise<string> {
  const res = await fetch(`${config.baseUrl}/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": config.apiKey!,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: config.model,
      max_tokens: 260,
      temperature: 0.7,
      system,
      messages,
    }),
    signal,
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Anthropic API ${res.status}: ${detail.slice(0, 180)}`);
  }

  const data = (await res.json()) as {
    content?: Array<{ type?: string; text?: string }>;
  };
  return (data.content ?? [])
    .filter((block) => block.type === "text" && typeof block.text === "string")
    .map((block) => block.text!)
    .join("\n");
}

async function invokeChatProvider(
  config: ChatAiConfig,
  system: string,
  messages: ChatTurn[],
  timeoutMs: number,
): Promise<string> {
  if (config.provider === "ollama") {
    return ollamaChatText({
      system,
      messages,
      model: config.model,
      temperature: 0.55,
      timeoutMs,
    });
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    if (config.provider === "gemini") {
      return await callGemini(config, system, messages, ctrl.signal);
    }
    if (config.provider === "openai") {
      return await callOpenAiCompatible(config, system, messages, ctrl.signal);
    }
    return await callAnthropic(config, system, messages, ctrl.signal);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Gera a resposta da consultora IA para a última mensagem da cliente,
 * usando o dossiê da análise, o histórico compartilhado do chat e o
 * conhecimento de colorimetria/visagismo do projeto.
 */
export async function generateConsultantChatReply(opts: {
  analysisId: string;
  threadId: string;
  latestClientMessage: string;
  locale?: "pt" | "en";
}): Promise<GenerateConsultantChatReplyResult> {
  const config = resolveChatAiConfig();
  if (!config) {
    return { ok: false, reason: "disabled" };
  }

  const [analysis, sharedRows] = await Promise.all([
    prisma.analysis.findUnique({
      where: { id: opts.analysisId },
      select: {
        status: true,
        confidence: true,
        undertoneLabel: true,
        context: true,
        goals: true,
        intention: true,
        features: true,
        photoQuality: true,
        consultantPlan: true,
        consultantApproved: true,
        season: {
          select: {
            id: true,
            namePt: true,
            nameEn: true,
            temperature: true,
            value: true,
            chroma: true,
            description: true,
            useColors: true,
            avoidColors: true,
            clothing: true,
            lipstick: true,
            eyeshadow: true,
            base: true,
          },
        },
        overrideSeason: {
          select: {
            id: true,
            namePt: true,
            nameEn: true,
            temperature: true,
            value: true,
            chroma: true,
            description: true,
            useColors: true,
            avoidColors: true,
            clothing: true,
            lipstick: true,
            eyeshadow: true,
            base: true,
          },
        },
        user: {
          select: {
            name: true,
            city: true,
            state: true,
            about: true,
          },
        },
        reviews: {
          where: { notes: { not: null } },
          orderBy: { createdAt: "desc" },
          take: 2,
          select: { notes: true },
        },
      },
    }),
    prisma.deskMessage.findMany({
      where: {
        threadId: opts.threadId,
        role: { in: ["CLIENT", "CONSULTANT"] },
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: 30,
      select: {
        role: true,
        body: true,
      },
    }),
  ]);

  if (!analysis) {
    return { ok: false, reason: "not_found" };
  }

  const effectiveSeason = analysis.overrideSeason ?? analysis.season;
  const features = asColorFeatures(analysis.features);
  const photoQuality = asPhotoQuality(analysis.photoQuality);

  let rubricCardIds: string[] = [];
  if (features && effectiveSeason) {
    try {
      const opinion = evaluateWithRubric({
        features,
        photoQuality: photoQuality ?? undefined,
        seasonId: effectiveSeason.id,
        goals: analysis.goals,
      });
      rubricCardIds = opinion.cardIds;
    } catch {
      rubricCardIds = [];
    }
  }

  const recentTexts = sharedRows.slice(-6).map((r) => r.body);
  const cards = selectKnowledgeCardsForChat({
    message: opts.latestClientMessage,
    recentMessages: recentTexts,
    seasonId: effectiveSeason?.id ?? null,
    goals: analysis.goals,
    rubricCardIds,
    limit: 8,
  });

  const parsedPlan = parseConsultantPlan(analysis.consultantPlan);
  const consultantPlanSummary = parsedPlan
    ? [
        parsedPlan.assessment,
        parsedPlan.seasonAlignment,
        ...parsedPlan.changes.slice(0, 3).map((c) => `${c.area}: ${c.suggestion}`),
      ]
        .filter(Boolean)
        .join(" ")
    : null;

  const clientName =
    analysis.user.name?.trim() && !analysis.user.name.includes("@")
      ? analysis.user.name.trim()
      : "Cliente";
  const cityState = [analysis.user.city?.trim(), analysis.user.state?.trim()]
    .filter(Boolean)
    .join(" - ") || null;

  const customDisplayName = process.env.CONSULTANT_CHAT_AI_NAME?.trim()
    ? getConsultantChatDisplayName(opts.locale ?? "pt")
    : null;

  const system = buildConsultantChatSystemPrompt({
    clientName,
    cityState,
    about: analysis.user.about?.trim() || null,
    context: analysis.context,
    goals: analysis.goals,
    intention: analysis.intention?.trim() || null,
    status: analysis.status,
    consultantApproved: analysis.consultantApproved,
    confidence: analysis.confidence,
    undertoneLabel: analysis.undertoneLabel,
    season: effectiveSeason
      ? {
          ...effectiveSeason,
          useColors: parseStringArray(effectiveSeason.useColors),
          avoidColors: parseStringArray(effectiveSeason.avoidColors),
        }
      : null,
    features,
    photoQuality,
    consultantPlanSummary,
    humanReviewNotes: analysis.reviews
      .map((r) => r.notes?.trim() || "")
      .filter(Boolean),
    cards,
    personaName: customDisplayName,
  });

  const historyTurns: ChatTurn[] = sharedRows.map((row) => ({
    role: row.role === "CLIENT" ? "user" : "assistant",
    content: row.body,
  }));

  const trimmed = trimConversationHistory(
    historyTurns.length > 0
      ? historyTurns
      : [{ role: "user", content: opts.latestClientMessage }],
  );

  try {
    const rawReply = await invokeChatProvider(
      config,
      system,
      trimmed,
      resolveChatAiTimeoutMs(),
    );
    const reply = sanitizeAiReply(rawReply);
    if (!reply) {
      return { ok: false, reason: "empty", error: "Modelo retornou resposta vazia." };
    }
    const piiCheck = checkPersonalContact(reply);
    if (!piiCheck.ok) {
      return {
        ok: false,
        reason: "pii_blocked",
        error: "Resposta bloqueada pelo filtro de contato pessoal.",
      };
    }

    return {
      ok: true,
      reply,
      provider: config.provider,
      model: config.model,
      cardIds: cards.map((c) => c.id),
    };
  } catch (err) {
    return {
      ok: false,
      reason: "error",
      error: err instanceof Error ? err.message : "Falha ao chamar IA do chat.",
    };
  }
}
