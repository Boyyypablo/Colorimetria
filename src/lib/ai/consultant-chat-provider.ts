import { getGeminiApiKey } from "@/lib/vto/types";
import {
  isServerlessRuntime,
  ollamaBaseUrl,
  ollamaChatModel,
} from "@/lib/ai/consultant-provider";

export type ChatAiProvider = "gemini" | "openai" | "anthropic" | "ollama";

export type ChatAiConfig = {
  provider: ChatAiProvider;
  model: string;
  apiKey?: string;
  baseUrl?: string;
  useVercelGateway?: boolean;
};

function cleanEnv(value?: string | null): string {
  return (value || "").trim().replace(/^["']|["']$/g, "");
}

function getOpenAiApiKey(): string {
  return (
    cleanEnv(process.env.OPENAI_API_KEY) ||
    cleanEnv(process.env.CONSULTANT_CHAT_AI_API_KEY)
  );
}

function getAnthropicApiKey(): string {
  return (
    cleanEnv(process.env.ANTHROPIC_API_KEY) ||
    cleanEnv(process.env.CONSULTANT_CHAT_AI_API_KEY)
  );
}

function getOpenAiBaseUrl(): string {
  const raw =
    cleanEnv(process.env.CONSULTANT_CHAT_AI_BASE_URL) ||
    cleanEnv(process.env.OPENAI_BASE_URL) ||
    "https://api.openai.com/v1";
  return raw.replace(/\/$/, "");
}

function geminiConfig(): ChatAiConfig | null {
  const apiKey = getGeminiApiKey();
  const gatewayKey = cleanEnv(process.env.AI_GATEWAY_API_KEY);
  if (!apiKey && !gatewayKey) return null;

  const model =
    cleanEnv(process.env.CONSULTANT_CHAT_AI_MODEL) ||
    cleanEnv(process.env.CONSULTANT_AI_MODEL) ||
    "gemini-2.5-flash";

  if (!apiKey && gatewayKey) {
    return {
      provider: "gemini",
      model: model.includes("/") ? model : `google/${model}`,
      useVercelGateway: true,
    };
  }

  return {
    provider: "gemini",
    model: model.includes("/") ? model.split("/").pop()! : model,
    apiKey,
  };
}

function openaiConfig(): ChatAiConfig | null {
  const apiKey = getOpenAiApiKey();
  if (!apiKey) return null;

  const model =
    cleanEnv(process.env.CONSULTANT_CHAT_AI_MODEL) ||
    cleanEnv(process.env.OPENAI_MODEL) ||
    "gpt-4o-mini";

  return {
    provider: "openai",
    model,
    apiKey,
    baseUrl: getOpenAiBaseUrl(),
  };
}

function anthropicConfig(): ChatAiConfig | null {
  const apiKey = getAnthropicApiKey();
  if (!apiKey) return null;

  const model =
    cleanEnv(process.env.CONSULTANT_CHAT_AI_MODEL) ||
    cleanEnv(process.env.ANTHROPIC_MODEL) ||
    "claude-3-5-haiku-latest";

  return {
    provider: "anthropic",
    model,
    apiKey,
    baseUrl: "https://api.anthropic.com/v1",
  };
}

function ollamaConfig(): ChatAiConfig | null {
  if (isServerlessRuntime()) return null;
  const model =
    cleanEnv(process.env.CONSULTANT_CHAT_AI_MODEL) || ollamaChatModel();
  return {
    provider: "ollama",
    model,
    baseUrl: ollamaBaseUrl(),
  };
}

/**
 * Resolve o provedor de IA para o chat da consultora.
 *
 * - CONSULTANT_CHAT_AI=off|none|false → desligado
 * - CONSULTANT_CHAT_AI=gemini|openai|anthropic|ollama → força o provedor escolhido
 * - CONSULTANT_CHAT_AI=auto (ou omitido) → ativa automaticamente assim que
 *   existir chave de API configurada (Gemini → OpenAI-compatível → Anthropic)
 */
export function resolveChatAiConfig(): ChatAiConfig | null {
  const raw = cleanEnv(process.env.CONSULTANT_CHAT_AI).toLowerCase();

  if (raw === "none" || raw === "off" || raw === "false") {
    return null;
  }

  if (raw === "gemini") return geminiConfig();
  if (raw === "openai" || raw === "openrouter" || raw === "groq") {
    return openaiConfig();
  }
  if (raw === "anthropic" || raw === "claude") return anthropicConfig();
  if (raw === "ollama") return ollamaConfig();

  // Modo automático: detecta pela chave de API disponível
  return geminiConfig() ?? openaiConfig() ?? anthropicConfig();
}

export function isConsultantChatAiConfigured(): boolean {
  return resolveChatAiConfig() !== null;
}

/**
 * Por padrão, se uma consultora humana assumir a conversa no glowing-desk
 * (`assignedConsultantId`), a IA pausa para não falar por cima.
 * Defina CONSULTANT_CHAT_AI_RESPECT_ASSIGNEE=false para manter a IA ativa mesmo assim.
 */
export function shouldRespectAssignedConsultant(): boolean {
  const raw = cleanEnv(process.env.CONSULTANT_CHAT_AI_RESPECT_ASSIGNEE).toLowerCase();
  if (raw === "false" || raw === "0") return false;
  return true;
}

export function resolveChatAiTimeoutMs(): number {
  const parsed = Number(process.env.CONSULTANT_CHAT_AI_TIMEOUT_MS);
  if (Number.isFinite(parsed) && parsed >= 3000 && parsed <= 60_000) {
    return parsed;
  }
  return 22_000;
}
