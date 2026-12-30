import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import Link from 'next/link';
import NewProductForm from './NewProductForm';

export const dynamic = 'force-dynamic';

export default async function NewProductPage() {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect('/login?redirect=/admin/products/new');
  }

  const { data: isAdmin, error: adminError } = await supabase.rpc('is_store_admin');

  if (adminError || isAdmin !== true) {
    redirect('/');
  }

  async function addProduct(formData: FormData) {
    'use server';

    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      throw new Error('Authentication required');
    }

    const { data: isAdmin, error: adminError } = await supabase.rpc('is_store_admin');

    if (adminError || isAdmin !== true) {
      throw new Error('Administrator access required');
    }

    const name = String(formData.get('name') || '').trim();
    const slug = String(formData.get('slug') || '').trim();
    const description = String(formData.get('description') || '').trim();
    const sku = String(formData.get('sku') || '').trim();
    const priceText = String(formData.get('price') || '');
    const stockText = String(formData.get('stock_quantity') || '');
    const price = Number(priceText);
    const stock = Number(stockText);

    if (
      !name ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ||
      !priceText ||
      !Number.isFinite(price) ||
      price < 0 ||
      !stockText ||
      !Number.isSafeInteger(stock) ||
      stock < 0
    ) {
      throw new Error('Please enter valid product details');
    }

    const { data: product, error } = await supabase
      .from('products')
      .insert({
        name,
        slug,
        description: description || null,
        sku: sku || null,
        price,
        stock_quantity: stock,
        type: 'physical',
        is_active: formData.get('is_active') === 'on',
        is_featured: formData.get('is_featured') === 'on',
      })
      .select('id')
      .single();

    if (error) {
      throw new Error('Unable to save product: ' + error.message);
    }

    if (!product?.id) {
      throw new Error('Product was created but its ID was not returned.');
    }

    return { productId: product.id };
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <Link
        href="/admin/products"
        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#5c615a] hover:text-[#171916] dark:text-[#9aa097] dark:hover:text-[#f1f2ee]"
      >
        <span aria-hidden="true">&larr;</span>
        <span>Back to products</span>
      </Link>

      <div className="mt-4 border-b border-[#e5e5e0] pb-6 dark:border-[#2a2f2c]">
        <h1 className="text-2xl font-semibold tracking-tight text-[#171916] dark:text-[#f1f2ee]">
          Add new product
        </h1>
        <p className="mt-1.5 text-[14px] text-[#5c615a] dark:text-[#9aa097]">
          Enter product details, pricing, stock availability, and photos for your Remedy Nation catalog.
        </p>
      </div>

      <div className="mt-6">
        <NewProductForm createProduct={addProduct} />
      </div>
    </main>
  );
}