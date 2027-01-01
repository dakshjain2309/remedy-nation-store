import type { Metadata } from 'next';
import { loadCatalogServer } from '@/lib/catalog-server';
import { DEFAULT_OG_IMAGE, getSiteUrl } from '@/lib/seo';

function formatSlugTitle(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const siteUrl = getSiteUrl();
  const safeSlug = encodeURIComponent(slug);
  const { products } = await loadCatalogServer();
  const product = products.find((p) => p.slug === slug && p.is_active);

  const title = product?.name || formatSlugTitle(slug) || 'Product';
  const rawDescription = product?.description?.replace(/\s+/g, ' ').trim() || '';
  const description =
    (rawDescription.length > 155
      ? `${rawDescription.slice(0, 152).trimEnd()}...`
      : rawDescription) ||
    `Buy ${title} from Remedy Nation by Rishabh Trading Company. Authentic Vastu remedies delivered across India.`;
  const imageUrl = product?.images?.[0]?.url || DEFAULT_OG_IMAGE;

  return {
    title,
    description,
    alternates: {
      canonical: `/product/${safeSlug}`,
    },
    openGraph: {
      url: `${siteUrl}/product/${safeSlug}`,
      title: `${title} | Remedy Nation`,
      description,
      images: [{ url: imageUrl, alt: title }],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} | Remedy Nation`,
      description,
      images: [imageUrl],
    },
  };
}

export default function ProductSlugLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
