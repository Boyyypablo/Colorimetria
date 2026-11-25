"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";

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
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(false);

    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          analysisId,
          overrideSeasonId,
          notes,
          approved: true,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Não foi possível salvar a validação.");
        return;
      }
      setSaved(true);
      router.refresh();
    } catch {
      setError("Falha de conexão. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="review-card" onSubmit={onSubmit}>
      <h2 className="font-display" style={{ margin: 0, fontSize: "1.35rem" }}>
        Validação da cartela
      </h2>
      <p style={{ margin: 0, fontSize: "0.88rem", color: "var(--muted)" }}>
        Confirme ou ajuste a estação final da cliente e registre uma nota de
        orientação para o resultado dela.
      </p>

      <label className="desk-auth__field">
        <span>Estação validada</span>
        <select
          className="desk-auth__input"
          value={overrideSeasonId}
          onChange={(e) => setOverrideSeasonId(e.target.value)}
        >
          {seasons.map((s) => (
            <option key={s.id} value={s.id}>
              {s.namePt}
            </option>
          ))}
        </select>
      </label>

      <label className="desk-auth__field">
        <span>Nota da consultora para a cliente (opcional)</span>
        <textarea
          rows={4}
          maxLength={2000}
          className="desk-auth__input"
          style={{ resize: "vertical", minHeight: "104px" }}
          placeholder="Escreva observações personalizadas sobre os tons que mais favorecem a cliente…"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </label>

      {error ? (
        <p className="desk-auth__error" role="alert">
          {error}
        </p>
      ) : null}

      {saved ? (
        <p
          style={{
            margin: 0,
            color: "var(--ok)",
            fontSize: "0.88rem",
            display: "inline-flex",
            alignItems: "center",
            gap: "0.4rem",
          }}
          role="status"
        >
          <CheckCircle2 size={15} aria-hidden />
          <span>Cartela validada e salva com sucesso.</span>
        </p>
      ) : null}

      <button
        type="submit"
        className="p2-btn p2-btn--primary"
        disabled={saving || !overrideSeasonId}
      >
        {saving ? "Salvando validação…" : "Aprovar com esta estação"}
      </button>
    </form>
  );
}
