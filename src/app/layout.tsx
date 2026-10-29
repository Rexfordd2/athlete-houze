import type { Metadata } from "next";
import localFont from "next/font/local";
import { AppClerkProvider } from "@/components/auth/AppClerkProvider";
import "./globals.css";

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://athletehouze.com";

// Unmodified Google Fonts latin subsets (Inter v20, Orbitron v35, Rajdhani v17,
// Cormorant Garamond v21) bundled so builds never fetch fonts over the network.
// Each family's OFL.txt must stay beside its files.
const inter = localFont({
  variable: "--font-inter",
  src: [{ path: "./fonts/inter/inter-latin-wght-normal.woff2", weight: "100 900", style: "normal" }],
  display: "swap",
});

const orbitron = localFont({
  variable: "--font-orbitron",
  src: [
    { path: "./fonts/orbitron/orbitron-latin-wght-normal.woff2", weight: "400 700", style: "normal" },
  ],
  display: "swap",
});

const rajdhani = localFont({
  variable: "--font-rajdhani",
  src: [
    { path: "./fonts/rajdhani/rajdhani-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/rajdhani/rajdhani-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "./fonts/rajdhani/rajdhani-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "./fonts/rajdhani/rajdhani-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  display: "swap",
});

const cormorant = localFont({
  variable: "--font-cormorant",
  src: [
    {
      path: "./fonts/cormorant-garamond/cormorant-garamond-latin-wght-normal.woff2",
      weight: "400 600",
      style: "normal",
    },
    {
      path: "./fonts/cormorant-garamond/cormorant-garamond-latin-wght-italic.woff2",
      weight: "400 600",
      style: "italic",
    },
  ],
  display: "swap",
  adjustFontFallback: "Times New Roman",
});

const SITE_TITLE = "Athlete Houze | One Athlete. One Intelligence Hub.";
const SITE_DESCRIPTION =
  "Athlete Houze brings athlete development, performance evidence, learning, recruiting preparation, and opportunity readiness into one connected intelligence hub — alongside Vanta, GameSpeed, Secrets of Athleticism, NIL Roster, and NIL Base.";
const SOCIAL_DESCRIPTION =
  "One athlete. One intelligence hub. A connected ecosystem. Specialized apps do the work — Athlete Houze brings the information together.";
const SOCIAL_IMAGE = {
  url: "/assets/brand/athlete-houze-intelligence-hub-og.png",
  width: 1200,
  height: 630,
  alt: "Athlete Houze intelligence hub connected to Vanta, GameSpeed, Secrets of Athleticism, NIL Roster, and NIL Base",
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  keywords: [
    "Athlete Houze",
    "athlete intelligence hub",
    "athlete development",
    "athlete passport",
    "recruiting readiness",
    "Vanta",
    "GameSpeed",
    "Secrets of Athleticism",
    "NIL Roster",
    "NIL Base",
  ],
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: SITE_TITLE,
    description: SOCIAL_DESCRIPTION,
    type: "website",
    siteName: "Athlete Houze",
    images: [SOCIAL_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SOCIAL_DESCRIPTION,
    images: [SOCIAL_IMAGE.url],
  },
  icons: {
    icon: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${orbitron.variable} ${rajdhani.variable} ${cormorant.variable} h-full scroll-smooth`}
    >
      <body className="min-h-full bg-carbon font-sans text-foreground antialiased">
        <AppClerkProvider>
          <a
            href="#main"
            className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[200] focus:rounded-sm focus:border focus:border-gold/50 focus:bg-carbon focus:px-4 focus:py-2 focus:font-hud focus:text-sm focus:text-white focus:outline-none focus:ring-2 focus:ring-gold/60"
          >
            Skip to main content
          </a>
          {children}
        </AppClerkProvider>
      </body>
    </html>
  );
}
