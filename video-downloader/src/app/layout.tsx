import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ||
      "https://video-downloader-kappa-nine.vercel.app"
  ),
  title: "Video Downloader — Unduh Video & Audio MP3",
  description:
    "Unduh video HD maupun audio MP3 dari tautan publik TikTok, Instagram, Facebook, X/Twitter, dan YouTube dalam sekali klik. Cepat, bersih, dan ramah privasi.",
  openGraph: {
    title: "Video Downloader — Unduh Video & Audio MP3",
    description:
      "Unduh video HD maupun audio MP3 dari TikTok, Instagram, Facebook, X/Twitter, dan YouTube dalam sekali klik.",
    type: "website",
    locale: "id_ID",
    siteName: "Video Downloader",
  },
  twitter: {
    card: "summary_large_image",
    title: "Video Downloader — Unduh Video & Audio MP3",
    description:
      "Unduh video HD maupun audio MP3 dari TikTok, Instagram, Facebook, X/Twitter, dan YouTube.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

const themeInitScript = `
(function() {
  try {
    var saved = localStorage.getItem('vd_theme');
    if (saved === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={inter.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-[100dvh] font-sans selection:bg-sky-500/20 selection:text-sky-900 dark:selection:text-sky-100">
        {children}
      </body>
    </html>
  );
}
