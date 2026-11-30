"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Download, ExternalLink, Printer, Share2, X } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import {
  pocketCardFileName,
  renderPocketCardSvg,
  type PocketCardData,
  type PocketCardEdition,
} from "@/lib/color/pocket-card";

type Props = {
  open: boolean;
  onClose: () => void;
  data: PocketCardData;
};

function resolveComputedFontFamily(cssVar: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  const raw = window
    .getComputedStyle(document.body)
    .getPropertyValue(cssVar)
    .trim();
  return raw ? `${raw}, ${fallback}` : fallback;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  half: number,
) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - half);
  ctx.lineTo(cx + half, cy);
  ctx.lineTo(cx, cy + half);
  ctx.lineTo(cx - half, cy);
  ctx.closePath();
  ctx.fill();
}

function drawLetterSpacedRight(
  ctx: CanvasRenderingContext2D,
  text: string,
  rightX: number,
  y: number,
  tracking: number,
) {
  const chars = [...text];
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const totalWidth =
    widths.reduce((sum, w) => sum + w, 0) +
    Math.max(0, chars.length - 1) * tracking;
  let x = rightX - totalWidth;
  chars.forEach((ch, idx) => {
    ctx.fillText(ch, x, y);
    x += widths[idx]! + tracking;
  });
}

/**
 * Renderiza o gabarito 1080×1920 diretamente em Canvas 2D opaco sRGB,
 * usando as fontes Fraunces e DM Sans reais carregadas pelo documento.
 */
function renderPocketCardToCanvas(
  canvas: HTMLCanvasElement,
  data: PocketCardData,
  edition: PocketCardEdition,
) {
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext("2d", { alpha: false, colorSpace: "srgb" });
  if (!ctx) {
    throw new Error("Canvas 2D indisponível");
  }

  const displayFont = resolveComputedFontFamily(
    "--font-display",
    "Fraunces, Georgia, serif",
  );
  const sansFont = resolveComputedFontFamily(
    "--font-sans",
    '"DM Sans", system-ui, sans-serif',
  );

  const isClean = edition === "limpa";
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";

  // Fundo opaco
  if (isClean) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 1080, 1920);
  } else {
    const grad = ctx.createLinearGradient(0, 0, 1080, 1920);
    grad.addColorStop(0, "#f5e9dd");
    grad.addColorStop(0.38, "#faf7f0");
    grad.addColorStop(0.78, "#faf7f0");
    grad.addColorStop(1, "#ede6d8");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1920);

    // Fibras sutis de papel
    ctx.save();
    for (let py = 0; py < 1920; py += 57) {
      for (let px = 0; px < 1080; px += 56) {
        ctx.strokeStyle = "rgba(106, 90, 74, 0.14)";
        ctx.lineWidth = 1;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(px + 4, py + 6);
        ctx.lineTo(px + 9, py + 7);
        ctx.moveTo(px + 34, py + 22);
        ctx.lineTo(px + 37, py + 21);
        ctx.moveTo(px + 13, py + 37);
        ctx.lineTo(px + 16, py + 38);
        ctx.moveTo(px + 36, py + 49);
        ctx.lineTo(px + 42, py + 48);
        ctx.stroke();

        ctx.strokeStyle = "rgba(255, 253, 249, 0.55)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(px + 17, py + 16);
        ctx.lineTo(px + 23, py + 16);
        ctx.moveTo(px + 2, py + 50);
        ctx.lineTo(px + 9, py + 51);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Molduras editoriais
    ctx.save();
    ctx.strokeStyle = "rgba(205, 189, 169, 0.60)";
    ctx.lineWidth = 1.2;
    drawRoundedRect(ctx, 38, 38, 1004, 1844, 10);
    ctx.stroke();
    ctx.strokeStyle = "rgba(205, 189, 169, 0.28)";
    drawRoundedRect(ctx, 50, 50, 980, 1820, 7);
    ctx.stroke();
    ctx.restore();
  }

  // Assinatura
  ctx.fillStyle = "#1a1208";
  ctx.font = `400 42px ${displayFont}`;
  ctx.fillText("Glowing", 90, 294);

  ctx.fillStyle = "#9e4f2c";
  ctx.font = `500 24px ${sansFont}`;
  drawLetterSpacedRight(ctx, "CARTELA DE BOLSO", 990, 294, 3);

  // Ornamento botânico Stories (cede lugar em títulos muito longos)
  if (!isClean && data.titleFontSize >= 96 && typeof Path2D !== "undefined") {
    ctx.save();
    ctx.strokeStyle = "rgba(184, 96, 58, 0.59)";
    ctx.lineWidth = 1.7;
    ctx.stroke(
      new Path2D(
        "M726 394q106 4 202-38m-93 29q24-37 63-40-14 26-63 40Zm-52 8q22 25 70 14-29-17-70-14Zm99-18q32 11 69-9-39-2-69 9Z",
      ),
    );
    ctx.stroke(new Path2D("M932 353q15-9 33-9m-23 21q11 2 25-1"));
    ctx.restore();
  }

  // Estação (1 ou 2 linhas, segunda em itálico, ajustando tamanho real se exceder 900 px)
  let fontSize = data.titleFontSize;
  const maxTitleWidth = 900;
  while (fontSize > 72) {
    let fits = true;
    data.titleLines.forEach((line, idx) => {
      ctx.font = `${idx === 1 ? "italic " : ""}400 ${fontSize}px ${displayFont}`;
      if (ctx.measureText(line).width > maxTitleWidth) {
        fits = false;
      }
    });
    if (fits) break;
    fontSize -= 4;
  }

  ctx.fillStyle = "#1a1208";
  if (data.titleLines.length === 1) {
    ctx.font = `400 ${fontSize}px ${displayFont}`;
    ctx.fillText(data.titleLines[0], 90, 528);
  } else {
    ctx.font = `400 ${fontSize}px ${displayFont}`;
    ctx.fillText(data.titleLines[0], 90, 417);
    ctx.font = `italic 400 ${fontSize}px ${displayFont}`;
    ctx.fillText(data.titleLines[1], 90, 528);
  }

  // Subtom e contraste
  const drawAxisLine = (
    line: { bold: string; rest: string } | null,
    y: number,
  ) => {
    if (!line) return;
    ctx.font = `500 32px ${sansFont}`;
    ctx.fillStyle = "#1a1208";
    ctx.fillText(line.bold, 90, y);
    if (line.rest) {
      const boldW = ctx.measureText(`${line.bold} `).width;
      ctx.font = `400 32px ${sansFont}`;
      ctx.fillStyle = "#6a5a4a";
      ctx.fillText(line.rest, 90 + boldW, y);
    }
  };
  drawAxisLine(data.undertoneLine, 582);
  drawAxisLine(data.contrastLine, 622);

  // Filetes horizontais
  const hasMakeup = data.makeupItems.length > 0;
  const hasMetals = data.metalItems.length > 0;
  const hasBothColumns = hasMakeup && hasMetals;
  ctx.strokeStyle = "#cdbda9";
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(90, 316);
  ctx.lineTo(990, 316);
  ctx.moveTo(90, 657);
  ctx.lineTo(990, 657);
  if (hasMakeup || hasMetals) {
    ctx.moveTo(90, 1080);
    ctx.lineTo(990, 1080);
    if (hasBothColumns) {
      ctx.moveTo(573, 1115);
      ctx.lineTo(573, 1318);
    }
  }
  ctx.stroke();

  // Cores-chave
  ctx.fillStyle = "#1a1208";
  ctx.font = `400 46px ${displayFont}`;
  ctx.fillText("Cores-chave", 90, 708);

  for (const s of data.swatches) {
    drawRoundedRect(ctx, s.x, s.y, s.width, s.height, 9);
    ctx.fillStyle = s.hex;
    ctx.fill();
    ctx.strokeStyle = s.isLight
      ? "rgba(26, 18, 8, 0.22)"
      : "rgba(26, 18, 8, 0.14)";
    ctx.lineWidth = s.isLight ? 1.2 : 1;
    ctx.stroke();

    ctx.fillStyle = "#1a1208";
    ctx.font = `400 30px ${sansFont}`;
    s.labelLines.forEach((line, idx) => {
      ctx.fillText(line, s.labelX, s.labelY + idx * 36);
    });
  }

  // Maquiagem e metais
  const dotBases = [1196, 1247, 1298];
  const drawDotList = (
    title: string,
    items: PocketCardData["makeupItems"],
    startX: number,
  ) => {
    ctx.fillStyle = "#1a1208";
    ctx.font = `400 42px ${displayFont}`;
    ctx.fillText(title, startX, 1142);

    items.forEach((item, idx) => {
      const baseY = dotBases[idx];
      if (!baseY) return;
      ctx.beginPath();
      ctx.arc(startX + 15, baseY - 10, 15, 0, Math.PI * 2);
      ctx.fillStyle = item.hex;
      ctx.fill();
      ctx.strokeStyle = item.isLight
        ? "rgba(26, 18, 8, 0.24)"
        : "rgba(26, 18, 8, 0.18)";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = "#1a1208";
      ctx.font = `400 30px ${sansFont}`;
      ctx.fillText(item.label, startX + 46, baseY);
    });
  };

  if (hasMakeup) {
    drawDotList("Maquiagem", data.makeupItems.slice(0, 3), 90);
  }
  if (hasMetals) {
    drawDotList("Metais", data.metalItems.slice(0, 2), hasBothColumns ? 621 : 90);
  }

  // Guia rápido
  drawRoundedRect(ctx, 90, data.guideY, 900, 214, 14);
  ctx.fillStyle = isClean ? "#ffffff" : "#f2e8dc";
  ctx.fill();
  ctx.strokeStyle = "#d3c3b0";
  ctx.lineWidth = 1.25;
  ctx.stroke();

  const guideTitleY = data.guideY + 56;
  const tip1Y = data.guideY + 112;
  const tip2Y = data.guideY + 164;

  ctx.fillStyle = "#1a1208";
  ctx.font = `400 42px ${displayFont}`;
  ctx.fillText("Guia rápido", 120, guideTitleY);

  ctx.fillStyle = "#9e4f2c";
  drawDiamond(ctx, 124, tip1Y - 7, 5);
  drawDiamond(ctx, 124, tip2Y - 7, 5);

  ctx.fillStyle = "#1a1208";
  ctx.font = `400 30px ${sansFont}`;
  ctx.fillText(data.guideTips[0], 147, tip1Y, 813);
  ctx.fillText(data.guideTips[1], 147, tip2Y, 813);
}

const subscribeNoop = () => () => {};

function getCanNativeSharePng(): boolean {
  if (
    typeof navigator === "undefined" ||
    typeof navigator.share !== "function" ||
    typeof navigator.canShare !== "function"
  ) {
    return false;
  }
  try {
    const probe = new File([new Uint8Array(1)], "probe.png", {
      type: "image/png",
    });
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

export function PocketCardModal({ open, onClose, data }: Props) {
  const { isEn } = useI18n();
  const [edition, setEdition] = useState<PocketCardEdition>("stories");
  const [exporting, setExporting] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [pngUrl, setPngUrl] = useState<string | null>(null);
  const canNativeShare = useSyncExternalStore(
    subscribeNoop,
    getCanNativeSharePng,
    () => false,
  );
  const titleRef = useRef<HTMLHeadingElement | null>(null);

  const previewSvg = useMemo(
    () => renderPocketCardSvg(data, edition),
    [data, edition],
  );
  const cleanSvg = useMemo(() => renderPocketCardSvg(data, "limpa"), [data]);

  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      titleRef.current?.focus();
    });
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    return () => {
      if (pngUrl) {
        URL.revokeObjectURL(pngUrl);
      }
    };
  }, [pngUrl]);

  useEffect(() => {
    const cleanupPrint = () => {
      document.documentElement.removeAttribute("data-pocket-print");
    };
    window.addEventListener("afterprint", cleanupPrint);
    return () => {
      window.removeEventListener("afterprint", cleanupPrint);
      cleanupPrint();
    };
  }, []);

  if (!open) return null;

  function switchEdition(next: PocketCardEdition) {
    setEdition(next);
    if (pngUrl) {
      URL.revokeObjectURL(pngUrl);
      setPngUrl(null);
    }
    setStatusMessage("");
  }

  async function buildPngBlob(): Promise<Blob> {
    if (document.fonts?.ready) {
      await document.fonts.ready;
    }
    const canvas = document.createElement("canvas");
    renderPocketCardToCanvas(canvas, data, edition);

    return new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Falha ao gerar PNG"))),
        "image/png",
      );
    });
  }

  async function handleExportPng() {
    setExporting(true);
    if (pngUrl) {
      URL.revokeObjectURL(pngUrl);
      setPngUrl(null);
    }
    setStatusMessage(isEn ? "Preparing PNG…" : "Preparando PNG…");

    try {
      const blob = await buildPngBlob();
      const url = URL.createObjectURL(blob);
      setPngUrl(url);

      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = pocketCardFileName(data.seasonName, edition);
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();

      setStatusMessage(isEn ? "File ready to save." : "Arquivo pronto para salvar.");
    } catch {
      setStatusMessage(isEn ? "Could not prepare the image. Please try again." : "Não foi possível preparar a imagem. Tente de novo.");
    } finally {
      setExporting(false);
    }
  }

  async function handleSharePng() {
    setExporting(true);
    setStatusMessage(isEn ? "Preparing image to share…" : "Preparando imagem para compartilhar…");
    try {
      const blob = await buildPngBlob();
      const fileName = pocketCardFileName(data.seasonName, edition);
      const file = new File([blob], fileName, { type: "image/png" });
      await navigator.share({
        title: isEn
          ? `Pocket palette · ${data.seasonName}`
          : `Cartela de bolso · ${data.seasonName}`,
        files: [file],
      });
      setStatusMessage(isEn ? "Shared." : "Compartilhada.");
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        setStatusMessage("");
      } else {
        setStatusMessage(
          isEn
            ? "Could not share directly. Try Download PNG instead."
            : "Não foi possível compartilhar direto. Use Baixar PNG.",
        );
      }
    } finally {
      setExporting(false);
    }
  }

  function handlePrintClean() {
    document.documentElement.setAttribute("data-pocket-print", "true");
    window.setTimeout(() => {
      window.print();
    }, 40);
  }

  return (
    <>
      <div
        className="p2-modal-backdrop"
        role="presentation"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          className="p2-modal p2-modal--pocket"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pocket-modal-title"
        >
          <header className="p2-modal__head">
            <div>
              <h2
                id="pocket-modal-title"
                ref={titleRef}
                tabIndex={-1}
                className="p2-modal__title font-display"
              >
                {isEn ? "Pocket palette" : "Cartela de bolso"}
              </h2>
              <p className="p2-modal__sub">
                {data.seasonName} · {isEn ? "9:16 vertical format to carry with you" : "formato vertical 9:16 para levar com você"}
              </p>
            </div>
            <button
              type="button"
              className="p2-modal__close"
              onClick={onClose}
              aria-label={isEn ? "Close pocket palette" : "Fechar cartela de bolso"}
            >
              <X size={18} aria-hidden />
              <span>{isEn ? "Close" : "Fechar"}</span>
            </button>
          </header>

          <div className="p2-pocket__toolbar">
            <div
              className="p2-pocket__editions"
              role="group"
              aria-label={isEn ? "Card format" : "Formato da cartela"}
            >
              <button
                type="button"
                className={`p2-pocket__edition-btn${edition === "stories" ? " p2-pocket__edition-btn--on" : ""}`}
                aria-pressed={edition === "stories"}
                disabled={exporting}
                onClick={() => switchEdition("stories")}
              >
                Stories
              </button>
              <button
                type="button"
                className={`p2-pocket__edition-btn${edition === "limpa" ? " p2-pocket__edition-btn--on" : ""}`}
                aria-pressed={edition === "limpa"}
                disabled={exporting}
                onClick={() => switchEdition("limpa")}
              >
                {isEn ? "Clean print" : "Versão limpa"}
              </button>
            </div>

            <div className="p2-pocket__actions">
              <button
                type="button"
                className="p2-btn p2-btn--primary"
                disabled={exporting}
                onClick={() => void handleExportPng()}
              >
                <Download size={16} aria-hidden />
                <span>{isEn ? "Download PNG" : "Baixar PNG"}</span>
              </button>
              {canNativeShare ? (
                <button
                  type="button"
                  className="p2-btn p2-btn--secondary"
                  disabled={exporting}
                  onClick={() => void handleSharePng()}
                >
                  <Share2 size={16} aria-hidden />
                  <span>{isEn ? "Share" : "Compartilhar"}</span>
                </button>
              ) : null}
              <button
                type="button"
                className="p2-btn p2-btn--secondary"
                disabled={exporting}
                onClick={handlePrintClean}
              >
                <Printer size={16} aria-hidden />
                <span>{isEn ? "Print clean version" : "Imprimir versão limpa"}</span>
              </button>
            </div>
          </div>

          {(statusMessage || pngUrl) && (
            <div className="p2-pocket__feedback">
              <p role="status" className="p2-pocket__status">
                {statusMessage}
              </p>
              {pngUrl ? (
                <a
                  href={pngUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p2-pocket__open-link"
                >
                  <ExternalLink size={14} aria-hidden />
                  <span>{isEn ? "Open PNG" : "Abrir PNG"}</span>
                </a>
              ) : null}
            </div>
          )}

          <figure className="p2-pocket__preview">
            <div
              className="p2-pocket__svg-wrap"
              dangerouslySetInnerHTML={{ __html: previewSvg }}
            />
          </figure>
        </div>
      </div>

      {/* Folha A4 dedicada para impressão — sempre usa a Versão limpa */}
      <div className="p2-pocket-print-sheet" aria-hidden="true">
        <div
          className="p2-pocket-print-sheet__art"
          dangerouslySetInnerHTML={{ __html: cleanSvg }}
        />
      </div>
    </>
  );
}
