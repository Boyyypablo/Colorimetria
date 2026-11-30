import nodemailer from "nodemailer";
import type { AppLocale } from "@/lib/i18n/locale";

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
  locale?: AppLocale;
  purpose?: "signup" | "reset";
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
  locale?: AppLocale;
  purpose?: "signup" | "reset";
}): { subject: string; html: string; text: string } {
  const isEn = input.locale === "en";
  const firstName = input.recipientName?.trim().split(/\s+/)[0] || "";
  const greeting = isEn
    ? firstName
      ? `Hello, ${firstName}.`
      : "Hello."
    : firstName
      ? `Olá, ${firstName}!`
      : "Olá!";
  const safeGreeting = escapeHtml(greeting);
  const safeCode = escapeHtml(input.code);

  const isReset = input.purpose === "reset";
  const subject = isReset
    ? isEn
      ? "Code to reset your password — Glowing"
      : "Código para redefinir sua senha — Glowing"
    : isEn
      ? "Your verification code — Glowing"
      : "Seu código de verificação — Glowing";

  const bodyCopy = isReset
    ? isEn
      ? "Use the 6-digit code below to choose a new password."
      : "Use o código de 6 dígitos abaixo para escolher uma nova senha."
    : isEn
      ? "Use the 6-digit code below to confirm your email and finish creating your Glowing account."
      : "Use o código de 6 dígitos abaixo para confirmar seu e-mail e concluir seu cadastro na Glowing.";
  const expiryCopy = isEn
    ? "This code lasts 10 minutes and can be used only once."
    : "Este código vale por 10 minutos e só pode ser usado uma vez.";
  const ignoreCopy = isReset
    ? isEn
      ? "If you did not ask to reset your password, you can ignore this email. Your current password stays the same."
      : "Se você não pediu essa troca, ignore este e-mail. Sua senha atual continua valendo."
    : isEn
      ? "If you did not ask to create this account, you can ignore this email."
      : "Se você não pediu este cadastro, pode ignorar este e-mail.";
  const signoff = isEn ? "The Glowing team" : "Equipe Glowing";
  const footer = isEn
    ? "Glowing · Personal color and 1-on-1 color consultation"
    : "Glowing · Colorimetria pessoal e consultoria individual";

  const text = [
    greeting,
    "",
    bodyCopy,
    "",
    input.code,
    "",
    expiryCopy,
    ignoreCopy,
    "",
    signoff,
  ].join("\n");

  const html = `<!doctype html>
<html lang="${isEn ? "en-US" : "pt-BR"}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${escapeHtml(subject)}</title>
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
                  ${escapeHtml(bodyCopy)}
                </p>
                <div style="margin:0 0 22px 0;padding:18px 20px;background-color:#faf5ec;border:1px solid #e4d8c3;border-radius:6px;text-align:center;">
                  <span style="font-family:'Courier New',Courier,monospace;font-size:32px;font-weight:700;letter-spacing:0.28em;color:#1a1208;">
                    ${safeCode}
                  </span>
                </div>
                <p style="margin:0 0 10px 0;font-size:13px;color:#6a5a4a;">
                  ${escapeHtml(expiryCopy)}
                </p>
                <p style="margin:0;font-size:13px;color:#8a7a6a;">
                  ${escapeHtml(ignoreCopy)}
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding-top:24px;margin-top:24px;border-top:1px solid #ede6d8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:12px;color:#9a8a7a;">
                ${escapeHtml(footer)}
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
  const isEn = input.locale === "en";
  const { subject, html, text } = buildVerificationEmailContent({
    code: input.code,
    recipientName: input.recipientName,
    locale: input.locale,
    purpose: input.purpose,
  });

  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  const replyTo = process.env.EMAIL_REPLY_TO?.trim() || undefined;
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
        ...(replyTo ? { reply_to: replyTo } : {}),
        subject,
        html,
        text,
      }),
    });

    if (!response.ok) {
      throw new EmailProviderError(
        isEn
          ? "We couldn't send the verification email right now. Please try again shortly."
          : "Não foi possível enviar o e-mail de verificação agora. Tente novamente em instantes.",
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
        ...(replyTo ? { replyTo } : {}),
        subject,
        html,
        text,
      });
    } catch {
      throw new EmailProviderError(
        isEn
          ? "We couldn't send the verification email right now. Please try again shortly."
          : "Não foi possível enviar o e-mail de verificação agora. Tente novamente em instantes.",
        502,
      );
    }

    return { ok: true, provider: "smtp", devPreview: false };
  }

  if (process.env.NODE_ENV !== "production") {
    console.info(
      `[DEV EMAIL OTP] para=${input.to} locale=${input.locale ?? "pt"} codigo=${input.code} expira=10min`,
    );
    return { ok: true, provider: "dev", devPreview: true };
  }

  throw new EmailProviderError(
    isEn
      ? "Email delivery is temporarily unavailable."
      : "Envio de e-mail temporariamente indisponível.",
    503,
  );
}
