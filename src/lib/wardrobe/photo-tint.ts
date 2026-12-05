import { hexToRgb } from "@/lib/color/cielab";
import type { GarmentKind } from "../../../data/wardrobe/garments";

/** Cor média neutra do tecido em `public/wardrobe/{kind}.png` (luma sRGB). */
export const WARDROBE_PHOTO_NATIVE: Record<
  GarmentKind,
  { hex: string; luma: number }
> = {
  blusa: { hex: "#cbcbcb", luma: 203 },
  casaco: { hex: "#b3b3b3", luma: 179 },
  camisa: { hex: "#cdcdcd", luma: 205 },
  vestido: { hex: "#c3c3c3", luma: 195 },
};

const NEAR_WHITE_LUMA = 230;

export type PhotoTintPlan = {
  apply: boolean;
  multiplyOpacity: number;
};

export function hexLuma(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Overlay CSS mascarado na silhueta da peça: `color` para o matiz e `multiply` para profundidade fiel. */
export function photoTintPlan(
  targetHex: string,
  photoLuma: number,
): PhotoTintPlan {
  const targetLuma = hexLuma(targetHex);
  if (targetLuma >= NEAR_WHITE_LUMA) {
    return { apply: false, multiplyOpacity: 0 };
  }
  const gap = Math.max(0, photoLuma - targetLuma);
  return {
    apply: true,
    multiplyOpacity: Math.min(0.78, Math.max(0, gap / 190)),
  };
}

export function photoTintForKind(kind: GarmentKind, hex: string): PhotoTintPlan {
  return photoTintPlan(hex, WARDROBE_PHOTO_NATIVE[kind].luma);
}
