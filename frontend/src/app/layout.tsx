import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Newsreader } from "next/font/google";
import "./globals.css";
import { DesktopOnlyGate } from "@/components/layout/desktop-only-gate";
import { Providers } from "@/components/providers";
import {
  getSiteUrl,
  SITE_DESCRIPTION,
  SITE_KEYWORDS,
  SITE_NAME,
  SITE_TAGLINE,
} from "@/lib/seo";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-inter",
  display: "swap",
});

const newsreader = Newsreader({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-newsreader",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

const siteUrl = getSiteUrl();

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eef4fc" },
    { media: "(prefers-color-scheme: dark)", color: "#080d1a" },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: SITE_NAME,
    template: SITE_NAME,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: SITE_KEYWORDS,
  authors: [{ name: SITE_NAME }],
  creator: SITE_NAME,
  publisher: SITE_NAME,
  category: "education",
  classification: "Academic Research & Citation Software",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: siteUrl,
    siteName: SITE_NAME,
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-snippet": -1,
      "max-image-preview": "large",
      "max-video-preview": -1,
    },
  },
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
};

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${siteUrl}/#website`,
      url: siteUrl,
      name: SITE_NAME,
      description: SITE_DESCRIPTION,
      inLanguage: "en-US",
    },
    {
      "@type": "Organization",
      "@id": `${siteUrl}/#organization`,
      name: SITE_NAME,
      url: siteUrl,
      description: SITE_TAGLINE,
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${siteUrl}/#app`,
      name: SITE_NAME,
      applicationCategory: "EducationalApplication",
      operatingSystem: "Windows, macOS, Linux (Desktop & Laptop Browsers)",
      url: siteUrl,
      description: SITE_DESCRIPTION,
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
      },
      featureList: [
        "Multi-database scholarly search across OpenAlex, MDPI, UN Stats, World Bank, Crossref, and Europe PMC",
        "Full-PDF reading and coordinate-verified highlighting with downloadable annotated PDFs",
        "Claim-to-evidence mapping and verbatim quote verification",
        "10-dimension research quality inspection without arbitrary scores",
        "Interactive, exportable charts built from verified paper data",
        "APA 7, IEEE, MLA, Chicago, and Harvard citation formatting",
      ],
    },
    {
      "@type": "FAQPage",
      mainEntity: [
        {
          "@type": "Question",
          name: "What academic databases does CiteMate search?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "CiteMate queries structured public APIs including OpenAlex, MDPI (Open Access), UN Stats & World Bank, Crossref, and Europe PMC / PubMed, merging duplicates automatically by DOI and title. It does not scrape Google Scholar.",
          },
        },
        {
          "@type": "Question",
          name: "Does CiteMate verify quotes against the actual PDF?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Yes. Every supporting passage extracted from an open-access PDF is checked verbatim against the document text with exact page numbers, and users can highlight and download the annotated PDF.",
          },
        },
        {
          "@type": "Question",
          name: "Which citation formats are supported?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "CiteMate generates parenthetical in-text citations, narrative citations, and full references in APA 7, IEEE, MLA, Chicago, and Harvard formats using verified bibliographic metadata.",
          },
        },
      ],
    },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${newsreader.variable} ${jetbrainsMono.variable}`}
    >
      <body suppressHydrationWarning className="font-sans min-h-screen antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
        <Providers>
          <DesktopOnlyGate>{children}</DesktopOnlyGate>
        </Providers>
      </body>
    </html>
  );
}
