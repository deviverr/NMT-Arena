import type { Metadata } from "next";
import { Nunito } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { AppShell } from "@/components/layout/AppShell";
import { shellBootScript } from "@/components/layout/nav-config";
import { Footer } from "@/components/layout/Footer";
import { ConsentBanner } from "@/components/analytics/ConsentBanner";
import { GoogleTagManager } from "@/components/analytics/GoogleTagManager";

const nunito = Nunito({ subsets: ["cyrillic", "latin"], variable: "--font-nunito", display: "swap" });

const adsenseClient = process.env.NEXT_PUBLIC_ADSENSE_CLIENT;

const SHARE_IMAGE = { url: "/share.png", width: 1200, height: 630, alt: "НМТ Арена — готуйся до НМТ у форматі гри" };

export const metadata: Metadata = {
  // AdSense site verification (the ad script itself only loads where rewarded ads are offered).
  ...(adsenseClient ? { other: { "google-adsense-account": adsenseClient } } : {}),
  title: {
    default: "НМТ Арена - гейміфікована підготовка до НМТ",
    template: "%s - НМТ Арена"
  },
  description:
    "Гейміфікована підготовка до НМТ із XP, рангами, бейджами та лідербордом. Проходь реальні тести, змагайся з друзями та підіймайся в рейтингу.",
  applicationName: "НМТ Арена",
  metadataBase: new URL("https://nmt-arena.fun"),
  // English aliases kept as keywords (not shown to users) for cross-language discoverability.
  keywords: [
    "НМТ", "НМТ Арена", "підготовка до НМТ", "ЗНО", "тести НМТ", "лідерборд НМТ",
    "NMT Arena", "NMT prep", "Ukrainian national test", "ЗНО підготовка"
  ],
  alternates: {
    canonical: "/",
    languages: {
      "uk-UA": "/",
      "en": "/?lang=en",
      "ru": "/?lang=ru",
      "x-default": "/"
    }
  },
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    title: "НМТ Арена - готуйся до НМТ з кайфом",
    description: "Гейміфікована підготовка до НМТ: XP, ранги, бейджі, лідерборд і дуелі з друзями.",
    url: "https://nmt-arena.fun",
    siteName: "НМТ Арена",
    locale: "uk_UA",
    images: [SHARE_IMAGE]
  },
  twitter: {
    card: "summary_large_image",
    title: "НМТ Арена",
    description: "Гейміфікована підготовка до НМТ.",
    images: [SHARE_IMAGE]
  }
};

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      name: "НМТ Арена",
      alternateName: "NMT Arena",
      url: "https://nmt-arena.fun",
      logo: "https://nmt-arena.fun/favicon-96x96.png",
      sameAs: ["https://github.com/deviverr/NMT-Arena"]
    },
    {
      "@type": "WebSite",
      name: "НМТ Арена",
      alternateName: "NMT Arena",
      url: "https://nmt-arena.fun",
      inLanguage: ["uk", "en", "ru"],
      description: "Гейміфікована підготовка до НМТ із XP, рангами, бейджами та лідербордом.",
      potentialAction: {
        "@type": "SearchAction",
        target: "https://nmt-arena.fun/profile/{search_term_string}",
        "query-input": "required name=search_term_string"
      }
    }
  ]
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const gaId = process.env.NEXT_PUBLIC_GA_ID;
  const googleAdsId = process.env.NEXT_PUBLIC_GOOGLE_ADS_ID;
  return (
    <html lang="uk" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: shellBootScript }} />
      </head>
      <body className={`${nunito.variable} min-h-screen bg-canvas font-sans text-fg antialiased`}>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
        {(gaId || googleAdsId) && <GoogleTagManager gaId={gaId} adsId={googleAdsId} />}
        <Providers>
          <AppShell footer={<Footer />}>{children}</AppShell>
          <ConsentBanner />
        </Providers>
      </body>
    </html>
  );
}
