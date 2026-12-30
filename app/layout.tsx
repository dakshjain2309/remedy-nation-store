import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, JetBrains_Mono, Cormorant_Garamond } from 'next/font/google';
import ThemeRegistry from '@/components/shared/ThemeRegistry';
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

export const metadata: Metadata = {
  title: 'Remedy Nation | Vastu Remedies',
  description: 'Authentic Vastu remedies and balanced home décor by Remedy Nation',
  openGraph: {
    title: 'Remedy Nation | Vastu Remedies',
    description: 'Authentic Vastu remedies and balanced home décor by Remedy Nation',
  },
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
        <ThemeRegistry>{children}</ThemeRegistry>
      </body>
    </html>
  );
}
