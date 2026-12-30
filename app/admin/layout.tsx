import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import AdminShell, { type AdminNavGroup, type AdminNavItem } from '@/components/admin/AdminShell';

export const dynamic = 'force-dynamic';

const adminNavItems: AdminNavItem[] = [
  { label: 'Overview', href: '/admin', icon: 'overview', exact: true },
  { label: 'Products', href: '/admin/products', icon: 'products' },
  { label: 'Bulk Import', href: '/admin/products/bulk', icon: 'bulk' },
  { label: 'Orders', href: '/admin/orders', icon: 'orders' },
  { label: 'Homepage Editor', href: '/admin/content/homepage', icon: 'homepage' },
  { label: 'Media Library', href: '/admin/content/media', icon: 'media' },
  { label: 'Customers', href: '/admin/customers', icon: 'customers' },
  { label: 'Shipping', href: '/admin/shipping', icon: 'shipping' },
  { label: 'Settings', href: '/admin/settings', icon: 'settings' },
];

const businessManagementGroups: AdminNavGroup[] = [
  {
    label: 'Business Management',
    defaultOpen: true,
    items: [
      { label: 'Business Dashboard', href: '/admin/business', icon: 'business', exact: true },
      { label: 'Sales', href: '/admin/business/sales', icon: 'sales' },
      { label: 'Purchases', href: '/admin/business/purchases', icon: 'purchase' },
      { label: 'GST Invoices', href: '/admin/business/invoices', icon: 'invoice' },
      { label: 'Quotations & Documents', href: '/admin/business/documents', icon: 'document' },
      { label: 'Inventory', href: '/admin/business/inventory', icon: 'inventory' },
      { label: 'Customers', href: '/admin/business/customers', icon: 'customers' },
      { label: 'Suppliers', href: '/admin/business/suppliers', icon: 'supplier' },
      { label: 'Accounting', href: '/admin/business/accounting', icon: 'accounting' },
      { label: 'Expenses', href: '/admin/business/expenses', icon: 'expense' },
      { label: 'Payments', href: '/admin/business/payments', icon: 'payment' },
      { label: 'GST Management', href: '/admin/business/gst', icon: 'gst' },
      { label: 'GST Reconciliation', href: '/admin/business/reconciliation', icon: 'reconcile' },
      { label: 'Reports', href: '/admin/business/reports', icon: 'report' },
      { label: 'Import & Export', href: '/admin/business/import-export', icon: 'transfer' },
      { label: 'Document Centre', href: '/admin/business/files', icon: 'vault' },
      { label: 'Business Settings', href: '/admin/business/settings', icon: 'settings' },
    ],
  },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect('/login?redirect=/admin');
  }

  const { data: isAdmin, error: adminError } = await supabase.rpc('is_store_admin');
  if (adminError || isAdmin !== true) {
    redirect('/account');
  }

  return (
    <AdminShell
      mode="admin"
      items={adminNavItems}
      groups={businessManagementGroups}
      primaryAction={{ label: 'New GST Invoice', href: '/admin/business/invoices?new=1' }}
    >
      {children}
    </AdminShell>
  );
}
