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
    const title = "Online Personal Color Analysis | 12-Season Palette Glowing";
    const description =
      "Find your 12-season color palette with natural-light photo check before you pay. One-time payment, Wear × Avoid mirror, 9:16 pocket card & real consultant.";
    return {
      title,
      description,
      icons,
      openGraph: {
        title,
        description,
        type: "website",
        locale: "en_US",
        siteName: "Glowing",
      },
      twitter: {
        card: "summary_large_image",
        title,
        description,
      },
    };
  }
  const title = "Colorimetria Pessoal Online | Cartela 12 Estações Glowing";
  const description =
    "Descubra sua cartela nas 12 estações com foto conferida em luz natural antes de pagar. Espelho Usar × Evitar, cartela 9:16 e 7 dias de chat com consultora humana.";
  return {
    title,
    description,
    icons,
    openGraph: {
      title,
      description,
      type: "website",
      locale: "pt_BR",
      siteName: "Glowing",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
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
