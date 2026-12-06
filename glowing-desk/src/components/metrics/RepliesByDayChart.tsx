"use client";

import { useMemo, useState } from "react";

type Point = { day: string; count: number };

// Terracota da marca: #b8603a no claro, #c46b45 no escuro (gerado) — ambos validados (dataviz).
const BAR_COLOR = "var(--chart-bar)";
const CHART_HEIGHT = 160;
const MAX_BAR = 24;

function formatDay(day: string, withWeekday = false): string {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(Date.UTC(y!, m! - 1, d!, 12));
  return date.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
    ...(withWeekday ? { weekday: "short" } : {}),
    timeZone: "UTC",
  });
}

function niceMax(max: number): number {
  if (max <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(max));
  const step = [1, 2, 2.5, 5, 10].find((s) => (s * pow * 4) >= max) ?? 10;
  return step * pow * 4;
}

/** Colunas de uma série só (respostas por dia), com tooltip por barra e tabela. */
export function RepliesByDayChart({ data }: { data: Point[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = useMemo(() => niceMax(Math.max(0, ...data.map((d) => d.count))), [data]);
  const ticks = [0, max / 4, max / 2, (3 * max) / 4, max];
  const total = data.reduce((s, d) => s + d.count, 0);
  const peakIdx = data.reduce(
    (best, d, i) => (d.count > (data[best]?.count ?? -1) ? i : best),
    0,
  );
  const labelEvery = data.length > 31 ? 14 : data.length > 10 ? 5 : 1;

  if (total === 0) {
    return <p className="metrics-empty">Nenhuma resposta enviada no período.</p>;
  }

  return (
    <div className="metrics-chart">
      <div className="metrics-chart__plot" style={{ height: CHART_HEIGHT }}>
        <div className="metrics-chart__grid" aria-hidden>
          {ticks.map((t) => (
            <div
              key={t}
              className="metrics-chart__gridline"
              style={{ bottom: `${(t / max) * 100}%` }}
            >
              <span className="metrics-chart__tick">{Math.round(t)}</span>
            </div>
          ))}
        </div>
        <ul className="metrics-chart__bars" aria-label="Respostas por dia">
          {data.map((d, i) => {
            const h = (d.count / max) * 100;
            const label = `${formatDay(d.day, true)}: ${d.count} ${d.count === 1 ? "resposta" : "respostas"}`;
            return (
              <li key={d.day} className="metrics-chart__slot">
                <button
                  type="button"
                  className="metrics-chart__hit"
                  aria-label={label}
                  onPointerEnter={() => setHover(i)}
                  onPointerLeave={() => setHover((v) => (v === i ? null : v))}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover((v) => (v === i ? null : v))}
                >
                  {d.count > 0 ? (
                    <span
                      className="metrics-chart__bar"
                      style={{
                        height: `${h}%`,
                        background: BAR_COLOR,
                        maxWidth: MAX_BAR,
                      }}
                    />
                  ) : null}
                  {i === peakIdx && d.count > 0 ? (
                    <span
                      className="metrics-chart__peak"
                      style={{ bottom: `calc(${h}% + 4px)` }}
                      aria-hidden
                    >
                      {d.count}
                    </span>
                  ) : null}
                </button>
                {hover === i ? (
                  <span className="metrics-chart__tooltip" role="tooltip">
                    <strong>{d.count}</strong>{" "}
                    {d.count === 1 ? "resposta" : "respostas"}
                    <span>{formatDay(d.day, true)}</span>
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>
      <div className="metrics-chart__x" aria-hidden>
        {data.map((d, i) => (
          <span key={d.day}>
            {i % labelEvery === 0 || i === data.length - 1 ? formatDay(d.day) : ""}
          </span>
        ))}
      </div>
      <details className="metrics-chart__table">
        <summary>Ver como tabela</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">Dia</th>
              <th scope="col">Respostas</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.day}>
                <td>{formatDay(d.day, true)}</td>
                <td>{d.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
