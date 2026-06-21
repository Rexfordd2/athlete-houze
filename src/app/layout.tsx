import type { Metadata } from "next";
import { Cormorant_Garamond, Inter, Orbitron, Rajdhani } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const orbitron = Orbitron({
  variable: "--font-orbitron",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const rajdhani = Rajdhani({
  variable: "--font-rajdhani",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: "Athlete Houze | The Virtual Performance Campus",
  description:
    "Building the Future of the Athlete Economy — a luxury performance campus with nine integrated districts for performance, NIL, recovery, education, and media.",
  openGraph: {
    title: "Athlete Houze | The Virtual Performance Campus",
    description:
      "Building the Future of the Athlete Economy — a luxury performance campus with nine integrated districts.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Athlete Houze | The Virtual Performance Campus",
    description: "Building the Future of the Athlete Economy.",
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
        {children}
      </body>
    </html>
  );
}
