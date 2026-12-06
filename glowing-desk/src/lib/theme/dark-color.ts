/**
 * Conversão de cores do tema claro para o escuro do painel.
 *
 * Inverte a claridade (L) no espaço OKLCH por uma curva decrescente e mantém
 * tom (h) e saturação (C).
 * Como a inversão é monotônica, qualquer par texto/fundo que contrasta no
 * claro continua contrastando no escuro — sem revisar cor por cor.
 */

type Rgb = { r: number; g: number; b: number };

// Curva de claridade (entrada → saída), sempre decrescente para preservar contraste.
// Superfícies claras viram um escuro suave (~0.21) e as bordas ganham separação.
const L_CURVE: Array<[number, number]> = [
  [0, 0.96],
  [0.18, 0.93],
  [0.5, 0.7],
  [0.9, 0.34],
  [0.97, 0.23],
  [1, 0.21],
];

function mapLightness(L: number): number {
  const x = Math.min(1, Math.max(0, L));
  for (let i = 1; i < L_CURVE.length; i += 1) {
    const [x1, y1] = L_CURVE[i]!;
    const [x0, y0] = L_CURVE[i - 1]!;
    if (x <= x1) return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
  }
  return L_CURVE[L_CURVE.length - 1]![1];
}

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function linearToSrgb(c: number): number {
  return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
}

function rgbToOklab({ r, g, b }: Rgb) {
  const lr = srgbToLinear(r / 255);
  const lg = srgbToLinear(g / 255);
  const lb = srgbToLinear(b / 255);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

function oklabToLinearRgb(L: number, a: number, b: number) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return {
    r: 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    g: -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    b: -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  };
}

function inGamut(c: { r: number; g: number; b: number }): boolean {
  const e = 1e-4;
  return [c.r, c.g, c.b].every((v) => v >= -e && v <= 1 + e);
}

/** Converte OKLCH para sRGB, reduzindo a saturação até caber na tela. */
function oklchToRgb(L: number, C: number, h: number): Rgb {
  let chroma = C;
  for (let i = 0; i < 40; i += 1) {
    const lin = oklabToLinearRgb(L, chroma * Math.cos(h), chroma * Math.sin(h));
    if (inGamut(lin) || chroma < 1e-4) {
      const to8 = (v: number) =>
        Math.round(Math.min(1, Math.max(0, linearToSrgb(Math.min(1, Math.max(0, v))))) * 255);
      return { r: to8(lin.r), g: to8(lin.g), b: to8(lin.b) };
    }
    chroma *= 0.9;
  }
  return { r: 0, g: 0, b: 0 };
}

export function parseHex(hex: string): Rgb | null {
  const m = hex.trim().replace(/^#/, "");
  if (!/^([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(m)) return null;
  const full = m.length <= 4 ? m.split("").map((c) => c + c).join("") : m;
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}

function toHex({ r, g, b }: Rgb): string {
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

/** Versão escura de uma cor sólida. */
export function darkRgb(rgb: Rgb): Rgb {
  const lab = rgbToOklab(rgb);
  const C = Math.hypot(lab.a, lab.b);
  const h = Math.atan2(lab.b, lab.a);
  const L = mapLightness(lab.L);
  return oklchToRgb(L, C, h);
}

export function darkHex(hex: string): string {
  const rgb = parseHex(hex);
  if (!rgb) return hex;
  // Preserva o canal alfa de #rrggbbaa / #rgba.
  const raw = hex.trim().replace(/^#/, "");
  const alpha = raw.length === 8 ? raw.slice(6) : raw.length === 4 ? raw[3]! + raw[3]! : "";
  return toHex(darkRgb(rgb)) + alpha;
}

/** Luminância relativa (WCAG). */
export function relativeLuminance({ r, g, b }: Rgb): number {
  const ch = (v: number) => srgbToLinear(v / 255);
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}

export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(parseHex(a)!);
  const lb = relativeLuminance(parseHex(b)!);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Converte todas as cores de um valor CSS (hex, rgb, rgba).
 * Véus escuros fortes (ex.: fundo de diálogo, alfa ≥ 0.4) continuam escuros;
 * tons escuros leves (hover) viram tons claros leves.
 */
export function darkenCssValue(value: string): string {
  let out = value.replace(/#[0-9a-fA-F]{3,8}\b/g, (hex) => darkHex(hex));
  out = out.replace(
    /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)/g,
    (whole, r, g, b, a) => {
      const rgb = { r: Number(r), g: Number(g), b: Number(b) };
      const alpha = a === undefined ? 1 : Number(a);
      const isDarkScrim = relativeLuminance(rgb) < 0.05 && alpha >= 0.4;
      if (isDarkScrim) return whole;
      const d = darkRgb(rgb);
      return a === undefined
        ? `rgb(${d.r}, ${d.g}, ${d.b})`
        : `rgba(${d.r}, ${d.g}, ${d.b}, ${a})`;
    },
  );
  return out;
}
