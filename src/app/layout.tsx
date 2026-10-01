import type { Metadata } from "next";
import { Cormorant_Garamond, Inter, Orbitron, Rajdhani } from "next/font/google";
import { AppClerkProvider } from "@/components/auth/AppClerkProvider";
import "./globals.css";

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://athletehouze.com";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const orbitron = Orbitron({
  variable: "--font-orbitron",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const rajdhani = Rajdhani({
  variable: "--font-rajdhani",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "Athlete Houze | The AI Growth Staff for the Modern Athlete",
  description:
    "The athlete trains. Athlete Houze runs the growth engine — proof, readiness, and opportunity documentation. Momentum, not magic.",
  keywords: [
    "Athlete Houze",
    "AI growth staff",
    "athlete development",
    "athlete passport",
    "recruiting readiness",
    "NIL tools for athletes",
  ],
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "Athlete Houze | The AI Growth Staff for the Modern Athlete",
    description:
      "The athlete trains. Athlete Houze runs the growth engine — proof, readiness, and opportunity documentation.",
    type: "website",
    siteName: "Athlete Houze",
    images: [
      {
        url: "/assets/brand/athlete-houze-brand-sheet.png",
        alt: "Athlete Houze — AI Growth Staff for the Modern Athlete",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Athlete Houze | The AI Growth Staff for the Modern Athlete",
    description:
      "The athlete trains. Athlete Houze runs the growth engine — momentum, not magic.",
    images: ["/assets/brand/athlete-houze-brand-sheet.png"],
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
