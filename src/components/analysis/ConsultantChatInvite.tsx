"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { PaymentCheckout } from "@/components/payments/PaymentCheckout";
import type { ChatAccess } from "@/lib/desk/chat-access";
import { formatChatWindow } from "@/lib/desk/chat-window";

type ChatMessage = {
  id: string;
  role: "user" | "consultant" | "system";
  body: string;
  createdAt: string;
};

type Props = {
  analysisId: string;
  consultantName?: string | null;
  seasonName?: string | null;
};

export function ConsultantChatInvite({
  analysisId,
  consultantName,
  seasonName,
}: Props) {
  const { locale, isEn } = useI18n();
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [access, setAccess] = useState<ChatAccess | null>(null);
  const threadRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch(`/api/analyses/${analysisId}/chat`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          messages: ChatMessage[];
          access?: ChatAccess;
        };
        if (!cancelled) {
          setMessages(data.messages);
          if (data.access) setAccess(data.access);
        }
      } catch {
        // silencioso no primeiro load
      }
    }
    void load();
    const timer = window.setInterval(() => void load(), 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [open, analysisId]);

  useEffect(() => {
    const el = threadRef.current;
    if (!el) return;
    if (typeof el.scrollTo === "function") {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    } else {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, open]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const text = body.trim();
    if (!text || sending) return;
    setSending(true);
    setError("");
    try {
      const res = await fetch(`/api/analyses/${analysisId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: text }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        code?: string;
        access?: ChatAccess;
        message?: ChatMessage;
        messages?: ChatMessage[];
      };
      if (data.access) setAccess(data.access);
      if (!res.ok) {
        throw new Error(
          data.error ||
            (isEn ? "Could not send message." : "Não foi possível enviar."),
        );
      }
      if (data.messages) setMessages(data.messages);
      else if (data.message) setMessages((prev) => [...prev, data.message!]);
      setBody("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? "Could not send message."
            : "Falha ao enviar.",
      );
    } finally {
      setSending(false);
    }
  }

  const note = (() => {
    if (!access) return null;
    if (access.reason === "trial") {
      const win = formatChatWindow(access, { locale });
      return isEn
        ? `1-on-1 chat open (${win.remainingLabel}). 72 hours counted from payment confirmation.`
        : `Chat individual aberto (${win.remainingLabel}). As 72 horas contam desde a confirmação do pagamento.`;
    }
    if (access.reason === "paid") {
      return isEn ? "Chat open." : "Chat ativo.";
    }
    if (access.reason === "analysis_unpaid") {
      return isEn
        ? "Unlock your reading first, then add 3 days of chat with your specialist whenever you’d like."
        : "Libere a avaliação primeiro e depois adicione 3 dias de chat com a sua consultora quando quiser.";
    }
    if (access.reason === "chat_unpaid") {
      return isEn
        ? "Unlock 3 days (72h) of 1-on-1 chat with your specialist to start the conversation."
        : "Libere 3 dias (72h) de chat individual com a sua consultora para iniciar a conversa.";
    }
    if (access.reason === "expired") {
      return isEn
        ? "Your 3 days of chat have ended. You can still read your conversation, or add 3 more days."
        : "Estes 3 dias chegaram ao fim. Suas mensagens continuam disponíveis para leitura, ou libere mais 3 dias.";
    }
    return null;
  })();

  const who = consultantName?.trim() || (isEn ? "your specialist" : "sua consultora");

  return (
    <section className="ar-concierge" aria-label={isEn ? "Chat with your specialist" : "Chat com a consultora"}>
      <div className="ar-concierge__head">
        <div>
          <p className="ar-concierge__eyebrow">
            {isEn ? "1-on-1 Color Consultation" : "Atendimento individual"}
          </p>
          <h3 className="ar-concierge__title">
            {isEn ? `Talk with ${who}` : `Converse com ${who}`}
            {seasonName ? ` · ${seasonName}` : ""}
          </h3>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setOpen((v) => !v)}
        >
          {open
            ? isEn
              ? "Hide chat"
              : "Fechar conversa"
            : isEn
              ? "Open chat"
              : "Abrir conversa"}
        </button>
      </div>

      {open && (
        <div className="ar-concierge__panel">
          {note ? <p className="ar-concierge__note">{note}</p> : null}

          <div ref={threadRef} className="ar-concierge__thread">
            {messages.length === 0 ? (
              <p className="ar-concierge__empty">
                {isEn
                  ? "Write your first message. No phone numbers, emails, or social handles — everything stays in this thread."
                  : "Escreva a primeira mensagem. Sem telefone, e-mail ou redes — tudo fica nesta conversa."}
              </p>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`ar-concierge__bubble ar-concierge__bubble--${m.role}`}
                >
                  <p>{m.body}</p>
                </div>
              ))
            )}
          </div>

          {access && !access.canSend ? (
            <div className="ar-concierge__composer">
              <PaymentCheckout
                sku="CHAT_EXTENSION"
                analysisId={analysisId}
                title={
                  access.reason === "expired"
                    ? isEn
                      ? "3 more days of chat"
                      : "Mais 3 dias de chat"
                    : isEn
                      ? "3 days of specialist chat"
                      : "3 dias de chat com consultora"
                }
                onPaid={async () => {
                  const res = await fetch(`/api/analyses/${analysisId}/chat`, {
                    cache: "no-store",
                  });
                  if (res.ok) {
                    const data = (await res.json()) as { access?: ChatAccess };
                    if (data.access) setAccess(data.access);
                  }
                }}
              />
            </div>
          ) : (
            <form className="ar-concierge__composer" onSubmit={onSubmit}>
              <label className="sr-only" htmlFor={`chat-${analysisId}`}>
                {isEn ? "Message to your specialist" : "Mensagem para a consultora"}
              </label>
              <textarea
                id={`chat-${analysisId}`}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={3}
                maxLength={2000}
                placeholder={
                  isEn
                    ? "e.g., I want to pick an everyday lipstick from my palette…"
                    : "Ex.: Quero ajustar o batom para o dia a dia…"
                }
                required
              />
              {error ? <p className="ar-concierge__error">{error}</p> : null}
              <button type="submit" disabled={sending || !body.trim()}>
                {sending
                  ? isEn
                    ? "Sending…"
                    : "Enviando…"
                  : isEn
                    ? "Send to specialist"
                    : "Enviar à consultora"}
              </button>
            </form>
          )}
        </div>
      )}
    </section>
  );
}
