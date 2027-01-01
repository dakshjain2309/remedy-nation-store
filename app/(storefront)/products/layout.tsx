import type { Metadata } from 'next';
import { getSiteUrl } from '@/lib/seo';

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  title: 'Shop Vastu Remedies & Decor',
  description:
    'Browse authentic Vastu remedies, metal strips, crystals, idols, studs, helix, tape, and springs shipped across India by Remedy Nation.',
  alternates: {
    canonical: '/products',
  },
  openGraph: {
    url: `${siteUrl}/products`,
    title: 'Shop Vastu Remedies & Decor | Remedy Nation',
    description:
      'Browse authentic Vastu remedies, metal strips, crystals, idols, studs, helix, tape, and springs shipped across India by Remedy Nation.',
  },
};

export default function ProductsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
