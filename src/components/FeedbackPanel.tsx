"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Bookmark, Check, MessageCircleHeart, Sparkles } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";

export type FeedbackVote = {
  target: string;
  kind: "HELPED" | "DID_NOT_HELP";
};

type RecItem = { hex: string; label: string };
type CorrectionItem = { hex: string; label: string; target: string };
type AiChangeItem = { id: string; label: string; target: string; hex?: string };

type Props = {
  analysisId: string;
  seasonName: string;
  clothing: RecItem[];
  lipstick: RecItem[];
  eyeshadow: RecItem[];
  base: RecItem[];
  corrections?: CorrectionItem[];
  aiChanges?: AiChangeItem[];
  initialVotes: FeedbackVote[];
  onOpenPocketCard?: () => void;
  onOpenConsultant?: () => void;
};

function voteMap(votes: FeedbackVote[]): Record<string, FeedbackVote["kind"]> {
  const map: Record<string, FeedbackVote["kind"]> = {};
  for (const v of votes) map[v.target] = v.kind;
  return map;
}

function VoteButtons({
  target,
  label,
  hex,
  current,
  busy,
  isEn,
  onVote,
}: {
  target: string;
  label: string;
  hex?: string;
  current?: FeedbackVote["kind"];
  busy: boolean;
  isEn: boolean;
  onVote: (target: string, kind: FeedbackVote["kind"]) => void;
}) {
  return (
    <li className="ar-fb__row">
      <span className="ar-fb__item">
        {hex ? <span className="ar-fb__swatch" style={{ background: hex }} /> : null}
        <span className="ar-fb__item-copy">
          <span className="ar-fb__item-label">{label}</span>
          {hex ? <span className="ar-fb__item-hex">{hex}</span> : null}
        </span>
      </span>
      <span className="ar-fb__votes">
        <button
          type="button"
          className={`ar-fb__btn ar-fb__btn--yes${current === "HELPED" ? " ar-fb__btn--on" : ""}`}
          disabled={busy}
          aria-pressed={current === "HELPED"}
          onClick={() => onVote(target, "HELPED")}
        >
          {isEn ? "Helped" : "Ajudou"}
        </button>
        <button
          type="button"
          className={`ar-fb__btn ar-fb__btn--no${current === "DID_NOT_HELP" ? " ar-fb__btn--on" : ""}`}
          disabled={busy}
          aria-pressed={current === "DID_NOT_HELP"}
          onClick={() => onVote(target, "DID_NOT_HELP")}
        >
          {isEn ? "Not quite" : "Não ajudou"}
        </button>
      </span>
    </li>
  );
}

export function FeedbackPanel({
  analysisId,
  seasonName,
  clothing,
  lipstick,
  eyeshadow,
  base,
  corrections = [],
  aiChanges = [],
  initialVotes,
  onOpenPocketCard,
  onOpenConsultant,
}: Props) {
  const router = useRouter();
  const { isEn } = useI18n();
  const [pending, startTransition] = useTransition();
  const [votes, setVotes] = useState(() => voteMap(initialVotes));
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busyTarget, setBusyTarget] = useState<string | null>(null);

  async function onVote(target: string, kind: FeedbackVote["kind"]) {
    setError(null);
    setBusyTarget(target);
    const res = await fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        analysisId,
        kind,
        target,
        note: note.trim() || undefined,
      }),
    });
    setBusyTarget(null);
    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      setError(
        data?.error ||
          (isEn
            ? "Could not save your feedback right now."
            : "Não foi possível salvar o feedback."),
      );
      return;
    }
    setVotes((prev) => ({ ...prev, [target]: kind }));
    startTransition(() => router.refresh());
  }

  const groups: Array<{ title: string; prefix: string; items: RecItem[] }> = [
    { title: isEn ? "Clothing" : "Roupas", prefix: "clothing", items: clothing },
    { title: isEn ? "Lipsticks" : "Batons", prefix: "lipstick", items: lipstick },
    { title: isEn ? "Eyeshadows" : "Sombras", prefix: "eyeshadow", items: eyeshadow },
    { title: isEn ? "Base & skin" : "Base", prefix: "base", items: base },
  ];

  const seasonVote = votes.season;
  const votedCount = Object.keys(votes).length;
  const hasDetailGroups =
    groups.some((g) => g.items.length > 0) ||
    aiChanges.length > 0 ||
    corrections.length > 0;

  return (
    <div className="ar-fb">
      <div className="ar-fb__pulse">
        <p className="ar-fb__pulse-eyebrow">
          <Sparkles size={13} aria-hidden />
          {isEn ? "Quick check-in" : "Avaliação rápida"}
        </p>
        <h3 className="ar-fb__pulse-title font-display">
          {isEn
            ? `Did ${seasonName} feel right for you?`
            : `${seasonName} fez sentido para você?`}
        </h3>
        <p className="ar-fb__pulse-sub">
          {isEn
            ? "Your answer calibrates future readings and helps your specialist tailor your advice."
            : "Sua resposta calibra as próximas leituras e ajuda sua consultora a afinar as recomendações."}
        </p>

        <div className="ar-fb__pulse-actions">
          <button
            type="button"
            className={`ar-fb__pulse-btn ar-fb__pulse-btn--yes${seasonVote === "HELPED" ? " ar-fb__pulse-btn--on" : ""}`}
            disabled={pending || busyTarget === "season"}
            aria-pressed={seasonVote === "HELPED"}
            onClick={() => void onVote("season", "HELPED")}
          >
            <Check size={15} aria-hidden />
            <span>{isEn ? "Yes, it clicked!" : "Sim, fez sentido!"}</span>
          </button>
          <button
            type="button"
            className={`ar-fb__pulse-btn ar-fb__pulse-btn--no${seasonVote === "DID_NOT_HELP" ? " ar-fb__pulse-btn--on" : ""}`}
            disabled={pending || busyTarget === "season"}
            aria-pressed={seasonVote === "DID_NOT_HELP"}
            onClick={() => void onVote("season", "DID_NOT_HELP")}
          >
            <span>{isEn ? "I have doubts" : "Fiquei com dúvida"}</span>
          </button>
        </div>

        {seasonVote === "HELPED" && onOpenPocketCard ? (
          <div className="ar-fb__followup ar-fb__followup--share" role="status">
            <div>
              <strong>
                {isEn
                  ? "Love to hear it! Ready to take your palette with you?"
                  : "Que ótimo! Quer levar sua cartela no celular ou compartilhar?"}
              </strong>
              <p>
                {isEn
                  ? "Download or share your 9:16 pocket palette for Stories, WhatsApp, and shopping trips."
                  : "Baixe ou compartilhe sua cartela de bolso 9:16 para levar nas compras, no WhatsApp ou nos Stories."}
              </p>
            </div>
            <button
              type="button"
              className="p2-btn p2-btn--primary"
              onClick={onOpenPocketCard}
            >
              <Bookmark size={15} aria-hidden />
              <span>{isEn ? "Open pocket card" : "Abrir cartela de bolso"}</span>
            </button>
          </div>
        ) : null}

        {seasonVote === "DID_NOT_HELP" && onOpenConsultant ? (
          <div className="ar-fb__followup ar-fb__followup--rescue" role="status">
            <div>
              <strong>
                {isEn
                  ? "Let’s review this together with your specialist."
                  : "Vamos conferir isso juntas com a sua consultora."}
              </strong>
              <p>
                {isEn
                  ? "Send a quick message in your 1-on-1 chat (lighting, dyed hair, or shades you already love) so we can refine your reading."
                  : "Mande uma mensagem no chat individual contando sobre a luz, cabelo tingido ou cores que você sente que funcionam melhor."}
              </p>
            </div>
            <button
              type="button"
              className="p2-btn p2-btn--primary"
              onClick={onOpenConsultant}
            >
              <MessageCircleHeart size={15} aria-hidden />
              <span>{isEn ? "Talk to specialist" : "Falar com consultora"}</span>
            </button>
          </div>
        ) : null}
      </div>

      <label className="ar-fb__note">
        <span className="ar-fb__note-label">
          {isEn ? "Optional note" : "Comentário opcional"}
        </span>
        <input
          className="ar-fb__note-input"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={1000}
          placeholder={
            isEn
              ? "E.g. the terracotta shade worked great day to day"
              : "Ex.: o coral ficou ótimo no dia a dia"
          }
        />
        <span className="ar-fb__note-hint">
          {isEn
            ? "Sent along with your next vote."
            : "Enviado junto com o próximo “Ajudou” ou “Não ajudou”."}
        </span>
      </label>

      {hasDetailGroups ? (
        <details className="ar-fb__details" open={votedCount > 0}>
          <summary className="ar-fb__details-summary">
            <span>
              {isEn
                ? "Rate individual tones & tips (optional)"
                : "Avaliar cores e sugestões por item (opcional)"}
            </span>
            <span className="ar-fb__details-count">
              {votedCount > 0
                ? isEn
                  ? `${votedCount} rated`
                  : `${votedCount} ${votedCount === 1 ? "voto" : "votos"}`
                : isEn
                  ? "Expand"
                  : "Abrir"}
            </span>
          </summary>

          <div className="ar-fb__details-body">
            {groups.map((group) =>
              group.items.length === 0 ? null : (
                <div key={group.title} className="ar-fb__card">
                  <p className="ar-fb__group-title">{group.title}</p>
                  <ul className="ar-fb__list">
                    {group.items.map((item) => {
                      const target = `${group.prefix}:${item.hex}`;
                      return (
                        <VoteButtons
                          key={target}
                          target={target}
                          label={item.label}
                          hex={item.hex}
                          current={votes[target]}
                          busy={pending || busyTarget === target}
                          isEn={isEn}
                          onVote={onVote}
                        />
                      );
                    })}
                  </ul>
                </div>
              ),
            )}

            {aiChanges.length > 0 ? (
              <div className="ar-fb__card">
                <p className="ar-fb__group-title">
                  {isEn ? "Specialist plan" : "Plano da consultora"}
                </p>
                <ul className="ar-fb__list">
                  {aiChanges.map((item) => (
                    <VoteButtons
                      key={item.target}
                      target={item.target}
                      label={item.label}
                      hex={item.hex}
                      current={votes[item.target]}
                      busy={pending || busyTarget === item.target}
                      isEn={isEn}
                      onVote={onVote}
                    />
                  ))}
                </ul>
              </div>
            ) : null}

            {corrections.length > 0 ? (
              <div className="ar-fb__card">
                <p className="ar-fb__group-title">
                  {isEn ? "Skin care" : "Cuidados com a pele"}
                </p>
                <ul className="ar-fb__list">
                  {corrections.map((item) => (
                    <VoteButtons
                      key={item.target}
                      target={item.target}
                      label={item.label}
                      hex={item.hex}
                      current={votes[item.target]}
                      busy={pending || busyTarget === item.target}
                      isEn={isEn}
                      onVote={onVote}
                    />
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </details>
      ) : null}

      {error ? <p className="ar-fb__error">{error}</p> : null}
    </div>
  );
}
