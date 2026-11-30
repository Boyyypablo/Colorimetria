import { Libre_Baskerville, Playfair_Display_SC } from "next/font/google";

export const v3DisplayFont = Playfair_Display_SC({
  subsets: ["latin"],
  weight: "400",
  style: "normal",
  display: "swap",
  variable: "--font-v3-display",
});

export const v3EditorialFont = Libre_Baskerville({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  display: "swap",
  variable: "--font-v3-editorial",
});

export const v3FontVariables = `${v3DisplayFont.variable} ${v3EditorialFont.variable}`;
