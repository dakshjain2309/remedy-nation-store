import { cache } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { Category, Product, ProductImage, ProductVariant } from '@/types';
import { createClient } from '@/lib/supabase/server';
import ProductDetails from './ProductDetails';

type StorefrontProduct = Product & {
  category?: Category;
  images: ProductImage[];
  variants: ProductVariant[];
};

const getProduct = cache(async (slug: string): Promise<StorefrontProduct | null> => {
  const supabase = await createClient();
  const { data: rawProduct, error: productError } = await supabase
    .from('products')
    .select('*')
    .eq('slug', slug)
    .eq('is_active', true)
    .maybeSingle();

  if (productError) {
    console.error('Product lookup failed:', productError.message);
    throw new Error('Unable to load product');
  }
  if (!rawProduct) return null;

  const product = rawProduct as unknown as Product;
  const [imagesResult, variantsResult, categoryResult] = await Promise.all([
    supabase.from('product_images').select('*')
      .eq('product_id', product.id)
      .order('position', { ascending: true })
      .order('created_at', { ascending: true }),
    supabase.from('product_variants').select('*')
      .eq('product_id', product.id)
      .eq('is_active', true),
    product.category_id
      ? supabase.from('categories').select('*').eq('id', product.category_id).eq('is_active', true).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  for (const result of [imagesResult, variantsResult, categoryResult]) {
    if (result.error) {
      console.error('Product detail lookup failed:', result.error.message);
      throw new Error('Unable to load product details');
    }
  }

  return {
    ...product,
    digital_file_url: null,
    category: categoryResult.data as Category | undefined,
    images: (imagesResult.data || []) as ProductImage[],
    variants: (variantsResult.data || []) as ProductVariant[],
  };
});

type PageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) return { title: 'Product not found | Remedy Nation' };

  const description = (product.description || `Shop ${product.name} at Remedy Nation.`)
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
  const image = product.images[0]?.url;

  return {
    title: `${product.name} | Remedy Nation`,
    description,
    alternates: { canonical: `/product/${encodeURIComponent(product.slug)}` },
    openGraph: {
      title: product.name,
      description,
      type: 'website',
      ...(image ? { images: [{ url: image, alt: product.name }] } : {}),
    },
    twitter: {
      card: image ? 'summary_large_image' : 'summary',
      title: product.name,
      description,
      ...(image ? { images: [image] } : {}),
    },
  };
}

export default async function ProductPage({ params }: PageProps) {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) notFound();
  return <ProductDetails product={product} />;
}
