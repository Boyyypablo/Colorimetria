import { describe, expect, it } from "vitest";
import {
  ATTACHMENT_ERRORS,
  MAX_ATTACHMENT_BYTES,
  detectImageMimeFromBytes,
  isInternalNoteMarker,
  toPublicAttachments,
  validateAttachmentBatch,
  validateAttachmentBuffer,
} from "@/lib/desk/attachments";
import {
  computeAgeFromBirthDate,
  formatDayDividerLabel,
  formatRelativeWait,
  formatSharedMessagePreview,
} from "@/lib/desk/chat-window";
import { projectSharedClientMessages } from "@/lib/desk/client-chat";
import { computeSharedWaitingSince } from "@/lib/desk/consultant-inbox";
import { buildQuickReplies } from "@/lib/desk/quick-replies";

const JPEG_MAGIC = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
]);
const PNG_MAGIC = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const WEBP_MAGIC = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);

describe("DESK-PRO-1 — confidencialidade no servidor e waitingSince", () => {
  it("remove notas internas e mensagens SYSTEM legadas de encaminhamento da projeção da cliente", () => {
    const projected = projectSharedClientMessages([
      {
        id: "m1",
        role: "CLIENT",
        body: "Oi, tenho dúvida sobre batom.",
        createdAt: new Date("2026-11-24T12:00:00Z"),
        author: { name: "Ana Paula" },
      },
      {
        id: "m2",
        role: "SYSTEM",
        body: "Nota secreta da equipe: cliente tem dúvida recorrente.",
        attachments: { __internal: "note" },
        createdAt: new Date("2026-11-24T12:02:00Z"),
        author: { name: "Consultora Maria" },
      },
      {
        id: "m3",
        role: "SYSTEM",
        body: "Atendimento encaminhado para Beatriz. Nota: motivo interno confidencial",
        createdAt: new Date("2026-11-24T12:03:00Z"),
        author: { name: "Consultora Maria" },
      },
      {
        id: "m4",
        role: "CONSULTANT",
        body: "Olá, Ana! Veja esta referência de batom.",
        attachments: [
          {
            id: "att_1",
            storagePath: "u_1/segredo-interno.jpg",
            name: "batom.jpg",
            mime: "image/jpeg",
            size: 12345,
          },
        ],
        createdAt: new Date("2026-11-24T12:05:00Z"),
        author: { name: "Beatriz" },
      },
    ]);

    expect(projected.map((m) => m.id)).toEqual(["m1", "m4"]);
    expect(JSON.stringify(projected)).not.toContain("Nota secreta");
    expect(JSON.stringify(projected)).not.toContain("motivo interno");
    expect(JSON.stringify(projected)).not.toContain("segredo-interno.jpg");
    expect(projected[1]?.attachments).toEqual([
      {
        id: "att_1",
        name: "batom.jpg",
        mime: "image/jpeg",
        size: 12345,
        url: "/api/desk/attachments/m4/att_1",
      },
    ]);
  });

  it("notas internas e eventos SYSTEM não alteram waitingSince nem pendência", () => {
    const waiting = computeSharedWaitingSince([
      { role: "CLIENT", createdAt: new Date("2026-11-24T10:00:00Z") },
      { role: "SYSTEM", createdAt: new Date("2026-11-24T10:30:00Z") },
      { role: "CLIENT", createdAt: new Date("2026-11-24T11:00:00Z") },
      { role: "SYSTEM", createdAt: new Date("2026-11-24T11:15:00Z") },
    ]);
    expect(waiting).toBe("2026-11-24T10:00:00.000Z");

    const answered = computeSharedWaitingSince([
      { role: "CLIENT", createdAt: new Date("2026-11-24T10:00:00Z") },
      { role: "CONSULTANT", createdAt: new Date("2026-11-24T10:20:00Z") },
      { role: "SYSTEM", createdAt: new Date("2026-11-24T10:30:00Z") },
    ]);
    expect(answered).toBeNull();
  });

  it("identifica marcador de nota interna sem confundir com lista de anexos", () => {
    expect(isInternalNoteMarker({ __internal: "note" })).toBe(true);
    expect(isInternalNoteMarker([])).toBe(false);
    expect(isInternalNoteMarker(null)).toBe(false);
    expect(toPublicAttachments("m1", { __internal: "note" })).toEqual([]);
  });
});

describe("DESK-PRO-1 — 5 respostas rápidas com interpolação e fallbacks", () => {
  it("interpola primeiro nome e estação efetiva nos 5 modelos", () => {
    const list = buildQuickReplies({
      clientName: "Ana Paula Silva",
      seasonName: "Outono Verdadeiro",
    });
    expect(list).toHaveLength(5);
    expect(list.map((t) => t.label)).toEqual([
      "Boas-vindas",
      "Maquiagem/batom",
      "Trabalho/neutros",
      "Cabelo/tom",
      "Fechamento gentil",
    ]);
    for (const tpl of list) {
      expect(tpl.body).toContain("Olá, Ana!");
      expect(tpl.body).toContain("Outono Verdadeiro");
      expect(tpl.body).not.toMatch(/\{nome\}|\{estacao\}/);
      expect(tpl.body.length).toBeLessThanOrEqual(2000);
    }
  });

  it("usa fallbacks limpos quando nome ou estação estiverem ausentes (ou e-mail)", () => {
    const list = buildQuickReplies({
      clientName: "cliente@email.com",
      seasonName: null,
    });
    expect(list[0]?.body).toMatch(/^Olá! /);
    expect(list[0]?.body).toContain("pela sua cartela");
    expect(list[1]?.body).toContain("a sua cartela");
    for (const tpl of list) {
      expect(tpl.body).not.toMatch(/\{nome\}|\{estacao\}|@/);
    }
  });
});

describe("DESK-PRO-1 — validação de anexos de imagem", () => {
  it("reconhece magic bytes reais e rejeita arquivo disfarçado ou > 2 MB", () => {
    expect(detectImageMimeFromBytes(JPEG_MAGIC)).toBe("image/jpeg");
    expect(detectImageMimeFromBytes(PNG_MAGIC)).toBe("image/png");
    expect(detectImageMimeFromBytes(WEBP_MAGIC)).toBe("image/webp");

    const fakeJpg = new TextEncoder().encode("<html><script>alert(1)</script></html>");
    expect(
      validateAttachmentBuffer({
        name: "falso.jpg",
        size: fakeJpg.length,
        bytes: fakeJpg,
      }),
    ).toEqual({ ok: false, message: ATTACHMENT_ERRORS.invalidType });

    expect(
      validateAttachmentBuffer({
        name: "pesada.jpg",
        size: MAX_ATTACHMENT_BYTES + 1,
        bytes: JPEG_MAGIC,
      }),
    ).toEqual({ ok: false, message: ATTACHMENT_ERRORS.tooLarge });

    expect(
      validateAttachmentBuffer({
        name: "ok.png",
        size: PNG_MAGIC.length,
        bytes: PNG_MAGIC,
      }),
    ).toEqual({ ok: true, mime: "image/png" });
  });

  it("valida lote misto preservando válidos até o limite de 3 imagens", () => {
    const batch = validateAttachmentBatch(
      [
        { name: "1.jpg", type: "image/jpeg", size: 500_000 },
        { name: "doc.pdf", type: "application/pdf", size: 100_000 },
        { name: "grande.png", type: "image/png", size: MAX_ATTACHMENT_BYTES + 50 },
        { name: "2.png", type: "image/png", size: 400_000 },
        { name: "3.webp", type: "image/webp", size: 300_000 },
        { name: "4.jpg", type: "image/jpeg", size: 200_000 },
      ],
      0,
    );

    expect(batch.accepted.map((a) => a.name)).toEqual([
      "1.jpg",
      "2.png",
      "3.webp",
    ]);
    expect(batch.errors).toEqual([
      `doc.pdf: ${ATTACHMENT_ERRORS.invalidType}`,
      `grande.png: ${ATTACHMENT_ERRORS.tooLarge}`,
      ATTACHMENT_ERRORS.tooMany,
    ]);
  });
});

describe("DESK-PRO-1 — helpers de tempo relativo, dia, idade e prévia", () => {
  const now = new Date("2026-11-24T15:00:00.000Z");

  it("formata tempo de espera relativo e separador de dia", () => {
    expect(formatRelativeWait("2026-11-24T14:59:40.000Z", now)).toBe("Agora");
    expect(formatRelativeWait("2026-11-24T14:46:00.000Z", now)).toBe("há 14 min");
    expect(formatRelativeWait("2026-11-24T13:00:00.000Z", now)).toBe("há 2 h");
    expect(formatRelativeWait("2026-11-21T15:00:00.000Z", now)).toBe("há 3 d");

    expect(formatDayDividerLabel("2026-11-24T14:00:00.000Z", { now })).toBe("Hoje");
    expect(formatDayDividerLabel("2026-11-23T14:00:00.000Z", { now })).toBe("Ontem");
  });

  it("calcula idade inteira e prévia de imagem sem texto", () => {
    expect(computeAgeFromBirthDate("1992-05-10T00:00:00.000Z", now)).toBe(34);
    expect(computeAgeFromBirthDate("1992-12-10T00:00:00.000Z", now)).toBe(33);
    expect(formatSharedMessagePreview("", 1)).toBe("1 imagem");
    expect(formatSharedMessagePreview("   ", 3)).toBe("3 imagens");
    expect(formatSharedMessagePreview("Olá!", 2)).toBe("Olá!");
  });
});
