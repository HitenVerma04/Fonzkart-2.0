import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  // Absolute URLs for canonical links and Open Graph images (lib/seo/site.ts: fonzkart.in unless NEXT_PUBLIC_SITE_URL).
  metadataBase: new URL(SITE_URL),
  title: "Fonzkart - Sell Your Used Smartphone",
  description: "Sell your used phone online: instant quote, free doorstep pickup, and paid by UPI or bank transfer once it is checked.",
  applicationName: "Fonzkart",
  openGraph: { siteName: "Fonzkart", locale: "en_IN", type: "website" },
};

import { JsonLd } from "@/components/seo/JsonLd";
import { organizationJsonLd, websiteJsonLd } from "@/lib/seo/jsonld";
import { SITE_URL } from "@/lib/seo/site";

import Header from "@/components/Header";
import Footer from "@/components/Footer";

import NavTransition from "@/components/nav/NavTransition";
import { Suspense } from "react";
import { ThemeProvider } from "@/components/theme-provider";
import HeaderVisibility from "@/components/HeaderVisibility";
import MobileBottomNav from "@/components/MobileBottomNav";
import { FestiveSync } from "@/components/festive/festive-client";


export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en-IN" suppressHydrationWarning>
      <head>
        {/* Who runs the site, for search engines (schema.org Organization + WebSite). */}
        <JsonLd data={[organizationJsonLd(), websiteJsonLd()]} />
        {/* Before the first paint: the last festive theme, and whether the launch animation has played in this tab. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var d=document.documentElement,f=localStorage.getItem('fz-festive');if(f&&f!=='none')d.dataset.festive=f}catch(e){}`,
          }}
        />
        {/* Google tag (gtag.js) */}
        {/* eslint-disable-next-line @next/next/next-script-for-ga */}
        <script
          async
          src="https://www.googletagmanager.com/gtag/js?id=AW-18446569040"
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              gtag('js', new Date());
              gtag('config', 'AW-18446569040');
            `,
          }}
        />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased min-h-screen flex flex-col`}
        suppressHydrationWarning
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {/* Initial Splash Loader for first visit/refresh */}
          <FestiveSync />

          <HeaderVisibility>
            <Header />
          </HeaderVisibility>
          
          <main id="main-content" className="flex-1 pb-16 md:pb-0">
            {children}
          </main>

          <HeaderVisibility>
            <Footer />
          </HeaderVisibility>

          <HeaderVisibility>
            <MobileBottomNav />
          </HeaderVisibility>

          {/* Page transition: the tapped icon flies into the cart while the next page loads */}
          <Suspense fallback={null}>
            <NavTransition />
          </Suspense>
        </ThemeProvider>
      </body>
    </html>
  );
}
