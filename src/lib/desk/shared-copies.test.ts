import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Até existir um pacote compartilhado (packages/desk-core), a lógica do chat vive
 * copiada em src/lib/desk (app das clientes) e glowing-desk/src/lib/desk (painel).
 * Este teste falha se as cópias divergirem. O que muda por app fica fora delas:
 * attachments-route.ts (rota dos anexos), @/lib/payments/config e @/lib/i18n/locale.
 */
const SHARED = [
  "attachments.ts",
  "chat-access.ts",
  "chat-access.test.ts",
  "chat-plans.ts",
  "chat-window.ts",
  "chat-window.test.ts",
  "desk-notify-signature.ts",
  "desk-notify-signature.test.ts",
  "pii-filter.ts",
  "pii-filter.test.ts",
];

const root = process.cwd();
const appDir = path.join(root, "src/lib/desk");
const deskDir = path.join(root, "glowing-desk/src/lib/desk");
// Fim de linha não conta (o Git normaliza com core.autocrlf).
const read = (p: string) => fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n");

describe.skipIf(!fs.existsSync(deskDir))("cópias de src/lib/desk nos dois apps", () => {
  it.each(SHARED)("%s é idêntico no app das clientes e no glowing-desk", (file) => {
    expect(read(path.join(deskDir, file))).toBe(read(path.join(appDir, file)));
  });
});
