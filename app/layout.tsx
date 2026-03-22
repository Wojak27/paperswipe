import type { Metadata, Viewport } from "next";
import { DM_Sans, DM_Serif_Display } from "next/font/google";
import "./globals.css";
import Header from "@/components/navigation-layout/Header";
import Footer from "@/components/navigation-layout/Footer";
import AlphaBanner from "@/components/shared-ui/AlphaBanner";
import { ToastProvider } from "@/components/ui/toast";
import AuthProvider from "@/components/authentication/AuthProvider";
import CookieConsent from "@/components/shared-ui/CookieConsent";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/next";
import {
  BreadcrumbJsonLd,
  OrganizationJsonLd,
  WebApplicationJsonLd,
  FAQPageJsonLd,
} from "@/components/shared-ui/JsonLd";
import MicrosoftClarity from "@/components/shared-ui/MicrosoftClarity";
import { ThemeProvider } from "@/components/shared-ui/ThemeProvider";
import VerifyCookie from "@/components/shared-ui/VerifyCookie";
import ConsoleSidebar from "@/components/console/sidebar/ConsoleSidebar";

const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-dm-sans",
});

const dmSerif = DM_Serif_Display({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-dm-serif",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://paperswipe.co"),
  title: {
    default: "PaperSwipe - AI-Powered Research Paper Discovery",
    template: "%s | PaperSwipe",
  },
  description:
    "Discover research papers with AI-powered recommendations from arXiv, bioRxiv & medRxiv. Save, annotate PDFs, and organize into projects. Free to use.",
  keywords: [
    "research papers",
    "academic papers",
    "paper discovery",
    "machine learning papers",
    "AI recommendations",
    "research organization",
    "paper feed",
    "scientific papers",
    "academic research",
    "paper swipe",
    "research paper app",
    "discover papers",
    "paper reader",
    "arxiv reader",
    "arxiv app",
    "biorxiv papers",
    "medrxiv papers",
    "academic paper organizer",
    "research paper manager",
    "pdf annotator for research",
    "literature review tool",
    "paper recommendation engine",
    "zotero alternative",
  ],
  authors: [{ name: "PaperSwipe" }],
  creator: "PaperSwipe",
  publisher: "PaperSwipe",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon-192.png", type: "image/png", sizes: "192x192" },
      { url: "/icon-512.png", type: "image/png", sizes: "512x512" },
    ],
    apple: [{ url: "/icon-192.png", sizes: "192x192", type: "image/png" }],
  },
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://paperswipe.co",
    siteName: "PaperSwipe",
    title: "PaperSwipe - AI-Powered Research Paper Discovery",
    description:
      "Discover research papers with AI-powered recommendations from arXiv, bioRxiv & medRxiv. Free to use.",
    images: [
      {
        url: "/api/og/default",
        width: 1200,
        height: 630,
        alt: "PaperSwipe - Discover Research Papers with AI",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "PaperSwipe - AI-Powered Research Paper Discovery",
    description:
      "Discover research papers with AI-powered recommendations from arXiv, bioRxiv & medRxiv. Free to use.",
    images: ["/api/og/default"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  verification: {
    google:
      process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION ||
      "google-site-verification-code-here",
    // yandex: 'yandex-verification-code',
    // other: 'other-verification-code',
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#1e293b",
  interactiveWidget: "resizes-content",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Preconnect to external APIs for faster loading */}
        <link rel="preconnect" href="https://api.openalex.org" />
        <link rel="dns-prefetch" href="https://api.openalex.org" />
        <link rel="preconnect" href="https://cdn.jsdelivr.net" />
        <link rel="dns-prefetch" href="https://cdn.jsdelivr.net" />

        {/* Structured Data */}
        <BreadcrumbJsonLd />
        <OrganizationJsonLd />
        <WebApplicationJsonLd />
        <FAQPageJsonLd />
      </head>
      <body className={`${dmSans.variable} ${dmSerif.variable} font-sans`}>
        <ThemeProvider>
          <AuthProvider>
            <ToastProvider>
              <Header />
              <ConsoleSidebar />
              <AlphaBanner />
              <main
                className="pt-14 min-h-screen"
                style={{ paddingTop: "var(--header-offset, 3.5rem)" }}
              >
                {children}
              </main>
              <Footer />
              <CookieConsent />
            </ToastProvider>
          </AuthProvider>
        </ThemeProvider>
        <Analytics />
        <SpeedInsights />
        <MicrosoftClarity />
        <VerifyCookie />
      </body>
    </html>
  );
}
