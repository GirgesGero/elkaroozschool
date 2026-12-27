import type { Metadata, Viewport } from 'next';
import Image from 'next/image';
import './globals.css';
import Providers from './providers';
import ServiceWorkerRegistration from '@/components/ServiceWorkerRegistration';
import MobileAppInstallBanner from '@/components/MobileAppInstallBanner';

export const metadata: Metadata = {
  title: 'مدرسة الكاروز للكتاب المقدس',
  description: 'المنصة التعليمية والإدارية المتكاملة لمدرسة الكاروز للكتاب المقدس - كنيسة مار مرقس الرسول بالمنشية',
  manifest: '/manifest.json',
  icons: {
    icon: '/icons/icon-192x192.png',
    apple: '/icons/icon-192x192.png',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'الكاروز سكول',
  },
  other: {
    'mobile-web-app-capable': 'yes',
  },
};

export const viewport: Viewport = {
  // Matches the flagship navy/gold theme. Was '#7B0017', a crimson that no
  // active theme uses — the browser chrome disagreed with the app.
  themeColor: '#0B1324',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  // Zoom is NOT disabled. `maximumScale: 1, userScalable: false` breaks
  // WCAG 1.4.4 (Resize Text) and blocks pinch-zoom for low-vision users.
  // iOS ignores userScalable anyway, so this had no upside and real harm.
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <link rel="icon" href="/icons/icon-192x192.png" sizes="192x192" type="image/png" />
        <link rel="apple-touch-icon" href="/icons/icon-192x192.png" />
        <link rel="preload" href="/fonts/cairo-v31-arabic.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/cairo-v31-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=Noto+Naskh+Arabic:wght@400;600;700&family=Tajawal:wght@400;500;700;800&display=swap"
        />
      </head>
      {/* No `font-sans` here — it is what previously defeated the Arabic font.
          No `selection:*` here either — ::selection is themed in globals.css. */}
      <body className="min-h-screen antialiased">
        <Providers>
          <ServiceWorkerRegistration />
          <MobileAppInstallBanner />
          {/* Global Ambient Brand Watermark */}
          <div
            aria-hidden="true"
            className="fixed inset-0 z-10 flex items-center justify-center overflow-hidden opacity-[0.035] pointer-events-none select-none"
          >
            <div className="relative w-[500px] h-[500px] sm:w-[680px] sm:h-[680px] lg:w-[850px] lg:h-[850px]">
              <Image
                src="/logo.png"
                alt=""
                fill
                sizes="(max-width: 640px) 500px, (max-width: 1024px) 680px, 850px"
                className="object-contain"
              />
            </div>
          </div>
          <div className="relative z-[1] min-h-screen flex flex-col">
            {children}
          </div>
        </Providers>
      </body>
    </html>
  );
}
