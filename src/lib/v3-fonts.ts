import { Bodoni_Moda, Source_Sans_3 } from "next/font/google";

/** Display / editorial — kit Luz Specular (Bodoni Moda). */
export const v3DisplayFont = Bodoni_Moda({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  style: ["normal", "italic"],
  display: "swap",
  variable: "--font-v3-display",
});

/** UI / body — kit Luz Specular (Source Sans 3, tnum). */
export const v3SansFont = Source_Sans_3({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  display: "swap",
  variable: "--font-v3-sans",
});

/** Mantém o nome antigo para imports existentes; editorial = mesma família display em itálico via CSS. */
export const v3EditorialFont = v3DisplayFont;

export const v3FontVariables = `${v3DisplayFont.variable} ${v3SansFont.variable}`;
