import type { Metadata } from "next";
import { Suspense } from "react";
import { Archivo, Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

import { PageViews } from "@/components/analytics/page-views";
import { I18nProvider } from "@/lib/i18n";
import { LOCALE_SCRIPT } from "@/lib/i18n/locales";
import { THEME_SCRIPT } from "@/lib/theme-script";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// The display face: set wide (font-stretch) for titles, statements and big numbers.
const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  axes: ["wdth"],
});

export const metadata: Metadata = {
  title: "Whitespace",
  description: "Find the export markets where demand is growing and rivals are losing ground.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The theme script sets data-theme before React hydrates, hence suppressHydrationWarning.
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${archivo.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: LOCALE_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">
        <I18nProvider>{children}</I18nProvider>
        {/* Reads the URL, so it streams in after the prerendered page. */}
        <Suspense>
          <PageViews />
        </Suspense>
      </body>
    </html>
  );
}
