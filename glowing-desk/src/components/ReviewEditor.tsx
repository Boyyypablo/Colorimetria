"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2 } from "lucide-react";

type SeasonOption = {
  id: string;
  namePt: string;
};

type Props = {
  analysisId: string;
  seasons: SeasonOption[];
  currentSeasonId: string;
  initialNotes: string;
};

export function ReviewEditor({
  analysisId,
  seasons,
  currentSeasonId,
  initialNotes,
}: Props) {
  const router = useRouter();
  const [overrideSeasonId, setOverrideSeasonId] = useState(
    currentSeasonId || seasons[0]?.id || "",
  );
  const [notes, setNotes] = useState(initialNotes);
  const [saving, setSaving] = useState<"approve" | "return" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<"approve" | "return" | null>(null);
  const [confirmChange, setConfirmChange] = useState(false);

  const seasonChanged = Boolean(
    currentSeasonId && overrideSeasonId && overrideSeasonId !== currentSeasonId,
  );
  const currentName = seasons.find((s) => s.id === currentSeasonId)?.namePt;
  const nextName = seasons.find((s) => s.id === overrideSeasonId)?.namePt;

  async function submit(approved: boolean) {
    setSaving(approved ? "approve" : "return");
    setError(null);
    setSaved(null);

    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          analysisId,
          overrideSeasonId,
          notes,
          approved,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Não foi possível salvar a validação.");
        return;
      }
      setSaved(approved ? "approve" : "return");
      setConfirmChange(false);
      router.refresh();
    } catch {
      setError("Falha de conexão. Tente novamente.");
    } finally {
      setSaving(null);
    }
  }

  function onApprove() {
    // Trocar a estação muda a cartela que a cliente vê: pede confirmação.
    if (seasonChanged && !confirmChange) {
      setConfirmChange(true);
      return;
    }
    void submit(true);
  }

  return (
    <form
      className="review-card"
      onSubmit={(e) => {
        e.preventDefault();
        onApprove();
      }}
    >
      <h2 className="font-display review-subtitle">Validação da cartela</h2>
      <p className="review-sub">
        Confirme ou ajuste a estação final da cliente e registre uma nota de
        orientação para o resultado dela.
      </p>

      <label className="desk-auth__field">
        <span>Estação validada</span>
        <select
          className="desk-auth__input"
          value={overrideSeasonId}
          onChange={(e) => {
            setOverrideSeasonId(e.target.value);
            setConfirmChange(false);
          }}
        >
          {seasons.map((s) => (
            <option key={s.id} value={s.id}>
              {s.namePt}
              {s.id === currentSeasonId ? " (atual)" : ""}
            </option>
          ))}
        </select>
      </label>

      <label className="desk-auth__field">
        <span>Nota da consultora para a cliente (opcional)</span>
        <textarea
          rows={4}
          maxLength={2000}
          className="desk-auth__input review-notes"
          placeholder="Escreva observações personalizadas sobre os tons que mais favorecem a cliente…"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </label>

      {confirmChange ? (
        <div className="review-alert" role="alertdialog" aria-label="Confirmar troca de estação">
          <AlertTriangle size={15} aria-hidden />
          <div>
            <strong>
              Trocar {currentName || "a estação atual"} por {nextName}?
            </strong>
            <p className="review-text">
              A cartela da cliente passa a mostrar as cores de {nextName}. O
              ranking personalizado da estação anterior é descartado.
            </p>
          </div>
        </div>
      ) : null}

      {error ? (
        <p className="desk-auth__error" role="alert">
          {error}
        </p>
      ) : null}

      {saved ? (
        <p className="review-saved" role="status">
          <CheckCircle2 size={15} aria-hidden />
          <span>
            {saved === "approve"
              ? "Cartela validada e salva com sucesso."
              : "Cartela devolvida para revisão."}
          </span>
        </p>
      ) : null}

      <div className="review-actions">
        <button
          type="button"
          className="p2-btn p2-btn--secondary"
          disabled={saving !== null || !overrideSeasonId}
          onClick={() => void submit(false)}
          title="Mantém a cartela em validação (não aprova para a cliente)"
        >
          {saving === "return" ? "Salvando…" : "Devolver para revisão"}
        </button>
        <button
          type="submit"
          className="p2-btn p2-btn--primary"
          disabled={saving !== null || !overrideSeasonId}
        >
          {saving === "approve"
            ? "Salvando validação…"
            : confirmChange
              ? `Confirmar troca e aprovar`
              : "Aprovar com esta estação"}
        </button>
      </div>
    </form>
  );
}
