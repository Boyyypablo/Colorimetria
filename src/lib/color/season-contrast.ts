export type ContrastBand = "low" | "medium" | "high";

/** Faixas de contraste coerentes com cada uma das 12 estações (1º item = padrão). */
export const SEASON_CONTRAST_BANDS: Record<string, readonly ContrastBand[]> = {
  bright_spring: ["high", "medium"],
  true_spring: ["medium", "high"],
  light_spring: ["low", "medium"],
  light_summer: ["low", "medium"],
  true_summer: ["medium", "low"],
  soft_summer: ["low", "medium"],
  soft_autumn: ["low", "medium"],
  true_autumn: ["medium", "low"],
  deep_autumn: ["medium", "high"],
  bright_winter: ["high"],
  true_winter: ["high", "medium"],
  deep_winter: ["high", "medium"],
};
