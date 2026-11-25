/**
 * Cinco modelos de respostas rápidas editáveis do painel da consultora (UX-DESK-1).
 * Interpola primeiro nome e estação efetiva com fallbacks limpos — nunca expõe chaves.
 */

export type QuickReplyId =
  | "welcome"
  | "makeup"
  | "work"
  | "hair"
  | "closing";

export type QuickReplyTemplate = {
  id: QuickReplyId;
  label: string;
  body: string;
};

export function extractFirstName(clientName?: string | null): string | null {
  const cleaned = (clientName || "").trim();
  if (!cleaned || cleaned.includes("@")) return null;
  if (cleaned.toLowerCase() === "cliente") return null;
  const first = cleaned.split(/\s+/)[0]?.trim();
  return first && first.length >= 2 ? first : null;
}

export function buildQuickReplies(input: {
  clientName?: string | null;
  seasonName?: string | null;
}): QuickReplyTemplate[] {
  const firstName = extractFirstName(input.clientName);
  const greeting = firstName ? `Olá, ${firstName}!` : "Olá!";
  const season = input.seasonName?.trim() || null;

  const bySeason = season ? `pela cartela ${season}` : "pela sua cartela";
  const theSeason = season ? `a cartela ${season}` : "a sua cartela";

  return [
    {
      id: "welcome",
      label: "Boas-vindas",
      body: `${greeting} Que bom ter você por aqui. Podemos começar ${bySeason}. O que você gostaria de explorar primeiro: roupas, maquiagem ou cabelo?`,
    },
    {
      id: "makeup",
      label: "Maquiagem/batom",
      body: `${greeting} Vamos olhar ${theSeason} junto com o efeito que você quer no batom. Você prefere um tom discreto para o dia a dia ou um destaque?`,
    },
    {
      id: "work",
      label: "Trabalho/neutros",
      body: `${greeting} Para usar ${theSeason} no trabalho, podemos começar por um neutro e escolher uma cor para usar perto do rosto. Qual peça você usa mais?`,
    },
    {
      id: "hair",
      label: "Cabelo/tom",
      body: `${greeting} Podemos usar ${theSeason} como referência para conversar sobre o cabelo. Qual é seu tom atual e que tipo de mudança você imagina?`,
    },
    {
      id: "closing",
      label: "Fechamento gentil",
      body: `${greeting} Espero que essas orientações ajudem você a aproveitar ${theSeason}. Vale experimentar uma cor de cada vez com as peças que você já tem.`,
    },
  ];
}
