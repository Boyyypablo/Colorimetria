/**
 * Cálculos puros das métricas do painel (sem banco) — testáveis com dados de exemplo.
 */

export type MetricMessage = {
  threadId: string;
  role: "CLIENT" | "CONSULTANT";
  authorId: string | null;
  createdAt: Date;
};

export type ResponseSample = {
  threadId: string;
  /** Quem respondeu (autora da mensagem CONSULTANT). */
  consultantId: string | null;
  /** Do primeiro "a responder" da cliente até a resposta. */
  ms: number;
  /** Primeira resposta da conversa inteira. */
  isFirstReply: boolean;
  repliedAt: Date;
};

/**
 * Pares cliente→consultora: para cada sequência de mensagens da cliente sem resposta,
 * mede da PRIMEIRA mensagem pendente até a próxima mensagem da consultora.
 * Notas internas e mensagens de sistema não entram (só CLIENT/CONSULTANT).
 */
export function computeResponseSamples(messages: MetricMessage[]): ResponseSample[] {
  const byThread = new Map<string, MetricMessage[]>();
  for (const m of messages) {
    const list = byThread.get(m.threadId) ?? [];
    list.push(m);
    byThread.set(m.threadId, list);
  }

  const out: ResponseSample[] = [];
  for (const [threadId, list] of byThread) {
    list.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    let pendingSince: Date | null = null;
    let replied = false;
    for (const m of list) {
      if (m.role === "CLIENT") {
        if (!pendingSince) pendingSince = m.createdAt;
        continue;
      }
      if (pendingSince) {
        out.push({
          threadId,
          consultantId: m.authorId,
          ms: Math.max(0, m.createdAt.getTime() - pendingSince.getTime()),
          isFirstReply: !replied,
          repliedAt: m.createdAt,
        });
        pendingSince = null;
      }
      replied = true;
    }
  }
  return out;
}

/** Percentil por interpolação linear (p entre 0 e 1). null quando não há dados. */
export function percentile(values: number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = (sorted.length - 1) * Math.min(Math.max(p, 0), 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo]!;
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (idx - lo);
}

/** "3 min", "2 h 10 min", "1 d 4 h" — duração legível para a equipe. */
export function formatDuration(ms: number | null): string {
  if (ms == null) return "—";
  const mins = Math.round(ms / 60_000);
  if (mins < 1) return "< 1 min";
  if (mins < 60) return `${mins} min`;
  const hours = Math.floor(mins / 60);
  const restMin = mins % 60;
  if (hours < 24) return restMin ? `${hours} h ${restMin} min` : `${hours} h`;
  const days = Math.floor(hours / 24);
  const restH = hours % 24;
  return restH ? `${days} d ${restH} h` : `${days} d`;
}

/** Chave de dia (AAAA-MM-DD) no fuso de Brasília. */
export function dayKey(d: Date, timeZone = "America/Sao_Paulo"): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/** Série diária contínua (dias sem dado = 0) entre `from` e `to`. */
export function dailySeries(
  dates: Date[],
  from: Date,
  to: Date,
  timeZone = "America/Sao_Paulo",
): Array<{ day: string; count: number }> {
  const counts = new Map<string, number>();
  for (const d of dates) {
    const k = dayKey(d, timeZone);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const out: Array<{ day: string; count: number }> = [];
  const seen = new Set<string>();
  for (let t = from.getTime(); t <= to.getTime(); t += 3_600_000) {
    const k = dayKey(new Date(t), timeZone);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ day: k, count: counts.get(k) ?? 0 });
  }
  return out;
}
