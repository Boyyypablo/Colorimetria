"use client";

import { RefreshCw, Search } from "lucide-react";
import Link from "next/link";
import {
  VALIDATION_FILTERS,
  VALIDATION_STATUS_LABEL,
  formatShortDate,
} from "./useConsultantWorkspace";
import type { ConsultantWorkspaceVM } from "./useConsultantWorkspace";

/** Aba de validações de cartela (filtros, fila e paginação). */
export function ValidationsTab({ vm }: { vm: ConsultantWorkspaceVM }) {
  const {
    loadValidations,
    setValidationFilter,
    setValidationQuery,
    validationFilter,
    validationQuery,
    validations,
    validationsError,
  } = vm;

  return (
    <section
      className="p2-desk__validations"
      aria-labelledby="validations-heading"
    >
      <div className="p2-desk__validations-head">
        <h2 id="validations-heading" className="font-display text-2xl">
          Validações de cartela
        </h2>
        <p className="p2-desk__validations-sub">
          Fila de leituras para validação da equipe. Priorize as cartelas em
          validação, ajuste a estação se necessário e aprove o laudo.
        </p>
      </div>

      <div className="p2-desk__val-toolbar">
        <div
          className="p2-desk-pro__filters-grid p2-desk__val-filters"
          role="group"
          aria-label="Filtrar validações"
        >
          {VALIDATION_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`p2-desk-pro__filter-btn${validationFilter === f.id ? " p2-desk-pro__filter-btn--on" : ""}`}
              aria-pressed={validationFilter === f.id}
              onClick={() => setValidationFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
        <label className="p2-desk__search">
          <Search size={15} aria-hidden />
          <span className="sr-only">Buscar validação pelo nome da cliente</span>
          <input
            type="search"
            value={validationQuery}
            onChange={(e) => setValidationQuery(e.target.value)}
            placeholder="Buscar pelo nome da cliente…"
          />
        </label>
      </div>

      {validationsError ? (
        <div className="p2-care__error-box" role="alert">
          <span>Não foi possível atualizar a fila de validações.</span>
          <button
            type="button"
            className="p2-btn p2-btn--secondary"
            onClick={() => void loadValidations()}
          >
            <RefreshCw size={14} aria-hidden />
            <span>Tentar de novo</span>
          </button>
        </div>
      ) : null}

      {validations.length === 0 ? (
        <div className="p2-desk__empty">
          <p>
            {validationQuery.trim()
              ? "Nenhuma validação corresponde à busca."
              : validationFilter === "pending"
                ? "Nenhuma cartela aguarda validação."
                : "Nenhuma cartela por aqui."}
          </p>
        </div>
      ) : (
        <ul className="p2-desk__val-list">
          {validations.map((item) => (
            <li key={item.id}>
              <Link href={`/reviews/${item.id}`} className="p2-desk__val-card">
                <div>
                  <p className="p2-desk__val-title">
                    {item.clientName} · {item.seasonName || "Sem estação"}
                  </p>
                  <p className="p2-desk__val-meta">
                    {VALIDATION_STATUS_LABEL[item.status] || item.status}
                    {item.confidence != null
                      ? ` · referência ${Math.round(item.confidence * 100)}%`
                      : ""}{" "}
                    · {formatShortDate(item.createdAt)}
                  </p>
                </div>
                <span className="p2-btn p2-btn--secondary">
                  {item.status === "APPROVED"
                    ? "Ver validação"
                    : "Abrir validação"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
