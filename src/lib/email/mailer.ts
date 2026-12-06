import fs from "node:fs";
import path from "node:path";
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

export type SendVerificationEmailResult = EmailDeliveryResult;

type InlineCardAsset = {
  cid: string;
  filename: string;
  content: Buffer;
  base64: string;
};

const CARD_TOP_CID = "glowing-card-top";
const CARD_BOTTOM_CID = "glowing-card-bottom";

let cachedCardAssets: InlineCardAsset[] | null = null;

function loadInlineCardAssets(): InlineCardAsset[] {
  if (cachedCardAssets) return cachedCardAssets;

  const brandDir = path.join(process.cwd(), "public", "brand", "glowing");
  const files: Array<{ cid: string; filename: string; diskName: string }> = [
    {
      cid: CARD_TOP_CID,
      filename: "glowing-card-top.jpg",
      diskName: "email-card-top.jpg",
    },
    {
      cid: CARD_BOTTOM_CID,
      filename: "glowing-card-bottom.jpg",
      diskName: "email-card-bottom.jpg",
    },
  ];

  const loaded: InlineCardAsset[] = [];
  for (const file of files) {
    const fullPath = path.join(brandDir, file.diskName);
    try {
      const content = fs.readFileSync(fullPath);
      loaded.push({
        cid: file.cid,
        filename: file.filename,
        content,
        base64: content.toString("base64"),
      });
    } catch {
      // Se os recortes não existirem no ambiente, envia o HTML sem anexos
      return [];
    }
  }

  cachedCardAssets = loaded;
  return loaded;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Partes variáveis do cartão da marca (topo/rodapé com imagem, miolo em papel). */
type BrandCardParts = {
  lang: "pt-BR" | "en-US";
  subject: string;
  preheader: string;
  eyebrow: string;
  greeting: string;
  bodyCopy: string;
  /** HTML já seguro (escapado) do destaque central: código ou botão. */
  centerHtml: string;
  noteCopy: string;
  footnoteCopy: string;
  footer: string;
};

/** Layout HTML compartilhado pelos e-mails transacionais (cartão Glowing). */
function renderBrandCardEmail(p: BrandCardParts): string {
  return `<!doctype html>
<html lang="${p.lang}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <meta name="color-scheme" content="light" />
    <meta name="supported-color-schemes" content="light" />
    <title>${escapeHtml(p.subject)}</title>
    <style>
      @media only screen and (max-width: 480px) {
        .email-outer { padding: 14px 8px 24px 8px !important; }
        .card-body { padding: 2px 10px 6px 10px !important; }
        .card-eyebrow { font-size: 9px !important; letter-spacing: 0.14em !important; margin-bottom: 6px !important; }
        .card-greeting { font-size: 20px !important; margin-bottom: 6px !important; }
        .card-copy { font-size: 12.5px !important; line-height: 1.5 !important; margin-bottom: 12px !important; }
        .card-code-cell { padding: 10px 8px 11px 8px !important; }
        .card-code-label { font-size: 8px !important; letter-spacing: 0.14em !important; }
        .card-code { font-size: 24px !important; letter-spacing: 0.16em !important; padding-left: 0.16em !important; }
        .card-expiry { font-size: 11px !important; margin-top: 10px !important; }
      }
    </style>
  </head>
  <body style="margin:0;padding:0;background-color:#f7f4f6;color:#24181c;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:#f7f4f6;">
      ${escapeHtml(p.preheader)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;
    </div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" class="email-outer" style="width:100%;table-layout:fixed;background-color:#f7f4f6;padding:28px 12px 36px 12px;box-sizing:border-box;">
      <tr>
        <td align="center" style="padding:0;">
          <!--[if mso]><table role="presentation" width="560" cellspacing="0" cellpadding="0" border="0" align="center"><tr><td><![endif]-->
          <div style="width:100%;max-width:560px;margin:0 auto;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:560px;table-layout:fixed;border-collapse:collapse;background-color:#f0e7e5;border-radius:10px;overflow:hidden;box-shadow:0 18px 42px rgba(36,24,28,0.12);">
              <tr>
                <td style="padding:0;line-height:0;font-size:0;background-color:#f0e7e5;">
                  <img
                    src="cid:${CARD_TOP_CID}"
                    alt="Glowing"
                    style="display:block;width:100%;height:auto;border:0;outline:none;text-decoration:none;"
                  />
                </td>
              </tr>
              <tr>
                <td style="padding:0;background-color:#f0e7e5;">
                  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;border-collapse:collapse;table-layout:fixed;background-color:#f0e7e5;">
                    <colgroup>
                      <col style="width:4.22%;" />
                      <col style="width:0.88%;" />
                      <col style="width:9.44%;" />
                      <col style="width:1.06%;" />
                      <col style="width:68.80%;" />
                      <col style="width:1.02%;" />
                      <col style="width:9.44%;" />
                      <col style="width:0.88%;" />
                      <col style="width:4.26%;" />
                    </colgroup>
                    <tr>
                      <td style="padding:0;background-color:#f0e7e5;font-size:0;line-height:0;">&nbsp;</td>
                      <td style="padding:0;background-color:#f0e7e5;border-left:1.5px solid #633339;border-right:1px solid #cbb1a2;font-size:0;line-height:0;">&nbsp;</td>
                      <td style="padding:0;background-color:#f0e7e5;font-size:0;line-height:0;">&nbsp;</td>
                      <td style="padding:0;background-color:#f7f1eb;border-left:1.5px solid #602f39;border-right:1px solid #a17f72;font-size:0;line-height:0;">&nbsp;</td>
                      <td align="center" style="padding:0;background-color:#f7f1eb;vertical-align:middle;text-align:center;">
                        <div class="card-body" style="padding:4px 20px 8px 20px;">
                          <p class="card-eyebrow" style="margin:0 0 8px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:10px;font-weight:600;letter-spacing:0.22em;text-transform:uppercase;color:#6b2d45;">
                            ${escapeHtml(p.eyebrow)}
                          </p>
                          <p class="card-greeting" style="margin:0 0 10px 0;font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:400;line-height:1.2;color:#24181c;">
                            ${escapeHtml(p.greeting)}
                          </p>
                          <p class="card-copy" style="margin:0 0 18px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:14px;line-height:1.6;color:#5e5155;">
                            ${escapeHtml(p.bodyCopy)}
                          </p>
                          ${p.centerHtml}
                          <p class="card-expiry" style="margin:14px 0 0 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:12px;line-height:1.5;color:#7b6f73;">
                            ${escapeHtml(p.noteCopy)}
                          </p>
                        </div>
                      </td>
                      <td style="padding:0;background-color:#f7f1eb;border-left:1px solid #cfb8a4;border-right:1.5px solid #5e3034;font-size:0;line-height:0;">&nbsp;</td>
                      <td style="padding:0;background-color:#f0e7e5;font-size:0;line-height:0;">&nbsp;</td>
                      <td style="padding:0;background-color:#f0e7e5;border-left:1px solid #9f7c74;border-right:1.5px solid #5f3033;font-size:0;line-height:0;">&nbsp;</td>
                      <td style="padding:0;background-color:#f0e7e5;font-size:0;line-height:0;">&nbsp;</td>
                    </tr>
                  </table>
                </td>
              </tr>
              <tr>
                <td style="padding:0;line-height:0;font-size:0;background-color:#f0e7e5;">
                  <img
                    src="cid:${CARD_BOTTOM_CID}"
                    alt=""
                    style="display:block;width:100%;height:auto;border:0;outline:none;text-decoration:none;"
                  />
                </td>
              </tr>
            </table>

            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:560px;margin-top:16px;">
              <tr>
                <td align="center" style="padding:0 16px;text-align:center;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:12px;line-height:1.55;color:#7b6f73;">
                  <p style="margin:0 0 6px 0;">
                    ${escapeHtml(p.footnoteCopy)}
                  </p>
                  <p style="margin:0;color:#8b7765;">
                    ${escapeHtml(p.footer)}
                  </p>
                </td>
              </tr>
            </table>
          </div>
          <!--[if mso]></td></tr></table><![endif]-->
        </td>
      </tr>
    </table>
  </body>
</html>`;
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
  const safeCode = escapeHtml(input.code);

  const isReset = input.purpose === "reset";
  const eyebrow = isReset
    ? isEn
      ? "PASSWORD RESET"
      : "REDEFINIÇÃO DE SENHA"
    : isEn
      ? "EMAIL VERIFICATION"
      : "CONFIRMAÇÃO DE CADASTRO";

  const codeLabel = isEn ? "YOUR 6-DIGIT CODE" : "SEU CÓDIGO DE VERIFICAÇÃO";

  const subject = isReset
    ? isEn
      ? "Code to reset your password — Glowing"
      : "Código para redefinir sua senha — Glowing"
    : isEn
      ? "Your verification code — Glowing"
      : "Seu código de verificação — Glowing";

  const preheader = isReset
    ? isEn
      ? `Your Glowing code is ${input.code} — valid for 10 minutes to reset your password.`
      : `Seu código Glowing é ${input.code} — válido por 10 minutos para redefinir sua senha.`
    : isEn
      ? `Your Glowing code is ${input.code} — valid for 10 minutes to finish creating your account.`
      : `Seu código Glowing é ${input.code} — válido por 10 minutos para concluir seu cadastro.`;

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

  const codeBlock = `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:292px;margin:0 auto;border-collapse:separate;background-color:#ffffff;border:1px solid #e2cfc0;border-top:2px solid #6b2d45;border-radius:8px;">
                            <tr>
                              <td align="center" class="card-code-cell" style="padding:12px 14px 14px 14px;text-align:center;">
                                <p class="card-code-label" style="margin:0 0 6px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:9px;font-weight:600;letter-spacing:0.2em;text-transform:uppercase;color:#8b7765;">
                                  ${escapeHtml(codeLabel)}
                                </p>
                                <span class="card-code" style="display:inline-block;font-family:Georgia,'Times New Roman',serif;font-size:32px;font-weight:700;letter-spacing:0.24em;padding-left:0.24em;line-height:1.15;color:#6b2d45;">${safeCode}</span>
                              </td>
                            </tr>
                          </table>`;

  const html = renderBrandCardEmail({
    lang: isEn ? "en-US" : "pt-BR",
    subject,
    preheader,
    eyebrow,
    greeting,
    bodyCopy,
    centerHtml: codeBlock,
    noteCopy: expiryCopy,
    footnoteCopy: ignoreCopy,
    footer,
  });

  return { subject, html, text };
}

function parseEmailSender(
  raw: string,
  fallbackName = "Glowing",
): { name: string; email: string } {
  const trimmed = raw.trim();
  const angle = trimmed.match(/^(.*)<([^>]+)>$/);
  if (angle) {
    const name = angle[1]!.trim().replace(/^["']|["']$/g, "") || fallbackName;
    const email = angle[2]!.trim();
    return { name, email };
  }
  return { name: fallbackName, email: trimmed };
}

function resolvePublicEmailBaseUrl(): string {
  const explicit =
    process.env.EMAIL_ASSET_BASE_URL?.trim() ||
    process.env.AUTH_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (explicit && /^https?:\/\//i.test(explicit)) {
    return explicit.replace(/\/$/, "");
  }
  const prodHost = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (prodHost) {
    return `https://${prodHost.replace(/^https?:\/\//i, "").replace(/\/$/, "")}`;
  }
  const previewHost = process.env.VERCEL_URL?.trim();
  if (previewHost) {
    return `https://${previewHost.replace(/^https?:\/\//i, "").replace(/\/$/, "")}`;
  }
  return "";
}

export type EmailDeliveryResult = {
  ok: true;
  provider: "brevo" | "resend" | "smtp" | "dev";
  devPreview: boolean;
};

type OutgoingEmail = {
  to: string;
  recipientName?: string | null;
  subject: string;
  html: string;
  text: string;
  /** Mensagem do EmailProviderError (502) se o provedor recusar. */
  failureMessage: string;
  /** Mensagem do EmailProviderError (503) sem provedor em produção. */
  unavailableMessage: string;
  /** Linha de log no dev sem provedor (nunca com dados sensíveis além do necessário). */
  devLog: string;
};

/** Envia pelo primeiro provedor configurado: Brevo → Resend → SMTP → log (só dev). */
async function deliverEmail(msg: OutgoingEmail): Promise<EmailDeliveryResult> {
  const { subject, html, text } = msg;
  const replyTo = process.env.EMAIL_REPLY_TO?.trim() || undefined;

  const brevoApiKey = process.env.BREVO_API_KEY?.trim();
  if (brevoApiKey) {
    const fromRaw =
      process.env.EMAIL_FROM?.trim() ||
      replyTo ||
      "Glowing <glowingconsult@hotmail.com>";
    const sender = parseEmailSender(fromRaw);
    const publicBaseUrl = resolvePublicEmailBaseUrl();
    const brevoHtml = publicBaseUrl
      ? html
          .replaceAll(
            `cid:${CARD_TOP_CID}`,
            `${publicBaseUrl}/brand/glowing/email-card-top.jpg`,
          )
          .replaceAll(
            `cid:${CARD_BOTTOM_CID}`,
            `${publicBaseUrl}/brand/glowing/email-card-bottom.jpg`,
          )
      : html;

    const recipientName = msg.recipientName?.trim() || undefined;
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": brevoApiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        sender,
        to: [{ email: msg.to, ...(recipientName ? { name: recipientName } : {}) }],
        ...(replyTo ? { replyTo: { email: replyTo } } : {}),
        subject,
        htmlContent: brevoHtml,
        textContent: text,
      }),
    });

    if (!response.ok) {
      throw new EmailProviderError(
        msg.failureMessage,
        502,
      );
    }

    return { ok: true, provider: "brevo", devPreview: false };
  }

  const inlineAssets = loadInlineCardAssets();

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
        to: [msg.to],
        ...(replyTo ? { reply_to: replyTo } : {}),
        subject,
        html,
        text,
        ...(inlineAssets.length > 0
          ? {
              attachments: inlineAssets.map((asset) => ({
                content: asset.base64,
                filename: asset.filename,
                content_id: asset.cid,
              })),
            }
          : {}),
      }),
    });

    if (!response.ok) {
      throw new EmailProviderError(
        msg.failureMessage,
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
        to: msg.to,
        ...(replyTo ? { replyTo } : {}),
        subject,
        html,
        text,
        ...(inlineAssets.length > 0
          ? {
              attachments: inlineAssets.map((asset) => ({
                content: asset.content,
                filename: asset.filename,
                cid: asset.cid,
              })),
            }
          : {}),
      });
    } catch {
      throw new EmailProviderError(
        msg.failureMessage,
        502,
      );
    }

    return { ok: true, provider: "smtp", devPreview: false };
  }

  if (process.env.NODE_ENV !== "production") {
    console.info(msg.devLog);
    return { ok: true, provider: "dev", devPreview: true };
  }

  throw new EmailProviderError(
    msg.unavailableMessage,
    503,
  );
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

  return deliverEmail({
    to: input.to,
    recipientName: input.recipientName,
    subject,
    html,
    text,
    failureMessage: isEn
      ? "We couldn't send the verification email right now. Please try again shortly."
      : "Não foi possível enviar o e-mail de verificação agora. Tente novamente em instantes.",
    unavailableMessage: isEn
      ? "Email delivery is temporarily unavailable."
      : "Envio de e-mail temporariamente indisponível.",
    devLog: `[DEV EMAIL OTP] para=${input.to} locale=${input.locale ?? "pt"} codigo=${input.code} expira=10min`,
  });
}

/**
 * Link da cartela com a aba da consultora aberta. `null` sem URL pública
 * configurada (AUTH_URL / NEXT_PUBLIC_APP_URL / Vercel): sem link, não há aviso.
 */
export function buildAnalysisChatUrl(analysisId: string): string | null {
  const base = resolvePublicEmailBaseUrl();
  if (!base) return null;
  return `${base}/analyses/${encodeURIComponent(analysisId)}#consultora`;
}

/**
 * Aviso de nova resposta da consultora. Por privacidade não leva o texto da
 * mensagem nem dados da consultora (nome, contato): só o convite para abrir a cartela.
 */
export function buildConsultantReplyEmailContent(input: {
  recipientName?: string | null;
  locale?: AppLocale;
  analysisUrl: string;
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
  const subject = isEn
    ? "Your consultant replied — Glowing"
    : "Sua consultora respondeu — Glowing";
  const preheader = isEn
    ? "There is a new message about your palette waiting for you."
    : "Tem uma mensagem nova sobre a sua cartela esperando por você.";
  const eyebrow = isEn ? "YOUR CONSULTATION" : "SEU ATENDIMENTO";
  const bodyCopy = isEn
    ? "Your consultant sent you a new message about your palette. Open it to read and reply in the chat."
    : "Sua consultora enviou uma mensagem nova sobre a sua cartela. Abra para ler e responder pelo chat.";
  const cta = isEn ? "Open my palette" : "Abrir minha cartela";
  const noteCopy = isEn
    ? "For your privacy, the message itself is only shown inside Glowing."
    : "Por privacidade, o conteúdo da mensagem só aparece dentro da Glowing.";
  const footnoteCopy = isEn
    ? "You get this notice because you have an open conversation with your consultant. We send at most one notice every 30 minutes."
    : "Você recebe este aviso porque tem uma conversa aberta com a consultora. Enviamos no máximo um aviso a cada 30 minutos.";
  const footer = isEn
    ? "Glowing · Personal color and 1-on-1 color consultation"
    : "Glowing · Colorimetria pessoal e consultoria individual";

  const safeUrl = escapeHtml(input.analysisUrl);
  const ctaBlock = `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 auto;border-collapse:separate;">
                            <tr>
                              <td align="center" style="border-radius:999px;background-color:#6b2d45;">
                                <a href="${safeUrl}" target="_blank" rel="noopener" style="display:inline-block;padding:12px 26px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:14px;font-weight:600;letter-spacing:0.02em;line-height:1.2;color:#ffffff;text-decoration:none;border-radius:999px;">${escapeHtml(cta)}</a>
                              </td>
                            </tr>
                          </table>`;

  const html = renderBrandCardEmail({
    lang: isEn ? "en-US" : "pt-BR",
    subject,
    preheader,
    eyebrow,
    greeting,
    bodyCopy,
    centerHtml: ctaBlock,
    noteCopy,
    footnoteCopy,
    footer,
  });

  const text = [
    greeting,
    "",
    bodyCopy,
    "",
    `${cta}: ${input.analysisUrl}`,
    "",
    noteCopy,
    footnoteCopy,
    "",
    isEn ? "The Glowing team" : "Equipe Glowing",
  ].join("\n");

  return { subject, html, text };
}

export async function sendConsultantReplyEmail(input: {
  to: string;
  recipientName?: string | null;
  locale?: AppLocale;
  analysisUrl: string;
}): Promise<EmailDeliveryResult> {
  const isEn = input.locale === "en";
  const { subject, html, text } = buildConsultantReplyEmailContent(input);
  return deliverEmail({
    to: input.to,
    recipientName: input.recipientName,
    subject,
    html,
    text,
    failureMessage: isEn
      ? "We couldn't send the consultant reply notice."
      : "Não foi possível enviar o aviso de resposta da consultora.",
    unavailableMessage: isEn
      ? "Email delivery is temporarily unavailable."
      : "Envio de e-mail temporariamente indisponível.",
    devLog: `[DEV EMAIL] aviso de resposta da consultora para=${input.to} link=${input.analysisUrl}`,
  });
}
