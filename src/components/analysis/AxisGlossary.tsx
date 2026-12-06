"use client";

import { useId, useState } from "react";
import { ChevronDown, HelpCircle } from "lucide-react";
import { getAxisGlossary, type GlossaryTermId } from "@/lib/analysis/axis-glossary";

type Props = {
  locale: "pt" | "en";
  /** Resultado da cliente por eixo (ex.: { temperature: "Quente" }). */
  results?: Partial<Record<GlossaryTermId, string>>;
  /** Começa aberto (ex.: primeira visita à cartela). */
  defaultOpen?: boolean;
  /** "compact" para caber na lista da tela de liberação. */
  variant?: "default" | "compact";
};

/** "O que significa cada item?" — explicação simples de estação, temperatura, valor, croma e contraste. */
export function AxisGlossary({
  locale,
  results,
  defaultOpen = false,
  variant = "default",
}: Props) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();
  const isEn = locale === "en";
  const terms = getAxisGlossary(locale);

  return (
    <div className={`axis-glossary${variant === "compact" ? " axis-glossary--compact" : ""}`}>
      <button
        type="button"
        className="axis-glossary__toggle"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
      >
        <HelpCircle size={15} aria-hidden />
        <span>{isEn ? "What does each item mean?" : "O que significa cada item?"}</span>
        <ChevronDown
          size={15}
          aria-hidden
          className={`axis-glossary__chevron${open ? " axis-glossary__chevron--open" : ""}`}
        />
      </button>

      {open ? (
        <dl id={panelId} className="axis-glossary__list">
          {terms.map((t) => {
            const mine = results?.[t.id];
            return (
              <div key={t.id} className="axis-glossary__item">
                <dt className="axis-glossary__term">
                  <span>{t.term}</span>
                  {t.aka ? (
                    <span className="axis-glossary__aka">
                      {isEn ? `or ${t.aka}` : `ou ${t.aka}`}
                    </span>
                  ) : null}
                  {mine ? (
                    <span className="axis-glossary__mine">
                      {isEn ? "You:" : "Você:"} <strong>{mine}</strong>
                    </span>
                  ) : null}
                </dt>
                <dd className="axis-glossary__what">{t.what}</dd>
                <dd className="axis-glossary__practice">
                  <span className="axis-glossary__practice-label">
                    {isEn ? "In practice" : "Na prática"}
                  </span>{" "}
                  {t.inPractice}
                </dd>
              </div>
            );
          })}
        </dl>
      ) : null}
    </div>
  );
}
