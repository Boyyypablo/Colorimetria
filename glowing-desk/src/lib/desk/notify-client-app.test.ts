import { describe, expect, it, vi } from "vitest";
import { DESK_NOTIFY_HEADER, verifyDeskNotify } from "./desk-notify-signature";
import { clientAppBaseUrl, notifyClientAppOfReply } from "./notify-client-app";

const SECRET = "k".repeat(40);
const env = { CLIENT_APP_URL: "https://glowing.test/", DESK_NOTIFY_SECRET: SECRET };
const input = { threadId: "t1", messageId: "m1" };

describe("aviso ao app da cliente quando a consultora responde", () => {
  it("faz POST assinado na rota interna do app da cliente", async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 202 }));
    await expect(notifyClientAppOfReply(input, { env, fetchImpl })).resolves.toBe("sent");
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://glowing.test/api/internal/desk/reply-notify");
    const headers = init.headers as Record<string, string>;
    expect(verifyDeskNotify(SECRET, headers[DESK_NOTIFY_HEADER], String(init.body))).toBe(true);
    expect(JSON.parse(String(init.body))).toEqual(input);
  });

  it("fica desligado sem URL ou segredo, e não lança erro se a rede falhar", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error("offline");
    });
    await expect(notifyClientAppOfReply(input, { env: {}, fetchImpl })).resolves.toBe("disabled");
    await expect(
      notifyClientAppOfReply(input, { env: { ...env, DESK_NOTIFY_SECRET: "curto" }, fetchImpl }),
    ).resolves.toBe("disabled");
    expect(fetchImpl).not.toHaveBeenCalled();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await expect(notifyClientAppOfReply(input, { env, fetchImpl })).resolves.toBe("failed");
    const refused = vi.fn(async () => new Response(null, { status: 401 }));
    await expect(notifyClientAppOfReply(input, { env, fetchImpl: refused })).resolves.toBe("failed");
    warn.mockRestore();
  });

  it("aceita só URL http(s) e tira a barra final", () => {
    expect(clientAppBaseUrl({ CLIENT_APP_URL: "https://a.test///" })).toBe("https://a.test");
    expect(clientAppBaseUrl({ CLIENT_APP_URL: "a.test" })).toBeNull();
    expect(clientAppBaseUrl({})).toBeNull();
  });
});
