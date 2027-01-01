import type { Metadata } from 'next';
import { getSiteUrl } from '@/lib/seo';

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  title: 'Shop Vastu Remedies & Products',
  description:
    'Browse authentic Vastu strips, crystals, idols, studs, helix, tape, and springs from Remedy Nation. Pan-India and worldwide delivery available.',
  alternates: {
    canonical: '/products',
  },
  openGraph: {
    url: `${siteUrl}/products`,
    title: 'Shop Vastu Remedies & Products | Remedy Nation',
    description:
      'Browse authentic Vastu strips, crystals, idols, studs, helix, tape, and springs from Remedy Nation. Pan-India and worldwide delivery available.',
  },
};

export default function ProductsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
