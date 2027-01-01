import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, JetBrains_Mono, Cormorant_Garamond } from 'next/font/google';
import ThemeRegistry from '@/components/shared/ThemeRegistry';
import {
  DEFAULT_DESCRIPTION,
  DEFAULT_OG_IMAGE,
  DEFAULT_TITLE,
  FACEBOOK_URL,
  INSTAGRAM_URL,
  LEGAL_COMPANY_NAME,
  SITE_CITY,
  SITE_COUNTRY,
  SITE_EMAIL,
  SITE_LOGO_PATH,
  SITE_NAME,
  SITE_PHONE,
  SITE_POSTAL_CODE,
  getSiteUrl,
} from '@/lib/seo';
import './globals.css';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-plus-jakarta',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains-mono',
});

const cormorantGaramond = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-cormorant',
});

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: DEFAULT_TITLE,
    template: `%s | ${SITE_NAME}`,
  },
  description: DEFAULT_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [
    'Remedy Nation',
    'Rishabh Trading Company',
    'Vastu remedies',
    'Vastu strips',
    'brass Vastu strip',
    'copper Vastu strip',
    'Vastu products India',
    'worldwide Vastu delivery',
    'Vastu idols',
    'Vastu crystals',
    'Vastu tape',
    'Vastu springs',
  ],
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icon-48x48.png', type: 'image/png', sizes: '48x48' },
      { url: '/icon-96x96.png', type: 'image/png', sizes: '96x96' },
      { url: '/icon-192x192.png', type: 'image/png', sizes: '192x192' },
      { url: '/icon-512x512.png', type: 'image/png', sizes: '512x512' },
    ],
    shortcut: '/favicon.ico',
    apple: [{ url: '/apple-touch-icon.png', type: 'image/png', sizes: '180x180' }],
  },
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    siteName: SITE_NAME,
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: [
      {
        url: DEFAULT_OG_IMAGE,
        alt: 'Remedy Nation – Vastu Products & Remedies | India',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: [DEFAULT_OG_IMAGE],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
};

const structuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${siteUrl}/#organization`,
      name: SITE_NAME,
      legalName: LEGAL_COMPANY_NAME,
      url: siteUrl,
      logo: `${siteUrl}${SITE_LOGO_PATH}`,
      email: SITE_EMAIL,
      telephone: SITE_PHONE,
      address: {
        '@type': 'PostalAddress',
        addressLocality: SITE_CITY,
        postalCode: SITE_POSTAL_CODE,
        addressCountry: SITE_COUNTRY,
      },
      sameAs: [INSTAGRAM_URL, FACEBOOK_URL],
    },
    {
      '@type': 'OnlineStore',
      '@id': `${siteUrl}/#store`,
      name: SITE_NAME,
      url: siteUrl,
      image: `${siteUrl}${DEFAULT_OG_IMAGE}`,
      description: DEFAULT_DESCRIPTION,
      email: SITE_EMAIL,
      telephone: SITE_PHONE,
      address: {
        '@type': 'PostalAddress',
        addressLocality: SITE_CITY,
        postalCode: SITE_POSTAL_CODE,
        addressCountry: SITE_COUNTRY,
      },
      parentOrganization: {
        '@id': `${siteUrl}/#organization`,
      },
    },
    {
      '@type': 'WebSite',
      '@id': `${siteUrl}/#website`,
      url: siteUrl,
      name: SITE_NAME,
      publisher: {
        '@id': `${siteUrl}/#organization`,
      },
      potentialAction: {
        '@type': 'SearchAction',
        target: `${siteUrl}/products?search={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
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
      className={`${plusJakartaSans.variable} ${jetbrainsMono.variable} ${cormorantGaramond.variable}`}
      suppressHydrationWarning
    >
      <body className="font-sans antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(structuredData).replace(/</g, '\\u003c'),
          }}
        />
        <ThemeRegistry>{children}</ThemeRegistry>
      </body>
    </html>
  );
}
