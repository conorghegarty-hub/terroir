import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Inter } from "next/font/google";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import "./globals.css";

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "latin-ext"],
});

export const metadata: Metadata = {
  title: {
    default: "TERROIR — The Art of Knowing Wine",
    template: "%s · TERROIR",
  },
  description:
    "A daily knowledge challenge for French wine. Seven appellations, twenty-five seconds each. Find the producers nobody else thinks of.",
};

export const viewport: Viewport = {
  themeColor: "#F7F2E8",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${cormorant.variable} ${inter.variable} h-full`}>
      <body className="min-h-full flex flex-col">
        <Suspense
          fallback={
            <header className="w-full border-b border-gold/30">
              <div className="mx-auto max-w-6xl px-5 py-3 font-display text-xl tracking-[0.32em] text-burgundy sm:px-8">TERROIR</div>
            </header>
          }
        >
          <SiteHeader />
        </Suspense>
        <main className="flex-1 w-full">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
