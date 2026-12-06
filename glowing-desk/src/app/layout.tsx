import type { Metadata } from "next";
import { DM_Sans, Fraunces } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import "./theme-dark.css";

// Mesmas famílias do app da cliente (identidade única da marca).
const display = Fraunces({
  subsets: ["latin"],
  variable: "--font-desk-display",
  weight: ["400", "600"],
  display: "swap",
});

const sans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-desk-sans",
  weight: ["400", "500", "600"],
  display: "swap",
});

const THEME_BOOT_SCRIPT = `(function(){try{var t=localStorage.getItem("glowing:desk-theme");if(t!=="dark"&&t!=="light"){t=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}document.documentElement.dataset.theme=t}catch(e){document.documentElement.dataset.theme="light"}})();`;

export const metadata: Metadata = {
  title: process.env.NEXT_PUBLIC_APP_NAME || "Glowing · Painel da Consultora",
  description: "Ambiente restrito da equipe de colorimetria Glowing.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="pt-BR"
      className={`${display.variable} ${sans.variable}`}
      suppressHydrationWarning
    >
      <body>
        {/* Aplica o tema salvo (ou o do sistema) antes da primeira pintura. */}
        <Script id="desk-theme" strategy="beforeInteractive">
          {THEME_BOOT_SCRIPT}
        </Script>
        {children}
      </body>
    </html>
  );
}
