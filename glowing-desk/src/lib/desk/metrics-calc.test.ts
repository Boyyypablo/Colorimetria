import { describe, expect, it } from "vitest";
import {
  computeResponseSamples,
  dailySeries,
  formatDuration,
  percentile,
  type MetricMessage,
} from "./metrics-calc";

const T0 = new Date("2026-12-01T12:00:00.000Z").getTime();
const at = (min: number) => new Date(T0 + min * 60_000);

describe("computeResponseSamples", () => {
  it("mede da primeira mensagem pendente da cliente até a resposta", () => {
    const msgs: MetricMessage[] = [
      { threadId: "t1", role: "CLIENT", authorId: "c", createdAt: at(0) },
      { threadId: "t1", role: "CLIENT", authorId: "c", createdAt: at(5) },
      { threadId: "t1", role: "CONSULTANT", authorId: "ana", createdAt: at(30) },
      { threadId: "t1", role: "CLIENT", authorId: "c", createdAt: at(60) },
      { threadId: "t1", role: "CONSULTANT", authorId: "bia", createdAt: at(70) },
      { threadId: "t1", role: "CONSULTANT", authorId: "bia", createdAt: at(71) },
    ];
    const samples = computeResponseSamples(msgs);
    expect(samples).toHaveLength(2);
    expect(samples[0]).toMatchObject({
      consultantId: "ana",
      ms: 30 * 60_000,
      isFirstReply: true,
    });
    expect(samples[1]).toMatchObject({
      consultantId: "bia",
      ms: 10 * 60_000,
      isFirstReply: false,
    });
  });

  it("ignora mensagem da consultora sem pergunta pendente e cliente sem resposta", () => {
    const msgs: MetricMessage[] = [
      { threadId: "t2", role: "CONSULTANT", authorId: "ana", createdAt: at(0) },
      { threadId: "t2", role: "CLIENT", authorId: "c", createdAt: at(10) },
    ];
    expect(computeResponseSamples(msgs)).toEqual([]);
  });

  it("separa conversas e não depende da ordem de entrada", () => {
    const msgs: MetricMessage[] = [
      { threadId: "b", role: "CONSULTANT", authorId: "ana", createdAt: at(20) },
      { threadId: "a", role: "CONSULTANT", authorId: "ana", createdAt: at(3) },
      { threadId: "b", role: "CLIENT", authorId: "c", createdAt: at(0) },
      { threadId: "a", role: "CLIENT", authorId: "c", createdAt: at(1) },
    ];
    const byThread = Object.fromEntries(
      computeResponseSamples(msgs).map((s) => [s.threadId, s.ms / 60_000]),
    );
    expect(byThread).toEqual({ a: 2, b: 20 });
  });
});

describe("percentile", () => {
  it("calcula mediana e p90 com interpolação", () => {
    const v = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
    expect(percentile(v, 0.5)).toBe(55);
    expect(percentile(v, 0.9)).toBeCloseTo(91);
    expect(percentile([7], 0.9)).toBe(7);
    expect(percentile([], 0.5)).toBeNull();
  });
});

describe("formatDuration", () => {
  it("formata minutos, horas e dias", () => {
    expect(formatDuration(null)).toBe("—");
    expect(formatDuration(20_000)).toBe("< 1 min");
    expect(formatDuration(12 * 60_000)).toBe("12 min");
    expect(formatDuration(130 * 60_000)).toBe("2 h 10 min");
    expect(formatDuration(28 * 3_600_000)).toBe("1 d 4 h");
  });
});

describe("dailySeries", () => {
  it("preenche dias sem dados com zero (fuso de Brasília)", () => {
    const from = new Date("2026-12-01T03:00:00.000Z"); // 00h BRT
    const to = new Date("2026-12-03T23:00:00.000Z");
    const series = dailySeries(
      [new Date("2026-12-01T15:00:00Z"), new Date("2026-12-03T15:00:00Z"), new Date("2026-12-03T16:00:00Z")],
      from,
      to,
    );
    expect(series).toEqual([
      { day: "2026-12-01", count: 1 },
      { day: "2026-12-02", count: 0 },
      { day: "2026-12-03", count: 2 },
    ]);
  });
});
