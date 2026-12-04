import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import SwRegister from "@/components/SwRegister";
import { AppearanceProvider } from "@/components/AppearanceProvider";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Cube Lab",
  description: "Twisty puzzle solver and trainer. Fully offline.",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#0b0f14",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className={`${inter.variable} bg-bg text-text antialiased`}>
        <AppearanceProvider>{children}</AppearanceProvider>
        <SwRegister />
      </body>
    </html>
  );
}
