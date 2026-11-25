import nodemailer from "nodemailer";

export class EmailProviderError extends Error {
  status: number;

  constructor(message: string, status = 503) {
    super(message);
    this.name = "EmailProviderError";
    this.status = status;
  }
}

export type SendVerificationEmailInput = {
  to: string;
  code: string;
  recipientName?: string | null;
};

export type SendVerificationEmailResult = {
  ok: true;
  provider: "resend" | "smtp" | "dev";
  devPreview: boolean;
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function buildVerificationEmailContent(input: {
  code: string;
  recipientName?: string | null;
}): { subject: string; html: string; text: string } {
  const firstName = input.recipientName?.trim().split(/\s+/)[0] || "";
  const greeting = firstName ? `Olá, ${firstName}!` : "Olá!";
  const safeGreeting = escapeHtml(greeting);
  const safeCode = escapeHtml(input.code);

  const subject = "Seu código de verificação — Glowing";

  const text = [
    greeting,
    "",
    "Use o código abaixo para confirmar seu e-mail e finalizar seu cadastro na Glowing:",
    "",
    input.code,
    "",
    "Este código expira em 10 minutos.",
    "Se você não solicitou este cadastro, basta ignorar este e-mail.",
    "",
    "Equipe Glowing",
  ].join("\n");

  const html = `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${subject}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#faf7f0;font-family:Georgia,'Times New Roman',serif;color:#1a1208;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#faf7f0;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#fffdf9;border:1px solid #ede6d8;border-radius:8px;padding:32px 28px;">
            <tr>
              <td style="font-family:Georgia,'Times New Roman',serif;font-size:22px;letter-spacing:0.06em;color:#1a1208;padding-bottom:18px;border-bottom:1px solid #ede6d8;">
                Glowing
              </td>
            </tr>
            <tr>
              <td style="padding-top:24px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:15px;line-height:1.6;color:#3f3225;">
                <p style="margin:0 0 12px 0;font-size:17px;color:#1a1208;">${safeGreeting}</p>
                <p style="margin:0 0 22px 0;">
                  Use o código de 6 dígitos abaixo para confirmar seu e-mail e concluir o cadastro na sua conta Glowing:
                </p>
                <div style="margin:0 0 22px 0;padding:18px 20px;background-color:#faf5ec;border:1px solid #e4d8c3;border-radius:6px;text-align:center;">
                  <span style="font-family:'Courier New',Courier,monospace;font-size:32px;font-weight:700;letter-spacing:0.28em;color:#1a1208;">
                    ${safeCode}
                  </span>
                </div>
                <p style="margin:0 0 10px 0;font-size:13px;color:#6a5a4a;">
                  Este código é válido por <strong>10 minutos</strong> e só pode ser usado uma vez.
                </p>
                <p style="margin:0;font-size:13px;color:#8a7a6a;">
                  Se você não solicitou este cadastro, pode ignorar este e-mail com segurança.
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding-top:24px;margin-top:24px;border-top:1px solid #ede6d8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:12px;color:#9a8a7a;">
                Glowing · Colorimetria pessoal e consultoria individual
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, html, text };
}

export async function sendVerificationCodeEmail(
  input: SendVerificationEmailInput,
): Promise<SendVerificationEmailResult> {
  const { subject, html, text } = buildVerificationEmailContent({
    code: input.code,
    recipientName: input.recipientName,
  });

  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  if (resendApiKey) {
    const from =
      process.env.EMAIL_FROM?.trim() || "Glowing <onboarding@resend.dev>";

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [input.to],
        subject,
        html,
        text,
      }),
    });

    if (!response.ok) {
      throw new EmailProviderError(
        "Não foi possível enviar o e-mail de verificação agora. Tente novamente em instantes.",
        502,
      );
    }

    return { ok: true, provider: "resend", devPreview: false };
  }

  const smtpHost = process.env.SMTP_HOST?.trim();
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();

  if (smtpHost && smtpUser && smtpPass) {
    const portRaw = Number(process.env.SMTP_PORT || "587");
    const port = Number.isFinite(portRaw) && portRaw > 0 ? portRaw : 587;
    const from = process.env.EMAIL_FROM?.trim() || smtpUser;

    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port,
      secure: port === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });

    try {
      await transporter.sendMail({
        from,
        to: input.to,
        subject,
        html,
        text,
      });
    } catch {
      throw new EmailProviderError(
        "Não foi possível enviar o e-mail de verificação agora. Tente novamente em instantes.",
        502,
      );
    }

    return { ok: true, provider: "smtp", devPreview: false };
  }

  if (process.env.NODE_ENV !== "production") {
    console.info(
      `[DEV EMAIL OTP] para=${input.to} codigo=${input.code} expira=10min`,
    );
    return { ok: true, provider: "dev", devPreview: true };
  }

  throw new EmailProviderError(
    "Envio de e-mail temporariamente indisponível.",
    503,
  );
}
