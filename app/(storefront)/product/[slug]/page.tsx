import { notFound } from 'next/navigation';
import ProductDetailClient from '@/components/storefront/ProductDetailClient';
import { loadCatalogServer } from '@/lib/catalog-server';
import { SITE_NAME, getSiteUrl } from '@/lib/seo';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { products, categories } = await loadCatalogServer();
  const product = products.find((p) => p.slug === slug && p.is_active);

  if (!product) {
    notFound();
  }

  const siteUrl = getSiteUrl();
  const activeVariants = (product.variants || []).filter((v) => v.is_active);
  const price = activeVariants[0]?.price ?? product.price ?? 0;
  const stock = activeVariants[0]?.stock_quantity ?? product.stock_quantity ?? 0;
  const imageUrls = (product.images || []).map((img) => img.url).filter(Boolean);
  const productUrl = `${siteUrl}/product/${encodeURIComponent(product.slug)}`;

  const productJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description:
      product.description?.trim() ||
      `Authentic ${product.name} from ${SITE_NAME} by Rishabh Trading Company.`,
    ...(imageUrls.length > 0 ? { image: imageUrls } : {}),
    ...(product.sku ? { sku: product.sku } : {}),
    brand: {
      '@type': 'Brand',
      name: SITE_NAME,
    },
    offers: {
      '@type': 'Offer',
      url: productUrl,
      priceCurrency: 'INR',
      price: String(price),
      availability:
        stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(productJsonLd).replace(/</g, '\\u003c'),
        }}
      />
      <ProductDetailClient
        slug={slug}
        initialProduct={product}
        initialProducts={products}
        initialCategories={categories}
      />
    </>
  );
}
