/**
 * Gera os recortes Retina (top + bottom) do cartão de verificação de e-mail
 * a partir de `public/brand/glowing/email-card-source.png`, aplicando a marca
 * Glowing na faixa superior e suavizando as bordas de junção para emendar de
 * forma invisível com o miolo HTML copiável.
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = process.cwd();
const BRAND_DIR = path.join(ROOT, "public", "brand", "glowing");
const SRC_PATH = path.join(BRAND_DIR, "email-card-source.png");
const LOGO_PATH = path.join(BRAND_DIR, "logo-one-color-light.svg");
const TOP_OUT = path.join(BRAND_DIR, "email-card-top.jpg");
const BOT_OUT = path.join(BRAND_DIR, "email-card-bottom.jpg");

// Cores exatas amostradas para emenda invisível com o miolo HTML
const OUTER_PAPER: [number, number, number] = [0xf0, 0xe7, 0xe5]; // #f0e7e5
const INNER_CREAM: [number, number, number] = [0xf7, 0xf1, 0xeb]; // #f7f1eb

function blendTargetForX(x: number): [number, number, number] | null {
  // Mantém as 8 linhas verticais (4 bordô + 4 champanhe/bronze) 100% nítidas
  if (
    (x >= 43 && x <= 48) ||
    (x >= 54 && x <= 56) ||
    (x >= 155 && x <= 159) ||
    (x >= 167 && x <= 170) ||
    (x >= 910 && x <= 913) ||
    (x >= 920 && x <= 925) ||
    (x >= 1023 && x <= 1026) ||
    (x >= 1032 && x <= 1036)
  ) {
    return null;
  }
  if (x >= 160 && x <= 919) return INNER_CREAM;
  return OUTER_PAPER;
}

async function main() {
  const { data, info } = await sharp(SRC_PATH)
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  const ch = info.channels;

  // 1. Recorte superior (0..448) — termina logo após a fita de seda sair pela borda direita
  const topH = 448;
  const topBuf = Buffer.from(data.subarray(0, topH * w * ch));

  for (let x = 0; x < w; x++) {
    const target = blendTargetForX(x);
    if (!target) continue;
    // Na extremidade direita onde a fita sai (y ~ 444), suaviza apenas os últimos 6px
    const feather = x >= 940 ? 6 : 44;
    for (let y = topH - feather; y < topH; y++) {
      const t = Math.pow((y - (topH - feather)) / (feather - 1), 1.35);
      const i = (y * w + x) * ch;
      topBuf[i] = Math.round(topBuf[i]! * (1 - t) + target[0] * t);
      topBuf[i + 1] = Math.round(topBuf[i + 1]! * (1 - t) + target[1] * t);
      topBuf[i + 2] = Math.round(topBuf[i + 2]! * (1 - t) + target[2] * t);
    }
  }

  const logoSvgRaw = fs
    .readFileSync(LOGO_PATH, "utf8")
    .replace('viewBox="-94.467 -132 690.734 372"', 'viewBox="-4 -36 508 182"')
    .replace('fill="#f5f2f3"', 'fill="#f4e7db"');

  const logoPng = await sharp(Buffer.from(logoSvgRaw))
    .resize({ width: 225 })
    .png()
    .toBuffer();
  const logoMeta = await sharp(logoPng).metadata();
  const logoW = logoMeta.width ?? 225;
  const logoH = logoMeta.height ?? 80;
  const logoLeft = Math.round((w - logoW) / 2) - 10;
  const logoTop = Math.round(128 - logoH / 2) + 2;

  await sharp(topBuf, { raw: { width: w, height: topH, channels: ch } })
    .composite([{ input: logoPng, left: logoLeft, top: logoTop }])
    .resize({ width: 1120 })
    .jpeg({ quality: 88, progressive: true, mozjpeg: true })
    .toFile(TOP_OUT);

  // 2. Recorte inferior (840..1350) — inicia logo acima das amostras de tecido sem cortar nada
  const botY = 840;
  const botH = h - botY;
  const botBuf = Buffer.from(data.subarray(botY * w * ch, h * w * ch));

  for (let x = 0; x < w; x++) {
    const target = blendTargetForX(x);
    if (!target) continue;
    // Na ponta esquerda onde a amostra ameixa começa (y ~ 845), preserva 100% do tecido
    const feather = x <= 80 ? 5 : 36;
    for (let y = 0; y < feather; y++) {
      const t = Math.pow(1 - y / (feather - 1), 1.35);
      const i = (y * w + x) * ch;
      botBuf[i] = Math.round(botBuf[i]! * (1 - t) + target[0] * t);
      botBuf[i + 1] = Math.round(botBuf[i + 1]! * (1 - t) + target[1] * t);
      botBuf[i + 2] = Math.round(botBuf[i + 2]! * (1 - t) + target[2] * t);
    }
  }

  await sharp(botBuf, { raw: { width: w, height: botH, channels: ch } })
    .resize({ width: 1120 })
    .jpeg({ quality: 88, progressive: true, mozjpeg: true })
    .toFile(BOT_OUT);

  console.log(
    "Slices generated:",
    {
      topBytes: fs.statSync(TOP_OUT).size,
      bottomBytes: fs.statSync(BOT_OUT).size,
    },
  );
}

void main();
