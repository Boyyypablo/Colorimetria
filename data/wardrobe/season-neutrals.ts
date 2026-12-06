/**
 * Neutros de guarda-roupa por estação (claro · médio · profundo).
 *
 * As cartelas têm 5–8 cores de destaque e quase nenhum neutro; os looks
 * montados precisam de uma "base" (calça, saia, blazer, sapato) que respeite
 * a temperatura e a suavidade da estação. Nenhum destes tons pode cair perto
 * das cores "Evitar" da estação (garantido em outfits.test.ts).
 */
export type SeasonNeutral = { hex: string; label: string };

export const SEASON_NEUTRALS: Record<string, readonly SeasonNeutral[]> = {
  bright_spring: [
    { hex: "#FFF4E0", label: "Marfim" },
    { hex: "#C68E5A", label: "Caramelo" },
    { hex: "#5C3A21", label: "Chocolate quente" },
  ],
  true_spring: [
    { hex: "#F6EBD3", label: "Creme" },
    { hex: "#C19A6B", label: "Camelo" },
    { hex: "#6F4E37", label: "Marrom café" },
  ],
  light_spring: [
    { hex: "#FFF8EC", label: "Marfim" },
    { hex: "#E6D2B5", label: "Bege areia" },
    { hex: "#A89379", label: "Caqui claro" },
  ],
  light_summer: [
    { hex: "#F6F7FA", label: "Branco suave" },
    { hex: "#C9CCD3", label: "Cinza pérola" },
    { hex: "#6E7380", label: "Cinza ardósia" },
  ],
  true_summer: [
    { hex: "#F1F3F6", label: "Off-white frio" },
    { hex: "#9AA1AB", label: "Cinza médio" },
    { hex: "#2F3E5C", label: "Marinho suave" },
  ],
  soft_summer: [
    { hex: "#E4E2E0", label: "Cinza nuvem" },
    { hex: "#A99A93", label: "Taupe rosado" },
    { hex: "#4F5359", label: "Grafite suave" },
  ],
  soft_autumn: [
    { hex: "#F2E6D3", label: "Creme" },
    { hex: "#A39484", label: "Cogumelo" },
    { hex: "#5E4B3C", label: "Chocolate suave" },
  ],
  true_autumn: [
    { hex: "#F3E5C8", label: "Creme" },
    { hex: "#B5895A", label: "Camelo" },
    { hex: "#4E3524", label: "Marrom chocolate" },
  ],
  deep_autumn: [
    { hex: "#EDE0C8", label: "Creme envelhecido" },
    { hex: "#9A7350", label: "Camelo escuro" },
    { hex: "#3B2A1E", label: "Café" },
  ],
  bright_winter: [
    { hex: "#F4F7FB", label: "Branco gelo" },
    { hex: "#3A3D44", label: "Cinza carvão" },
    { hex: "#14213D", label: "Azul-marinho" },
  ],
  true_winter: [
    { hex: "#F8F9FA", label: "Branco gelo" },
    { hex: "#8E959F", label: "Cinza frio" },
    { hex: "#222831", label: "Carvão" },
  ],
  deep_winter: [
    { hex: "#F2F4F7", label: "Branco gelo" },
    { hex: "#5A5F6B", label: "Cinza chumbo" },
    { hex: "#0B0B0F", label: "Preto" },
  ],
};
