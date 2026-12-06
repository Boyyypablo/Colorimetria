import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockSendMail, mockCreateTransport } = vi.hoisted(() => {
  const mockSendMail = vi.fn();
  const mockCreateTransport = vi.fn(() => ({
    sendMail: mockSendMail,
  }));
  return { mockSendMail, mockCreateTransport };
});

vi.mock("nodemailer", () => ({
  default: {
    createTransport: mockCreateTransport,
  },
}));

import {
  buildConsultantReplyEmailContent,
  buildVerificationEmailContent,
  EmailProviderError,
  sendVerificationCodeEmail,
} from "@/lib/email/mailer";

const ORIGINAL_ENV = { ...process.env };
const ORIGINAL_FETCH = global.fetch;

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env.BREVO_API_KEY;
  delete process.env.RESEND_API_KEY;
  delete process.env.EMAIL_FROM;
  delete process.env.EMAIL_REPLY_TO;
  delete process.env.EMAIL_ASSET_BASE_URL;
  delete process.env.AUTH_URL;
  delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
  delete process.env.VERCEL_URL;
  delete process.env.SMTP_HOST;
  delete process.env.SMTP_PORT;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
});

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
  global.fetch = ORIGINAL_FETCH;
});

describe("email mailer", () => {
  it("gera HTML e texto com marca Glowing e sem jargão de IA", () => {
    const content = buildVerificationEmailContent({
      code: "482913",
      recipientName: "Marina Silva",
    });

    expect(content.subject).toContain("Glowing");
    expect(content.html).toContain("482913");
    expect(content.html).toContain("Olá, Marina!");
    expect(content.html).toContain("10 minutos");
    expect(content.text).toContain("482913");
    const combined = `${content.subject} ${content.html} ${content.text}`;
    expect(combined).not.toMatch(/\bia\b|algoritmo|robô|revisão humana|\bdesk\b/i);
  });

  it("envia via Brevo HTTP mantendo o mesmo template Glowing quando BREVO_API_KEY está configurada", async () => {
    process.env.BREVO_API_KEY = "xkeysib-test-123";
    process.env.EMAIL_FROM = "Glowing <glowingconsult@hotmail.com>";
    process.env.EMAIL_REPLY_TO = "glowingconsult@hotmail.com";
    process.env.AUTH_URL = "https://colometria-eta.vercel.app";

    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ messageId: "<b1@brevo>" }), { status: 201 }),
    );
    global.fetch = fetchMock as unknown as typeof fetch;

    const result = await sendVerificationCodeEmail({
      to: "cliente@example.com",
      code: "918273",
      recipientName: "Carla",
    });

    expect(result).toEqual({ ok: true, provider: "brevo", devPreview: false });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect(init.method).toBe("POST");
    const parsedBody = JSON.parse(String(init.body));
    expect(parsedBody.sender).toEqual({
      name: "Glowing",
      email: "glowingconsult@hotmail.com",
    });
    expect(parsedBody.replyTo).toEqual({ email: "glowingconsult@hotmail.com" });
    expect(parsedBody.to).toEqual([{ email: "cliente@example.com", name: "Carla" }]);
    expect(parsedBody.textContent).toContain("918273");
    expect(parsedBody.htmlContent).toContain("Olá, Carla!");
    expect(parsedBody.htmlContent).toContain(
      "https://colometria-eta.vercel.app/brand/glowing/email-card-top.jpg",
    );
    expect(parsedBody.htmlContent).toContain(
      "https://colometria-eta.vercel.app/brand/glowing/email-card-bottom.jpg",
    );
  });

  it("envia via Resend HTTP quando RESEND_API_KEY está configurada", async () => {
    process.env.RESEND_API_KEY = "re_test_123";
    process.env.EMAIL_FROM = "Glowing <no-reply@glowing.com.br>";
    process.env.EMAIL_REPLY_TO = "contato@glowing.com.br";

    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: "em_1" }), { status: 200 }));
    global.fetch = fetchMock as unknown as typeof fetch;

    const result = await sendVerificationCodeEmail({
      to: "cliente@example.com",
      code: "123456",
      recipientName: "Ana",
    });

    expect(result).toEqual({ ok: true, provider: "resend", devPreview: false });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.method).toBe("POST");
    const parsedBody = JSON.parse(String(init.body));
    expect(parsedBody.from).toBe("Glowing <no-reply@glowing.com.br>");
    expect(parsedBody.reply_to).toBe("contato@glowing.com.br");
    expect(parsedBody.to).toEqual(["cliente@example.com"]);
    expect(parsedBody.text).toContain("123456");
    expect(parsedBody.html).toContain("cid:glowing-card-top");
    expect(parsedBody.html).toContain("cid:glowing-card-bottom");
    expect(parsedBody.attachments).toHaveLength(2);
    expect(parsedBody.attachments.map((a: { content_id: string }) => a.content_id)).toEqual([
      "glowing-card-top",
      "glowing-card-bottom",
    ]);
  });

  it("envia via SMTP (nodemailer) quando SMTP_* está configurado", async () => {
    process.env.SMTP_HOST = "smtp.example.com";
    process.env.SMTP_PORT = "465";
    process.env.SMTP_USER = "no-reply@glowing.com.br";
    process.env.SMTP_PASS = "app-pass";

    mockSendMail.mockResolvedValueOnce({ messageId: "msg-1" });

    const result = await sendVerificationCodeEmail({
      to: "cliente@example.com",
      code: "654321",
    });

    expect(result).toEqual({ ok: true, provider: "smtp", devPreview: false });
    expect(mockCreateTransport).toHaveBeenCalledWith({
      host: "smtp.example.com",
      port: 465,
      secure: true,
      auth: { user: "no-reply@glowing.com.br", pass: "app-pass" },
    });
    expect(mockSendMail).toHaveBeenCalledTimes(1);
  });

  it("em desenvolvimento sem provedor faz log local e retorna devPreview sem expor código no payload", async () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "test";
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});

    const result = await sendVerificationCodeEmail({
      to: "dev@example.com",
      code: "777888",
    });

    expect(result).toEqual({ ok: true, provider: "dev", devPreview: true });
    expect(JSON.stringify(result)).not.toContain("777888");
    expect(infoSpy).toHaveBeenCalled();
    infoSpy.mockRestore();
  });

  it("em produção sem provedor lança EmailProviderError 503", async () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";

    await expect(
      sendVerificationCodeEmail({
        to: "prod@example.com",
        code: "111222",
      }),
    ).rejects.toMatchObject({
      name: "EmailProviderError",
      status: 503,
    } satisfies Partial<EmailProviderError>);
  });

  it("gera e-mail OTP em inglês quando locale='en' respeitando copy oficial", () => {
    const content = buildVerificationEmailContent({
      code: "739104",
      recipientName: "Clara Reed",
      locale: "en",
    });

    expect(content.subject).toBe("Your verification code — Glowing");
    expect(content.html).toContain('lang="en-US"');
    expect(content.html).toContain("Hello, Clara.");
    expect(content.html).toContain("739104");
    expect(content.text).toContain("The Glowing team");
    const combined = `${content.subject} ${content.html} ${content.text}`;
    expect(combined).not.toMatch(/\bai\b|algorithm|\brobot\b|human review|right color|wrong color/i);
  });
});

describe("aviso de resposta da consultora", () => {
  const url = "https://glowing.test/analyses/abc123#consultora";

  it("leva o link da cartela no botão e no texto, sem o conteúdo da mensagem", () => {
    const { subject, html, text } = buildConsultantReplyEmailContent({
      recipientName: "Maria Clara Souza",
      analysisUrl: url,
    });
    expect(subject).toBe("Sua consultora respondeu — Glowing");
    expect(html).toContain(`href="${url}"`);
    expect(html).toContain("Abrir minha cartela");
    expect(html).toContain("Olá, Maria!");
    expect(text).toContain(`Abrir minha cartela: ${url}`);
    expect(html).toContain('lang="pt-BR"');
  });

  it("escapa nome e link e tem versão em inglês", () => {
    const { subject, html } = buildConsultantReplyEmailContent({
      recipientName: "<b>Ana</b>",
      analysisUrl: "https://glowing.test/a?x=1&y=\"2\"",
      locale: "en",
    });
    expect(subject).toBe("Your consultant replied — Glowing");
    expect(html).not.toContain("<b>Ana</b>");
    expect(html).toContain("&lt;b&gt;Ana&lt;/b&gt;");
    expect(html).toContain("x=1&amp;y=&quot;2&quot;");
    expect(html).toContain('lang="en-US"');
  });
});
