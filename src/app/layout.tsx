import type { Metadata } from "next";
import { Fraunces, DM_Sans, Merienda } from "next/font/google";
import { Providers } from "@/components/Providers";
import { getServerMarket } from "@/lib/i18n/server";
import "./globals.css";
import "./v3-luxury.css";

const display = Fraunces({
  subsets: ["latin"],
  variable: "--font-display",
  style: ["normal", "italic"],
  weight: ["400", "600", "700"],
});

const sans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  weight: ["400", "500"],
});

/** Script gentil (Merienda) — dashboard / leituras. */
const script = Merienda({
  subsets: ["latin"],
  variable: "--font-script",
  weight: ["400", "700"],
});

export async function generateMetadata(): Promise<Metadata> {
  const market = await getServerMarket();
  const icons = {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/brand/glowing/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icon.png", type: "image/png" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  };

  if (market.locale === "en") {
    return {
      title: "Glowing — Personal Color & Image Consultation",
      description:
        "Personal color and image consultation: discover your 12-season palette, practical wardrobe and makeup direction, and optional 3-day 1-on-1 chat with a specialist.",
      icons,
    };
  }
  return {
    title: "Glowing — Colorimetria & Estética",
    description:
      "Consultoria em colorimetria e imagem: descubra sua cartela nas 12 estações, recomendações práticas de guarda-roupa e maquiagem e chat opcional de 3 dias com consultora.",
    icons,
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const market = await getServerMarket();

  return (
    <html lang={market.bcp47} suppressHydrationWarning>
      <body
        className={`${display.variable} ${sans.variable} ${script.variable} antialiased`}
        suppressHydrationWarning
      >
        <Providers initialMarket={market}>{children}</Providers>
      </body>
    </html>
  );
}
